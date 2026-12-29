import { lockedError } from "../utils/errors.mjs";
import { RestAccessService } from "./rest-access-service.mjs";
import { MODULE_ID } from "../constants.mjs";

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
    if (RestAccessService.enabled() && !grant?.available && !current?.nativeRestCompleted) throw new Error("This rest is not authorized by the GM.");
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
      throw new Error("This rest session has an older authorization. Cancel its pending choices and reopen the rest.");
    }
    if (current?.id && current.restType === type && current.status !== "complete") return current;
    if (current?.id && current.restType !== type && current.status !== "complete") {
      throw new Error(`Finish or cancel the pending ${current.restType === "short" ? "Short" : "Long"} Rest management session first.`);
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
    if (!current?.id || current.id !== sessionId) throw new Error("This Character Keeper session expired. Close it and reopen the current rest.");
    if (RestAccessService.enabled() && !current.nativeRestCompleted && !current.nativeExecutionPending) RestAccessService.assertMayStart(actor, current.restType, current.grantId);
    return current;
  }

  static async update(actor, changes = {}, expectedId = null) {
    const current = expectedId ? this.assertCurrent(actor, expectedId) : this.get(actor);
    if (!current?.id) throw new Error("No Character Keeper rest session is active.");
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
    if (!current?.id) throw new Error("No Character Keeper rest session is active.");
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
    if (!current?.id) throw new Error("No Character Keeper rest session is active.");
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
    if (!current?.id) throw new Error("No Character Keeper rest session is active.");
    if (current.nativeExecutionPending && !current.nativeRestCompleted) throw lockedError("Native rest is safety-locked after an interrupted execution.");
    if (current.nativeRestCompleted) {
      throw new Error("The native rest already completed. Use recovery to discard only the pending Character Keeper changes.");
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
      throw new Error("Character Keeper could not fully discard the pending rest changes.");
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
    if (session.nativeExecutionPending && !session.nativeRestCompleted) throw lockedError("Native rest is safety-locked after an interrupted execution.");
    if (session.nativeRestCompleted) throw new Error("This rest has already completed and its pending Character Keeper changes must be applied or recovered.");
    await this.clear(actor, session.id);
  }

  static #assertRecoveryGM(actor) {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id) || !actor?.isOwner) throw new Error("Only the active GM may resolve an interrupted rest.");
  }

  // Explicit administrative acknowledgement, never rerun an uncertain native rest.
  static async acknowledgeNativeCompletion(actor, sessionId) {
    this.#assertRecoveryGM(actor);
    const session = this.get(actor);
    if (!session?.nativeExecutionPending || session.nativeRestCompleted || session.id !== sessionId) throw new Error("The interrupted rest session changed.");
    if (session.nativeExecutionStage === "preparing") throw new Error("The rest was interrupted before native execution. Inspect the preparation and use Resolve Without Replay.");
    return this.update(actor, { nativeExecutionPending: false, nativeRestCompleted: true,
      nativeRestCompletedAt: Date.now(), status: "applying", nativeRestResult: { administrativeConfirmation: true },
      recoveryAcknowledgedBy: game.user.id, recoveryAcknowledgedAt: Date.now() });
  }

  static async resolveInterrupted(actor, sessionId) {
    this.#assertRecoveryGM(actor);
    const session = this.get(actor);
    if (!session || session.id !== sessionId || !(session.nativeExecutionPending || session.nativeRestCompleted)) throw new Error("The interrupted rest session changed.");
    if (actor.getFlag(MODULE_ID, "runtimeManagementSafetyLock")) throw new Error("A separate failed transaction requires GM inspection first.");
    // Resolve without applying or reversing ANY actor changes. Consume only
    // the original grant; the GM must reconcile partially applied operations.
    if (session.grantId) {
      const grant = RestAccessService.entry(actor, session.restType);
      if (grant?.grantId !== session.grantId) throw new Error("The original rest authorization is missing or changed.");
      if (grant.available) await RestAccessService.consume(actor, session.restType, { grantId: session.grantId, restSessionId: session.id, administrativelyResolved: true });
      else if (!grant.consumedAt || grant.restSessionId !== session.id) throw new Error("The original authorization was not consumed by this session.");
      if (RestAccessService.entry(actor, session.restType)?.available) throw new Error("Could not consume the original authorization.");
    }
    await this.clear(actor);
  }

  static async recover(actor) {
    const session = this.get(actor);
    if (!session?.id) return;
    if (!session.nativeRestCompleted) throw new Error("This Character Keeper session can still be cancelled normally.");
    if (session.survivalPlan && (!session.suppliesApplied || !session.survivalApplied)) throw new Error("Mandatory survival operations remain pending.");
    if (actor.getFlag(MODULE_ID, "runtimeManagementSafetyLock")) {
      throw lockedError("This Actor is safety-locked after a failed Character Keeper rollback. A GM must inspect it before the session can be cleared.");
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
