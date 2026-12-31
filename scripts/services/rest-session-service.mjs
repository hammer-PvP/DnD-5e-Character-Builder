import { lockedError } from "../utils/errors.mjs";
import { RestAccessService } from "./rest-access-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Stores the optional Character Keeper choices for one pending Short or Long
 * Rest. The live Actor is not mechanically changed until the native rest has
 * completed. This also locks public rest rolls against close/reopen rerolls.
 */
export class RestSessionService {
  static FLAG = "restManagementSession";

  static get(actor) {
    return foundry.utils.deepClone(actor?.getFlag(MODULE_ID, this.FLAG) ?? null);
  }

  static async getOrCreate(actor, restType) {
    const type = restType === "short" ? "short" : "long";
    let current = this.get(actor);
    const grant = RestAccessService.enabled() ? RestAccessService.entry(actor, type) : null;
    if (RestAccessService.enabled() && !current?.nativeRestCompleted && !current?.nativeExecutionPending) RestAccessService.assertMayStart(actor, type, grant?.grantId);
    if (RestAccessService.enabled() && !grant?.available && !current?.nativeRestCompleted) throw new Error(t("CB.RestSession.ThisRestIsNotAuthorizedBy"));
    // A late client write can leave a staged session bound to an expired grant.
    // Only discard it when a fresh grant exists and no execution was begun.
    const priorGrant = current?.id ? RestAccessService.entry(actor, current.restType) : null;
    if (grant?.available && current?.id && (!priorGrant?.available || current.grantId !== priorGrant.grantId)
        && !RestAccessService.globalReplacementBlocked(actor)) {
      await this.clear(actor, current.id);
      RestAccessService.assertMayStart(actor, type, grant.grantId);
      current = this.get(actor);
    }
    if (current?.id && current.restType === type && !current.nativeRestCompleted && RestAccessService.enabled() && current.grantId !== grant?.grantId) {
      // A legacy pre-0.10 session lacks a grant id. Do not silently bind its
      // staged choices to a different authorization.
      throw new Error(t("CB.RestSession.ThisRestSessionHasAnOlder"));
    }
    if (current?.id && current.restType === type && current.status !== "complete") return current;
    if (current?.id && current.restType !== type && current.status !== "complete") {
      throw new Error((current.restType === "short" ? t("CB.RestSession.FinishOrCancelThePendingShort") : t("CB.RestSession.FinishOrCancelThePendingLong")));
    }
    const session = {
      id: foundry.utils.randomID(),
      restType: type,
      grantId: grant?.grantId ?? null,
      grant: grant ? foundry.utils.deepClone(grant) : null,
      createdAt: Date.now(),
      createdBy: game.user.id,
      status: "pending",
      nativeRestCompleted: false,
      restDecisionPreparation: null,
      longRestLifecycleApplied: false,
      restEffectLifecycleApplied: false,
      keeperChangesApplied: false,
      activeActionId: null,
      operations: {},
      completedActionIds: [],
      rollLocks: {}
    };
    await actor.setFlag(MODULE_ID, this.FLAG, session);
    return session;
  }

  static assertCurrent(actor, sessionId) {
    const current = this.get(actor);
    if (!current?.id || current.id !== sessionId) throw new Error(t("CB.RestSession.ThisCharacterKeeperSessionExpiredClose"));
    if (RestAccessService.enabled() && !current.nativeRestCompleted && !current.nativeExecutionPending) RestAccessService.assertMayStart(actor, current.restType, current.grantId);
    return current;
  }

  static async update(actor, changes = {}, expectedId = null) {
    const current = expectedId ? this.assertCurrent(actor, expectedId) : this.get(actor);
    if (!current?.id) throw new Error(t("CB.RestSession.NoCharacterKeeperRestSessionIs"));
    const next = foundry.utils.mergeObject(current, foundry.utils.deepClone(changes), {
      inplace: false,
      insertKeys: true,
      insertValues: true,
      overwrite: true,
      recursive: true
    });
    await actor.setFlag(MODULE_ID, this.FLAG, next);
    return next;
  }

