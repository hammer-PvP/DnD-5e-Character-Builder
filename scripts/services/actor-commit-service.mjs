import { prepareFamiliars } from "./warcraft-familiars.mjs";
import { stampInitialInvocations } from "./invocation-acquisition.mjs";
import { DASKnownFormsSyncService } from "./das-known-forms-sync-service.mjs";
import { gainedSlotUpdate } from "../utils/live-actor-values.mjs";
import { repairAdvancementRecords } from "../utils/advancement-utils.mjs";
import { MODULE_ID, MODULE_VERSION } from "../constants.mjs";
import { AdditionalNativeSpellProgressionService } from "./additional-native-spell-progression-service.mjs";
import { AgonizingBlastBindingService } from "./agonizing-blast-binding-service.mjs";
import { TemporaryActorService } from "./temporary-actor-service.mjs";
import { AdvancementCompletionGateService } from "./advancement-completion-gate-service.mjs";
import { InternalActorReferenceRebindingService } from "./internal-actor-reference-rebinding-service.mjs";
import { GhostToolReconciliationService } from "./ghost-tool-reconciliation-service.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Applies a completed Character Creation Draft as one recoverable protected
 * transaction. A persistent safety snapshot is written before the first live
 * Actor mutation so interrupted connections can be restored on reconnect.
 */
export class ActorCommitService {
  static async commit(actor, draft, { transactionToken, onProgress, registry = null } = {}) {
    if (!actor || !draft) throw new Error(t("CB.ActorCommit.TheActorOrCharacterCreationDraft"));
    if (!transactionToken) throw new Error(t("CB.ActorCommit.TheCharacterCreationTransactionGuardRejected"));
    if (actor.getFlag(MODULE_ID, "commitSafetyLock")) {
      throw new Error(t("CB.ActorCommit.CharacterBuilderChangesAreLockedFor"));
    }

    const existingTransaction = actor.getFlag(MODULE_ID, "creationTransaction");
    if (existingTransaction?.status === "applying") {
      throw new Error(t("CB.ActorCommit.AProtectedCharacterCreationCommitIs"));
    }
    if (existingTransaction?.status === "complete") await this.#finishCompletedRecovery(actor, existingTransaction);

    const progress = async (percent, stage, detail) => {
      if (typeof onProgress === "function") await onProgress({ percent, stage, detail });
    };

    let stage = t("CB.Common.ValidatingDraft");
    let transactionStarted = false;
    const snapshot = this.#actorSnapshot(actor);
    const transactionId = foundry.utils.randomID?.(24) ?? crypto.randomUUID();

    try {
      await progress(4, stage, t("CB.ActorCommit.CheckingTheCompletedCharacterCreationDraft"));
      if (draft.getFlag(MODULE_ID, "sourceActorId") !== actor.id) {
        throw new Error(t("CB.ActorCommit.ThisCharacterCreationDraftDoesNot"));
      }
      if (!draft.items.some(item => item.type === "class")) {
        throw new Error(t("CB.ActorCommit.TheCharacterCreationDraftHasNo"));
      }
      await repairAdvancementRecords(draft);
      await AdvancementCompletionGateService.assertComplete(draft, {
        registry,
        context: t("CB.Common.CharacterCreation")
      });

      stage = t("CB.Common.PreparingChanges");
      await progress(12, stage, t("CB.ActorCommit.CreatingThePersistentSafetySnapshotAnd"));
      const transaction = {
        transactionId,
        idempotencyToken: transactionToken,
        type: "character-creation",
        status: "applying",
        actorId: actor.id,
        draftId: draft.id,
        startedAt: Date.now(),
        lastProgressAt: Date.now(),
        startedBy: game.user.id,
        completedStages: [t("CB.Common.ValidatingDraft")],
        snapshot
      };
      await actor.setFlag(MODULE_ID, "creationTransaction", transaction);
      transactionStarted = true;

      const draftData = this.#documentSource(draft);
      const toolReconciliation = GhostToolReconciliationService.reconcileCreationSystem(
        draft, draftData.system, snapshot.system
      );
      draftData.system = toolReconciliation.system;
      if (toolReconciliation.removed.length || toolReconciliation.restored.length) {
        console.info(`${MODULE_ID} | Character Creation reconciled Tool transaction residue for ${actor.name}.`, {
          removed: toolReconciliation.removed,
          restored: toolReconciliation.restored
        });
      }
      const characterName = String(draft.getFlag(MODULE_ID, "buildState")?.characterName ?? actor.name ?? "").trim()
        || actor.name;
      const prototypeToken = this.#plainClone(draftData.prototypeToken ?? {});
      prototypeToken.name = characterName;
      const itemData = draft.items.map(item => {
        const source = this.#documentSource(item);
        source.flags ??= {};
        source.flags[MODULE_ID] = {
          ...(source.flags[MODULE_ID] ?? {}),
          creationTransactionId: transactionId,
          creationIdempotencyToken: transactionToken
        };
        return source;
      });
      stampInitialInvocations(itemData, transactionId);
      prepareFamiliars(draft,itemData);
      AdditionalNativeSpellProgressionService.assignGrantedSpells(draft, itemData);
      InternalActorReferenceRebindingService.prepare(actor, draft, {...draftData, prototypeToken}, itemData);
      const baseUpdate = this.#flattenForUpdate({
        system: draftData.system,
        prototypeToken,
        img: draftData.img,
        name: characterName
      });
      await this.#recordStage(actor, t("CB.Common.PreparingChanges"));

