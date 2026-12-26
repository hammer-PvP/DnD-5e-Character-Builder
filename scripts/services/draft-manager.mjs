import { MODULE_ID, DRAFT_FOLDER_NAME } from "../constants.mjs";
import { ActorCommitService } from "./actor-commit-service.mjs";
import { TemporaryActorService } from "./temporary-actor-service.mjs";

export class DraftManager {
  static #pendingByActor = new Map();
  static #abilityArrayPendingByDraft = new Map();

  static getOrCreate(actor) {
    const key = actor?.uuid ?? actor?.id;
    if (!key) return Promise.reject(new Error("A source Actor is required to create a Character Builder Draft."));

    const pending = this.#pendingByActor.get(key);
    if (pending) return pending;

    const operation = this.#getOrCreate(actor).finally(() => {
      if (this.#pendingByActor.get(key) === operation) this.#pendingByActor.delete(key);
    });
    this.#pendingByActor.set(key, operation);
    return operation;
  }

  static async #getOrCreate(actor) {
    const linked = this.#linkedDraft(actor);
    if (linked) return linked;

    const recovered = this.#recoverableDrafts(actor);
    if (recovered.length) return this.#relinkRecoveredDraft(actor, recovered);

    const lockToken = foundry.utils.randomID?.() ?? `${game.user.id}-${Date.now()}-${Math.random()}`;
    const lock = { token: lockToken, userId: game.user.id, createdAt: Date.now() };
    let ownsWorldLock = false;

    try {
      // This lightweight world flag closes the most common cross-client race.
      // It is not treated as a permanent lock and is always revalidated against
      // actual Draft Actors before any new Actor is created.
      await actor.setFlag(MODULE_ID, "draftCreationLock", lock);
      await new Promise(resolve => setTimeout(resolve, 75));
      ownsWorldLock = actor.getFlag(MODULE_ID, "draftCreationLock")?.token === lockToken;

      if (!ownsWorldLock) {
        const concurrent = await this.#waitForConcurrentDraft(actor);
        if (concurrent) return concurrent;
      }

      const linkedAfterWait = this.#linkedDraft(actor);
      if (linkedAfterWait) return linkedAfterWait;
      const recoveredAfterWait = this.#recoverableDrafts(actor);
      if (recoveredAfterWait.length) return this.#relinkRecoveredDraft(actor, recoveredAfterWait);

      const creationSessionId = foundry.utils.randomID?.() ?? `${actor.id}-${Date.now()}`;
      const buildState = this.#initialState(actor);
      const draft = await TemporaryActorService.createCharacterDraft(actor, {
        buildState,
        creationSessionId
      });
      // Re-scan before linking. If a concurrent client created a Draft in the
      // same interval, converge on one deterministic candidate rather than
      // blindly creating yet another session on the next reload.
      const candidates = this.#recoverableDrafts(actor);
      const selected = this.#selectDraftCandidate(candidates, draft.id);
      await actor.setFlag(MODULE_ID, "draftActorId", selected.id);
      this.#reportDuplicateDrafts(actor, candidates, selected);
      return selected;
    } finally {
      if (actor.getFlag(MODULE_ID, "draftCreationLock")?.token === lockToken) {
        try { await actor.unsetFlag(MODULE_ID, "draftCreationLock"); } catch (_error) { /* best effort */ }
      }
    }
  }

  static #initialState(actor) {
    return {
        step: "abilitiesBackground",
        characterName: actor.name,
        abilityMethod: "pointBuy",
        baseAbilities: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
        abilityMethodValues: {
          pointBuy: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
          manual: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }
        },
        abilityArraySlots: {},
        abilitySlotAssignments: {},
        selectedBackgroundUuid: null,
        selectedSpeciesUuid: null,
        selectedClassUuid: null,
        selectedClassIdentity: "standard",
        choiceAnswers: [],
        sourceFeatAnswers: [],
        appliedOrigin: null,
        appliedClass: null,
        rollSets: [],
        selectedRollSet: null,
        abilitiesSaved: false,
        speciesSaved: false,
        classSaved: false,
        spellAccess: {},
        spellAccessSaved: false,
        equipment: {},
        equipmentSaved: false,
        editingStages: {
          spells: false,
          equipment: false
        },
        shop: { cart: [], totalBudgetCp: 0, spentCp: 0, remainingCp: 0 }
      };

  }

  static async restart(actor, draft) {
    if (!draft || this.#linkedDraft(actor)?.id !== draft.id || this.#recoverableDrafts(actor).length !== 1)
      throw new Error("Verify the linked creation draft before restarting.");
    const next = await TemporaryActorService.createCharacterDraft(actor, {
      replaceId:draft.id, buildState:this.#initialState(actor)
    });
    if (!next || next.id === draft.id) throw new Error("Draft restart was not completed. Reopen the Builder.");
    return next;
  }

  static async discard(actor) {
    const draftId = actor.getFlag(MODULE_ID, "draftActorId");
    const draft = draftId ? game.actors.get(draftId) : null;
    if (draft) {
      await TemporaryActorService.deleteCharacterDraft(draft, { sourceActorId: actor.id });
    } else {
      await actor.unsetFlag(MODULE_ID, "draftActorId");
    }
  }

  static async commit(actor, draft, options = {}) {
    return ActorCommitService.commit(actor, draft, options);
  }

  static getBuildState(draft) {
    return foundry.utils.deepClone(draft.getFlag(MODULE_ID, "buildState") ?? {});
  }

  static async setBuildState(draft, changes) {
    const current = this.getBuildState(draft);
    const next = foundry.utils.mergeObject(current, changes, {
      inplace: false,
      insertKeys: true,
      insertValues: true,
      overwrite: true
    });

    // Most Build Plan branches are intentionally merged so unrelated stage
    // state survives a focused update. A few branches represent complete,
    // authoritative snapshots and must never retain keys omitted by the new
    // value. Array Ability assignments are one such branch: retaining a
    // removed Ability resurrects the previous slot owner after a move or after
    // choosing the real “— Select —” option.
    const replaceKeys = new Set(["abilityArraySlots", "abilitySlotAssignments", "baseAbilities"]);
    for (const [key, value] of Object.entries(changes ?? {})) {
      const plainObject = value && value.constructor === Object;
      if (replaceKeys.has(key) || (plainObject && Object.keys(value).length === 0)) {
        next[key] = foundry.utils.deepClone(value);
      }
    }
    await draft.setFlag(MODULE_ID, "buildState", next);
    return next;
  }

  /**
   * Serialize Array Ability mutations per Draft. The mutator always receives
   * the latest persisted Build State after every earlier select operation has
   * completed, so an old render cannot write a stale snapshot over a newer
   * selection.
   */
  static mutateAbilityArrayState(draft, mutator) {
    const key = draft?.uuid ?? draft?.id;
    if (!key) return Promise.reject(new Error("A Draft is required to update Ability Array slots."));
    if (typeof mutator !== "function") return Promise.reject(new TypeError("Ability Array mutator must be a function."));

    const previous = this.#abilityArrayPendingByDraft.get(key) ?? Promise.resolve();
    const operation = previous.catch(() => undefined).then(async () => {
      const current = this.getBuildState(draft);
      const changes = await mutator(foundry.utils.deepClone(current));
      if (!changes) return current;
      return this.setBuildState(draft, changes);
    }).finally(() => {
      if (this.#abilityArrayPendingByDraft.get(key) === operation) this.#abilityArrayPendingByDraft.delete(key);
    });

    this.#abilityArrayPendingByDraft.set(key, operation);
    return operation;
  }

  static #linkedDraft(actor) {
    const draftId = actor.getFlag(MODULE_ID, "draftActorId");
    const draft = draftId ? game.actors.get(draftId) : null;
    return this.#isDraftForActor(draft, actor) ? draft : null;
  }

  static #recoverableDrafts(actor) {
    return game.actors.filter(candidate => this.#isDraftForActor(candidate, actor));
  }

  static #isDraftForActor(candidate, actor) {
    return Boolean(candidate
      && candidate.id !== actor.id
      && candidate.type === "character"
      && candidate.getFlag(MODULE_ID, "isDraft")
      && candidate.getFlag(MODULE_ID, "sourceActorId") === actor.id
      && !candidate.getFlag(MODULE_ID, "isLevelUpDraft"));
  }

  static #selectDraftCandidate(candidates, preferredId = null) {
    if (preferredId) {
      const preferred = candidates.find(candidate => candidate.id === preferredId);
      if (preferred && candidates.length === 1) return preferred;
    }

    return [...candidates].sort((left, right) => {
      const leftTime = Number(left.getFlag(MODULE_ID, "createdAt") ?? left._stats?.createdTime ?? 0);
      const rightTime = Number(right.getFlag(MODULE_ID, "createdAt") ?? right._stats?.createdTime ?? 0);
      if (rightTime !== leftTime) return rightTime - leftTime;
      return String(left.id).localeCompare(String(right.id));
    })[0];
  }

  static async #relinkRecoveredDraft(actor, candidates) {
    const selected = this.#selectDraftCandidate(candidates);
    await actor.setFlag(MODULE_ID, "draftActorId", selected.id);
    this.#reportDuplicateDrafts(actor, candidates, selected);
    console.info(`${MODULE_ID} | Recovered Character Creation Draft ${selected.id} for ${actor.name}.`);
    return selected;
  }

  static #reportDuplicateDrafts(actor, candidates, selected) {
    if (candidates.length < 2) return;
    const orphanIds = candidates.filter(candidate => candidate.id !== selected.id).map(candidate => candidate.id);
    console.warn(`${MODULE_ID} | Multiple Character Creation Drafts were found for ${actor.name}.`, {
      selectedDraftId: selected.id,
      preservedOrphanDraftIds: orphanIds
    });
    if (game.user.isGM) {
      ui.notifications.warn(
        `Character Builder recovered one Draft for ${actor.name} and preserved ${orphanIds.length} older duplicate Draft${orphanIds.length === 1 ? "" : "s"} for GM inspection.`
      );
    }
  }

  static async #waitForConcurrentDraft(actor) {
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 100));
      const linked = this.#linkedDraft(actor);
      if (linked) return linked;
      const candidates = this.#recoverableDrafts(actor);
      if (candidates.length) return this.#relinkRecoveredDraft(actor, candidates);
      const lock = actor.getFlag(MODULE_ID, "draftCreationLock");
      if (!lock || (Date.now() - Number(lock.createdAt ?? 0)) > 5000) break;
    }
    return null;
  }

  static async #getOrCreateFolder() {
    let folder = game.folders.find(candidate =>
      candidate.type === "Actor" &&
      candidate.name === DRAFT_FOLDER_NAME &&
      candidate.getFlag(MODULE_ID, "draftFolder")
    );
    if (folder) return folder;

    folder = await Folder.create({
      name: DRAFT_FOLDER_NAME,
      type: "Actor",
      sorting: "a",
      flags: { [MODULE_ID]: { draftFolder: true } }
    });
    return folder;
  }
}