  static async selectAction(actor, actionId, expectedId = null) {
    return this.update(actor, { activeActionId: actionId ?? null }, expectedId);
  }

  static async setOperation(actor, actionId, payload, expectedId = null) {
    const current = expectedId ? this.assertCurrent(actor, expectedId) : this.get(actor);
    if (!current?.id) throw new Error(t("CB.RestSession.NoCharacterKeeperRestSessionIs"));
    const operations = foundry.utils.deepClone(current.operations ?? {});
    operations[actionId] = {
      actionId,
      payload: foundry.utils.deepClone(payload ?? {}),
      confirmedAt: Date.now(),
      confirmedBy: game.user.id,
      token: operations[actionId]?.token ?? foundry.utils.randomID()
    };
    const completedActionIds = [...new Set([...(current.completedActionIds ?? []), actionId])];
    return this.update(actor, { operations, completedActionIds, activeActionId: actionId }, expectedId);
  }

  static async setRollLock(actor, actionId, data, expectedId = null) {
    const current = expectedId ? this.assertCurrent(actor, expectedId) : this.get(actor);
    if (!current?.id) throw new Error(t("CB.RestSession.NoCharacterKeeperRestSessionIs"));
    const rollLocks = foundry.utils.deepClone(current.rollLocks ?? {});
    rollLocks[actionId] = foundry.utils.deepClone(data);
    return this.update(actor, { rollLocks }, expectedId);
  }

  static async markNativeRestCompleted(actor, result = null, expectedId = null) {
    return this.update(actor, {
      nativeExecutionPending: false,
      nativeExecutionStage: null,
      nativeRestCompleted: true,
      nativeRestCompletedAt: Date.now(),
      nativeRestResult: result ? this.#serializableRestResult(result) : null,
      status: "applying"
    }, expectedId);
  }

  static async discardChanges(actor, { preserveRollLocks = true, expectedId = null } = {}) {
    const current = expectedId ? this.assertCurrent(actor, expectedId) : this.get(actor);
    if (!current?.id) throw new Error(t("CB.RestSession.NoCharacterKeeperRestSessionIs"));
    if (current.nativeExecutionPending && !current.nativeRestCompleted) throw lockedError(t("CB.RestSession.NativeRestIsSafetyLockedAfter"));
    if (current.nativeRestCompleted) {
      throw new Error(t("CB.RestSession.TheNativeRestAlreadyCompletedUse"));
    }

    // Foundry recursively merges object-valued flags. Use ForcedReplacement
    // so empty operation maps actually discard their prior keys.
    const next = foundry.utils.deepClone(current);
    next.operations = {};
    next.supplySelection = { ids: [], confirmed: false };
    next.supplyPlan = null;
    next.survivalPlan = null;
    next.completedActionIds = [];
    next.restDecisionPreparation = null;
    next.rollLocks = preserveRollLocks
      ? foundry.utils.deepClone(current.rollLocks ?? {})
      : {};
    next.status = "pending";

    if (expectedId) this.assertCurrent(actor, expectedId);
    await actor.update({ [`flags.${MODULE_ID}.${this.FLAG}`]: foundry.data.operators.ForcedReplacement.create(next) });
    const saved = this.get(actor);
    const operationsRemain = Object.keys(saved?.operations ?? {}).length > 0;
    const completedRemain = (saved?.completedActionIds ?? []).length > 0;
    if (operationsRemain || completedRemain) {
      throw new Error(t("CB.Common.CharacterKeeperCouldNotFullyDiscard"));
    }
    return saved;
  }

  static async clear(actor, expectedId = null) {
    if (expectedId && this.get(actor)?.id !== expectedId) return;
    if (!actor?.getFlag(MODULE_ID, this.FLAG)) return;
    await actor.unsetFlag(MODULE_ID, this.FLAG);
  }