      stage = t("CB.ActorCommit.ApplyingOriginsAndSpecies");
      await progress(24, stage, t("CB.ActorCommit.TransferringTheCompletedActorSourceData"));
      await actor.update(baseUpdate, {
        characterBuilder: true,
        characterBuilderTransactionId: transactionId,
        characterBuilderIdempotencyToken: transactionToken
      });
      await this.#recordStage(actor, stage);

      stage = t("CB.ActorCommit.ApplyingBackgroundAndAbilityScores");
      await progress(36, stage, t("CB.ActorCommit.VerifyingBackgroundAbilityScoresAndOrigin"));
      for (const ability of ["str", "dex", "con", "int", "wis", "cha"]) {
        const expected = Number(draft.system?.abilities?.[ability]?.value);
        const actual = Number(actor.system?.abilities?.[ability]?.value);
        if (Number.isFinite(expected) && actual !== expected) {
          throw new Error(t("CB.ActorCommit.DidNotTransferCorrectlyExpectedFound", { ability: ability.toUpperCase(), expected, actual }));
        }
      }
      await this.#recordStage(actor, stage);

      stage = t("CB.ActorCommit.ApplyingClassAndFeatures");
      await progress(49, stage, t("CB.ActorCommit.RemovingTheActorsPreviousEmbeddedItems"));
      await this.#deleteAllItemsSafely(actor, {
        characterBuilder: true,
        characterBuilderTransactionId: transactionId
      });
      await this.#recordStage(actor, stage);

      stage = t("CB.ActorCommit.CreatingSpellsAndEquipment");
      await progress(66, stage, t("CB.ActorCommit.CreatingFeaturesFeatsSpellsEquipmentAnd"));
      if (itemData.length) {
        await actor.createEmbeddedDocuments("Item", itemData, {
          keepId: true,
          characterBuilder: true,
          characterBuilderTransactionId: transactionId,
          characterBuilderIdempotencyToken: transactionToken
        });
      }
      await InternalActorReferenceRebindingService.rebindActor(actor, { draftId: draft.id,
        reason: "character-creation-materialization",
        render: false
      });
      await AgonizingBlastBindingService.reconcileActor(actor, { reason: "character-creation-commit" });
      InternalActorReferenceRebindingService.verify(actor, draft.id);
      const missing = itemData.filter(item => !actor.items.get(item._id));
      if (missing.length) throw new Error(t("CB.ActorCommit.EmbeddedItemDocumentSWereNot", { missingCount: missing.length }));
      await this.#recordStage(actor, stage);

      stage = t("CB.Common.UpdatingActorData");
      await progress(82, stage, t("CB.ActorCommit.SynchronizingDerivedHitPointsAndValidating"));
      const hp = actor.system.attributes?.hp;
      const derivedMaximum = Number(hp?.effectiveMax ?? hp?.max);
      // D&D5e fills spell slots only at a Long Rest. A new character starts with all of them.
      const ready = gainedSlotUpdate(actor);
      if (Number.isFinite(derivedMaximum) && derivedMaximum >= 0) ready["system.attributes.hp.value"] = derivedMaximum;
      if (Object.keys(ready).length) {
        await actor.update(ready, { characterBuilder: true, characterBuilderTransactionId: transactionId });
      }
      if (!actor.items.some(item => item.type === "class")) throw new Error(t("CB.ActorCommit.TheFinalActorHasNoClass"));
      await this.#recordStage(actor, stage);

      stage = t("CB.ActorCommit.SavingCharacterCreationHistory");
      await progress(92, stage, t("CB.ActorCommit.MarkingCharacterCreationCompleteAndSealing"));
      await actor.update({
        [`flags.${MODULE_ID}.completed`]: {
          completedAt: Date.now(),
          version: MODULE_VERSION,
          transactionId
        },
        [`flags.${MODULE_ID}.creationHistory`]: {
          transactionId,
          idempotencyToken: transactionToken,
          completedAt: Date.now(),
          completedBy: game.user.id,
          draftItemCount: itemData.length,
          toolReconciliation: {
            removed: toolReconciliation.removed,
            restored: toolReconciliation.restored
          }
        },
        [`flags.${MODULE_ID}.creationTransaction.status`]: "complete",
        [`flags.${MODULE_ID}.creationTransaction.completedAt`]: Date.now(),
        [`flags.${MODULE_ID}.draftActorId`]: null
      }, { characterBuilder: true, characterBuilderTransactionId: transactionId });
      await this.#recordStage(actor, stage);

      stage = t("CB.Common.Finalizing");
      await progress(97, stage, t("CB.ActorCommit.ClearingTheTemporaryDraftAndPersistent"));
      if (game.actors.get(draft.id)) {
        try {
          await TemporaryActorService.deleteCharacterDraft(draft, { sourceActorId: actor.id });
        } catch (cleanupError) {
          console.warn(`${MODULE_ID} | Character Creation completed, but the temporary Draft could not be cleaned up.`, cleanupError);
        }
      }
      await actor.unsetFlag(MODULE_ID, "draftActorId");
      await actor.unsetFlag(MODULE_ID, "creationTransaction");
      await progress(100, t("CB.Common.Complete"), t("CB.ActorCommit.TheCharacterWasCreatedSuccessfully"));
      await DASKnownFormsSyncService.safelySync(actor);
      return { actor, transactionId };
    } catch (error) {
      console.error(`${MODULE_ID} | Character Creation commit failed during ${stage}.`, error);
      if (!transactionStarted) {
        if (error?.code === "DND5E_CHARACTER_BUILDER_ADVANCEMENT_INCOMPLETE") throw error;
        const blocked = new Error(t("CB.ActorCommit.CharacterCreationWasBlockedDuringThe", { stage }));
        blocked.cause = error;
        throw blocked;
      }

      try {
        await progress(96, t("CB.ActorCommit.RestoringActor"), t("CB.ActorCommit.TheTransactionFailedDuringRestoringThe", { stage }));
        await this.#restore(actor, snapshot);
        await this.#verifyRestore(actor, snapshot);
        await actor.unsetFlag(MODULE_ID, "creationTransaction");
        await actor.unsetFlag(MODULE_ID, "commitSafetyLock");
        await progress(100, t("CB.Common.ActorRestored"), t("CB.ActorCommit.TheOriginalActorWasRestoredAnd"));
        const restored = new Error(t("CB.ActorCommit.CharacterCreationFailedDuringTheOriginal", { stage }));
        restored.cause = error;
        restored.actorRestored = true;
        throw restored;
      } catch (rollbackError) {
        if (rollbackError?.actorRestored) throw rollbackError;
        console.error(`${MODULE_ID} | Character Creation rollback or verification failed.`, rollbackError);
        try {
          await actor.setFlag(MODULE_ID, "commitSafetyLock", {
            type: "character-creation",
            transactionId,
            lockedAt: Date.now(),
            reason: rollbackError.message
          });
          const current = actor.getFlag(MODULE_ID, "creationTransaction") ?? {};
          await actor.setFlag(MODULE_ID, "creationTransaction", { ...current, status: "rollback-failed", rollbackError: rollbackError.message });
        } catch (lockError) {
          console.error(`${MODULE_ID} | Could not persist the Character Creation safety lock.`, lockError);
        }
        const critical = new Error(t("CB.ActorCommit.CriticalCharacterCreationRollbackFailureCharacter"));
        critical.cause = error;
        critical.rollbackCause = rollbackError;
        critical.criticalRollback = true;
        throw critical;
      }
    }
  }

  static async recoverInterrupted(actor, { notify = true, force = false } = {}) {
    const transaction = actor?.getFlag?.(MODULE_ID, "creationTransaction");
    if (!transaction) return { recovered: false };
    if (!game.user.isGM && !actor.isOwner) return { recovered: false };

    if (transaction.status === "complete") {
      await this.#finishCompletedRecovery(actor, transaction);
      if (notify) ui.notifications.info(t("CB.ActorCommit.FinishedCleaningTheCompletedCharacterCreation", { actorName: actor.name }));
      return { recovered: true, completed: true };
    }
    if (transaction.status !== "applying") return { recovered: false, locked: transaction.status === "rollback-failed" };
    const staleAfterMs = 120000;
    const lastActivity = Number(transaction.lastProgressAt ?? transaction.startedAt ?? 0);
    const age = Date.now() - lastActivity;
    if (!force && Number.isFinite(lastActivity) && age < staleAfterMs) {
      return { recovered: false, deferred: true, retryAfter: Math.max(1000, staleAfterMs - age + 500) };
    }
    if (!transaction.snapshot) throw new Error(t("CB.ActorCommit.TheInterruptedCharacterCreationTransactionFor", { actorName: actor.name }));

    try {
      await this.#restore(actor, transaction.snapshot);
      await this.#verifyRestore(actor, transaction.snapshot);
      await actor.unsetFlag(MODULE_ID, "creationTransaction");
      await actor.unsetFlag(MODULE_ID, "commitSafetyLock");
      if (notify) ui.notifications.warn(t("CB.ActorCommit.InterruptedCharacterCreationForWasRestored", { actorName: actor.name }), { permanent: true });
      return { recovered: true, restored: true };
    } catch (error) {
      console.error(`${MODULE_ID} | Interrupted Character Creation recovery failed for ${actor.name}.`, error);
      await actor.setFlag(MODULE_ID, "commitSafetyLock", {
        type: "character-creation",
        transactionId: transaction.transactionId,
        lockedAt: Date.now(),
        reason: error.message
      });
      throw error;
    }
  }

  static async recoverOwnedInterruptedTransactions() {
    const results = [];
    for (const actor of game.actors.filter(candidate => candidate.type === "character" && candidate.getFlag(MODULE_ID, "creationTransaction"))) {
      if (!game.user.isGM && !actor.isOwner) continue;
      try {
        const result = await this.recoverInterrupted(actor);
        results.push(result);
        if (result?.deferred) this.#scheduleRecovery(actor.id, result.retryAfter);
      } catch (error) {
        ui.notifications.error(t("CB.ActorCommit.CharacterCreationRecoveryFailedFor", { actorName: actor.name, message: error.message }), { permanent: true });
      }
    }
    return results;
  }

  static #scheduleRecovery(actorId, delay) {
    setTimeout(async () => {
      const actor = game.actors.get(actorId);
      if (!actor?.getFlag(MODULE_ID, "creationTransaction")) return;
      try {
        const result = await this.recoverInterrupted(actor);
        if (result?.deferred) this.#scheduleRecovery(actorId, result.retryAfter);
      } catch (error) {
        ui.notifications.error(t("CB.ActorCommit.CharacterCreationRecoveryFailedFor", { actorName: actor.name, message: error.message }), { permanent: true });
      }
    }, Math.max(1000, Number(delay) || 1000));
  }

  static #actorSnapshot(actor) {
    const source = this.#documentSource(actor);
    source.items = actor.items.map(item => this.#documentSource(item));
    return source;
  }

  static #documentSource(document) {
    const source = document?._source ?? document?.toObject?.() ?? {};
    return this.#plainClone(source);
  }

  static #plainClone(value, path = []) {
    if (Array.isArray(value)) return value.map((entry, index) => this.#plainClone(entry, [...path, index]));
    if (value instanceof Set) return Array.from(value, entry => this.#plainClone(entry, path));
    if (value instanceof Map) return Object.fromEntries(Array.from(value.entries(), ([key, entry]) => [key, this.#plainClone(entry, [...path, key])]));
    if (!value || typeof value !== "object") return value;

    const clone = {};
    const currentField = String(path.at(-1) ?? "");
    const isSensesField = currentField === "senses";
    const legacySenseKeys = new Set(["darkvision", "blindsight", "tremorsense", "truesight"]);
    for (const key of Object.keys(value)) {
      if (isSensesField && legacySenseKeys.has(key)) continue;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor && !("value" in descriptor)) continue;
      const entry = descriptor ? descriptor.value : value[key];
      clone[key] = this.#plainClone(entry, [...path, key]);
    }
    return clone;
  }

  static #flattenForUpdate(value, prefix = "", output = {}) {
    if (Array.isArray(value) || value === null || typeof value !== "object") {
      if (prefix) output[prefix] = this.#plainClone(value);
      return output;
    }
    const keys = Object.keys(value);
    if (!keys.length) {
      if (prefix) output[prefix] = {};
      return output;
    }
    for (const key of keys) {
      const path = prefix ? `${prefix}.${key}` : key;
      this.#flattenForUpdate(value[key], path, output);
    }
    return output;
  }

  static async #recordStage(actor, stage) {
    const transaction = actor.getFlag(MODULE_ID, "creationTransaction");
    if (!transaction || transaction.status !== "applying") return;
    const completedStages = [...new Set([...(transaction.completedStages ?? []), stage])];
    await actor.update({
      [`flags.${MODULE_ID}.creationTransaction.completedStages`]: completedStages,
      [`flags.${MODULE_ID}.creationTransaction.lastProgressAt`]: Date.now()
    }, { characterBuilderTransactionProgress: true });
  }

  static async #finishCompletedRecovery(actor, transaction) {
    const draft = transaction?.draftId ? game.actors.get(transaction.draftId) : null;
    if (draft?.getFlag(MODULE_ID, "isDraft")) {
      try {
        await TemporaryActorService.deleteCharacterDraft(draft, { sourceActorId: actor.id });
      } catch (cleanupError) {
        console.warn(`${MODULE_ID} | Completed Character Creation recovery could not clean up its Draft.`, cleanupError);
      }
    }
    await actor.unsetFlag(MODULE_ID, "draftActorId");
    await actor.unsetFlag(MODULE_ID, "creationTransaction");
  }

  static async #restore(actor, snapshot) {
    const restoreItems = this.#plainClone(snapshot.items ?? []);
    const update = this.#flattenForUpdate({
      system: snapshot.system,
      prototypeToken: snapshot.prototypeToken,
      img: snapshot.img,
      name: snapshot.name
    });
    await actor.update(update, { characterBuilderRollback: true });

    await this.#deleteAllItemsSafely(actor, { characterBuilderRollback: true });
    if (restoreItems.length) {
      await actor.createEmbeddedDocuments("Item", restoreItems, {
        keepId: true,
        characterBuilderRollback: true
      });
    }

    const snapshotFlags = this.#plainClone(snapshot.flags?.[MODULE_ID] ?? {});
    await actor.update({ [`flags.${MODULE_ID}`]: new foundry.data.operators.ForcedDeletion() }, { characterBuilderRollback: true });
    if (Object.keys(snapshotFlags).length) {
      await actor.update({ [`flags.${MODULE_ID}`]: snapshotFlags }, { characterBuilderRollback: true });
    }
  }

  static async #deleteAllItemsSafely(actor, options = {}) {
    // D&D5e Cast activities can own cached spell Items and schedule their own
    // asynchronous cleanup. Delete cached children first, then every remaining
    // root with deleteContents disabled so no embedded ID is submitted twice.
    const cachedIds = actor.items.filter(item => String(item.getFlag("dnd5e", "cachedFor") ?? ""))
      .map(item => item.id)
      .filter(id => actor.items.has(id));
    if (cachedIds.length) {
      await actor.deleteEmbeddedDocuments("Item", cachedIds, { ...options, deleteContents: false });
    }
    const remainingIds = actor.items.map(item => item.id).filter(id => actor.items.has(id));
    if (remainingIds.length) {
      await actor.deleteEmbeddedDocuments("Item", remainingIds, { ...options, deleteContents: false });
    }
  }

  static async #verifyRestore(actor, snapshot) {
    if (actor.name !== snapshot.name) throw new Error(t("CB.ActorCommit.TheActorNameDidNotRestore"));
    const expectedIds = [...(snapshot.items ?? [])].map(item => item._id).sort();
    const actualIds = actor.items.map(item => item.id).sort();
    if (expectedIds.length !== actualIds.length || expectedIds.some((id, index) => id !== actualIds[index])) {
      throw new Error(t("CB.ActorCommit.TheActorsEmbeddedItemsDidNot"));
    }
    const expectedClassIds = (snapshot.items ?? []).filter(item => item.type === "class").map(item => item._id).sort();
    const actualClassIds = actor.items.filter(item => item.type === "class").map(item => item.id).sort();
    if (expectedClassIds.join("|") !== actualClassIds.join("|")) throw new Error(t("CB.ActorCommit.TheActorsClassItemsDidNot"));
  }
}
