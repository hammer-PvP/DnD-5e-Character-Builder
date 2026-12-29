import { MODULE_ID, DRAFT_FOLDER_NAME } from "../constants.mjs";
import { LevelUpService } from "./level-up-service.mjs";
import { TemporaryActorService } from "./temporary-actor-service.mjs";
import { PendingState } from "../utils/pending-state.mjs";

export class LevelUpDraftManager {
  static #state = new PendingState("levelUpState");

  static async getOrCreate(actor) {
    const draftId = actor.getFlag(MODULE_ID, "levelUpDraftId");
    const existing = draftId ? game.actors.get(draftId) : null;
    if (existing) {
      if (existing.id === actor.id || existing.type !== "character" || !existing.getFlag(MODULE_ID, "isLevelUpDraft")
        || existing.getFlag(MODULE_ID, "sourceActorId") !== actor.id || existing.getFlag(MODULE_ID, "recoveredTransaction")) {
        throw new Error("Invalid Level Up Draft reference. Ask the GM to review Character Data Normalizer before continuing.");
      }
      return existing;
    }

    return TemporaryActorService.createLevelUpDraft(actor, {
      levelUpState: this.#initialState(actor)
    });
  }

  /** The state as the screen shows it: what is on the server, and the choices that still wait for Continue. */
  static getState(draft) {
    return this.#state.read(draft);
  }

  /** Keep a choice of the current screen. The next `setState` writes it together with everything else. */
  static stageState(draft, changes) {
    return this.#state.stage(draft, changes);
  }

  static hasPendingState(draft) {
    return this.#state.pending(draft);
  }

  /** After a write of the whole state by other means. */
  static dropPendingState(draft) {
    this.#state.drop(draft);
  }

  static setState(draft, changes) {
    return this.#state.write(draft, changes);
  }

  static async restartClassSelection(actor) {
    if (!actor?.isOwner) throw new Error("You do not own this Actor.");
    const draftId = actor.getFlag(MODULE_ID, "levelUpDraftId");
    const draft = draftId ? game.actors.get(draftId) : null;
    const { HitPointAdvancementService } = await import("./hit-point-advancement-service.mjs");
    const lock = HitPointAdvancementService.lockedRoll(actor);
    if (draft) {
      await TemporaryActorService.deleteLevelUpDraft(draft, {
        sourceActorId: actor.id,
        transactionId: this.getState(draft).transactionId ?? null
      });
    } else {
      await actor.unsetFlag(MODULE_ID, "levelUpDraftId");
    }
    const fresh = await this.getOrCreate(actor);
    await this.setState(fresh, {
      transactionId: lock?.transactionId ?? this.getState(fresh).transactionId,
      step: "class",
      restartClassSelection: Boolean(lock),
      retainedHitPointRoll: lock ? {
        raw: Number(lock.result?.raw ?? 0),
        denomination: lock.result?.denomination ?? lock.denomination ?? null
      } : null
    });
    return fresh;
  }

  static async discard(actor, { gmReset = false } = {}) {
    if (!game.user.isGM || !gmReset) {
      throw new Error("Only an explicit GM reset can delete a pending Level Up and release its locked Hit Die result.");
    }
    const draftId = actor.getFlag(MODULE_ID, "levelUpDraftId");
    const draft = draftId ? game.actors.get(draftId) : null;
    const { HitPointAdvancementService } = await import("./hit-point-advancement-service.mjs");
    await HitPointAdvancementService.clearLockedRoll(actor, {
      reason: "gm-reset",
      archive: true
    });
    if (draft) {
      await TemporaryActorService.deleteLevelUpDraft(draft, {
        sourceActorId: actor.id,
        transactionId: this.getState(draft).transactionId ?? null
      });
    } else {
      await actor.unsetFlag(MODULE_ID, "levelUpDraftId");
    }
  }

  static #initialState(actor) {
    const sourceCharacterLevel = LevelUpService.actorLevel(actor);
    const hp = actor.system?.attributes?.hp ?? {};
    return {
      transactionId: foundry.utils.randomID(),
      step: "class",
      sourceCharacterLevel,
      targetCharacterLevel: Math.min(20, sourceCharacterLevel + 1),
      sourceHpValue: Number(hp.value ?? 0),
      sourceHpMaximum: Number(hp.effectiveMax ?? hp.max ?? hp.value ?? 0),
      selectedClassId: null,
      selectedClassSourceUuid: null,
      selectedClassIdentifier: null,
      selectedClassName: null,
      multiclass: false,
      sourceClassLevel: null,
      targetClassLevel: null,
      hpMethod: null,
      hpResult: null,
      restartClassSelection: false,
      retainedHitPointRoll: null,
      choiceAnswers: [],
      choicePlaces: [],
      pendingAdvancements: [],
      featuresApplied: false,
      nativeRunning: false,
      nativeComplete: false,
      screen: null,
      menu: null,
      choiceForm: [],
      spellsRecorded: false,
      itemGrantIntegrity: { items: [], repairedItemIds: [] },
      itemGrantReconciliation: { items: [], repairedItemIds: [] },
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false,
      createdItemIds: [],
      historyPreview: null
    };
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