  static async cancel(actor, expectedId = null) {
    const session = expectedId ? this.assertCurrent(actor, expectedId) : this.get(actor);
    if (!session?.id) return;
    if (session.nativeExecutionPending && !session.nativeRestCompleted) throw lockedError(t("CB.RestSession.NativeRestIsSafetyLockedAfter"));
    if (session.nativeRestCompleted) throw new Error(t("CB.RestSession.ThisRestHasAlreadyCompletedAnd"));
    await this.clear(actor, session.id);
  }

  static #assertRecoveryGM(actor) {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id) || !actor?.isOwner) throw new Error(t("CB.RestSession.OnlyTheActiveGMMayResolve"));
  }

  // Explicit administrative acknowledgement, never rerun an uncertain native rest.
  static async acknowledgeNativeCompletion(actor, sessionId) {
    this.#assertRecoveryGM(actor);
    const session = this.get(actor);
    if (!session?.nativeExecutionPending || session.nativeRestCompleted || session.id !== sessionId) throw new Error(t("CB.RestSession.TheInterruptedRestSessionChanged"));
    if (session.nativeExecutionStage === "preparing") throw new Error(t("CB.RestSession.TheRestWasInterruptedBeforeNative"));
    return this.update(actor, { nativeExecutionPending: false, nativeRestCompleted: true,
      nativeRestCompletedAt: Date.now(), status: "applying", nativeRestResult: { administrativeConfirmation: true },
      recoveryAcknowledgedBy: game.user.id, recoveryAcknowledgedAt: Date.now() });
  }

  static async resolveInterrupted(actor, sessionId) {
    this.#assertRecoveryGM(actor);
    const session = this.get(actor);
    if (!session || session.id !== sessionId || !(session.nativeExecutionPending || session.nativeRestCompleted)) throw new Error(t("CB.RestSession.TheInterruptedRestSessionChanged"));
    if (actor.getFlag(MODULE_ID, "runtimeManagementSafetyLock")) throw new Error(t("CB.RestSession.ASeparateFailedTransactionRequiresGM"));
    // Resolve without applying or reversing ANY actor changes. Consume only
    // the original grant; the GM must reconcile partially applied operations.
    if (session.grantId) {
      const grant = RestAccessService.entry(actor, session.restType);
      if (grant?.grantId !== session.grantId) throw new Error(t("CB.RestSession.TheOriginalRestAuthorizationIsMissing"));
      if (grant.available) await RestAccessService.consume(actor, session.restType, { grantId: session.grantId, restSessionId: session.id, administrativelyResolved: true });
      else if (!grant.consumedAt || grant.restSessionId !== session.id) throw new Error(t("CB.RestSession.TheOriginalAuthorizationWasNotConsumed"));
      if (RestAccessService.entry(actor, session.restType)?.available) throw new Error(t("CB.RestSession.CouldNotConsumeTheOriginalAuthorization"));
    }
    await this.clear(actor);
  }

  static async recover(actor) {
    const session = this.get(actor);
    if (!session?.id) return;
    if (!session.nativeRestCompleted) throw new Error(t("CB.RestSession.ThisCharacterKeeperSessionCanStill"));
    if (session.survivalPlan && (!session.suppliesApplied || !session.survivalApplied)) throw new Error(t("CB.RestSession.MandatorySurvivalOperationsRemainPending"));
    if (actor.getFlag(MODULE_ID, "runtimeManagementSafetyLock")) {
      throw lockedError(t("CB.RestSession.ThisActorIsSafetyLockedAfter"));
    }
    // Discarding optional Keeper work must never re-authorize an already
    // completed native rest.
    if (session.grantId) await RestAccessService.consume(actor, session.restType, { grantId:session.grantId, restSessionId:session.id });
    await this.clear(actor);
  }

  static #serializableRestResult(result) {
    return { completed: true, type: result.type ?? null,
      messageId: result.message?.id ?? null,
      dhp: Number.isFinite(result.dhp) ? result.dhp : null,
      dhd: Number.isFinite(result.dhd) ? result.dhd : null };
  }
}
