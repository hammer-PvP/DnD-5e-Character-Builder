import { lockedError } from "../utils/errors.mjs";
import { SurvivalManagementService } from "./survival-management-service.mjs";
import { CalendarIntegrationService } from "./calendar-integration-service.mjs";
import { RestAccessService } from "./rest-access-service.mjs";
import { RestSessionService } from "./rest-session-service.mjs";
import { GlobalRestService } from "./global-rest-service.mjs";
import { t } from "../utils/i18n.mjs";
const REST_RECOVERY_MODULE_ID = "rest-recovery";
const REST_RECOVERY_APP_CLASS = "rest-recovery-rest-workflow";
const DISCOVERY_FAILSAFE_MS = 5000;
const COMPLETION_FAILSAFE_MS = 30000;

/**
 * Executes the authoritative D&D5e rest while allowing known external rest
 * providers to take over the native dialog asynchronously.
 *
 * Character Keeper remains responsible for staging/applying its own choices.
 * This service only bridges the point where actor.initiateRest() may return
 * false because another module has claimed the rest and will complete it later.
 */
export class RestExecutionHandoffService {
  static #pending = new Map();
  static #executing = new Set();

  static restRecoveryActive() {
    return game.modules.get(REST_RECOVERY_MODULE_ID)?.active === true;
  }

  static isExecuting(actor) { return this.#executing.has(actor?.uuid ?? actor?.id); }

  static provider() {
    return this.restRecoveryActive() ? REST_RECOVERY_MODULE_ID : "dnd5e";
  }

  static async execute(actor, restType, restConfig = {}, { sessionId = null, preparedByKeeper = false } = {}) {
    if (!actor || actor.type !== "character") throw new Error(t("CB.RestExecutionHandoff.APlayerCharacterActorIsRequired"));
    const key = actor.uuid ?? actor.id;
    if (this.#executing.has(key)) throw new Error(t("CB.RestExecutionHandoff.ANativeRestIsAlreadyExecuting"));
    this.#executing.add(key);
    try { return await this.#execute(actor, restType, restConfig, sessionId, preparedByKeeper); }
    finally { this.#executing.delete(key); }
  }

  static async #execute(actor, restType, restConfig, sessionId, preparedByKeeper) {
    const type = restType === "short" ? "short" : "long";
    const managed = RestAccessService.enabled();
    const grant = managed ? RestAccessService.entry(actor, type) : null;
    const session = RestSessionService.get(actor);
    if (managed && (!grant?.available || !session?.id || session.id !== sessionId || session.grantId !== grant.grantId || session.nativeRestCompleted)) throw new Error(t("CB.RestExecutionHandoff.TheRestAuthorizationIsMissingStale"));
    if (session?.nativeExecutionPending && !session.nativeRestCompleted && !(preparedByKeeper && session.id === sessionId && session.nativeExecutionStage === "preparing")) throw lockedError(t("CB.RestExecutionHandoff.NativeRestIsSafetyLockedAfter"));
    if (managed && !session?.nativeExecutionPending) RestAccessService.assertMayStart(actor, type, grant.grantId);
    if (grant?.scope === "global") CalendarIntegrationService.requireActive(grant.calendarId);
    if (managed && this.restRecoveryActive()) throw new Error(t("CB.RestExecutionHandoff.DisableRestRecoveryBeforeUsingGM"));
    const provider = this.provider();
    const config = {
      ...this.#cloneConfig(restConfig),
      type,
      characterBuilderRestBypass: true,
      characterBuilderRestSessionId: sessionId
    };

    // The native request field is a foreign ChatMessage document, not a bypass boolean.
    const Message = foundry.documents.BaseChatMessage;
    if (!(config.request instanceof Message)) delete config.request;
    if (managed) {
      config.advanceTime = false;
      config.advanceBastionTurn = false;
      config.duration = grant.duration ?? (type === "short" ? GlobalRestService.settings().shortMinutes : GlobalRestService.settings().longMinutes);
      const clock = grant.scope === "global" ? CalendarIntegrationService.requireActive(grant.calendarId) : null;
      // Calendar-managed recharge is handled by the single world-time advance.
      // Manual recharge occurs once per actor only when the global event crosses a date boundary.
      const newDate = clock && Number.isFinite(grant.worldTimeFrom) && Number.isFinite(grant.worldTimeTo)
        && SurvivalManagementService.dayAt(clock.calendar, grant.worldTimeTo) > SurvivalManagementService.dayAt(clock.calendar, grant.worldTimeFrom);
      config.newDay = Boolean(newDate);
      config.recoverDailyUses = Boolean(newDate && clock.manualRecovery);
      if (session?.survivalPlan) config.exhaustionDelta = 0; // selective recovery is performed once after supplies by SurvivalManagementService
      if (type === "long" && !session?.survivalPlan && SurvivalManagementService.recoveryBlocked(actor)) config.exhaustionDelta = 0;
    }
    if (provider === "dnd5e") {
      // A native result alone is not proof of completion: preRestCompleted can veto
      // the update while returning a result. Observe the actual completion hook.
      let completed = false;
      const hook = Hooks.on("dnd5e.restCompleted", (target, _result, rest) => {
        if (target === actor && rest?.type === type && rest?.characterBuilderRestBypass) completed = true;
      });
      // The native dialog can return different duration/newDay options. Reapply
      // the authoritative grant immediately after it closes and before recovery.
      const before = managed ? Hooks.on(`dnd5e.${type}Rest`, (target, rest) => {
        if (target !== actor || !rest?.characterBuilderRestBypass) return;
        if (grant.scope === "global") {
          const clock = CalendarIntegrationService.status();
          if (!clock.active || (grant.calendarId && clock.id !== grant.calendarId)) return false;
        }
        for (const key of ["advanceTime", "advanceBastionTurn", "duration", "newDay", "recoverDailyUses", "exhaustionDelta"]) {
          if (Object.hasOwn(config, key)) rest[key] = config[key];
        }
      }) : null;
      try {
        if (managed) {
          // The GM or an unrestricted player needs no native request at all.
          // For restricted player rests, create a genuine request linked to the
          // existing one-use CB authorization. Never change allowRests globally.
          if (!game.user.isGM && !game.settings.get("dnd5e", "allowRests") && !config.request) {
            const previous = game.messages.get(session.nativeRequestId);
            const valid = previous instanceof Message && previous.getFlag("dnd5e-character-builder", "restGrantId") === grant.grantId;
            config.request = valid ? previous : await ChatMessage.create({
              type: "request", flavor: t("CB.RestExecutionHandoff.CharacterBuilderAuthorization", { type: RestAccessService.label(type) }),
              speaker: ChatMessage.getSpeaker({ actor }),
              flags: { "dnd5e-character-builder": { restGrantId: grant.grantId } },
              system: { handler: "rest", button: { icon: CONFIG.DND5E.restTypes[type].icon ?? "fa-solid fa-bed", label: RestAccessService.label(type) },
                data: { type, advanceTime: false, advanceBastionTurn: false }, targets: [{ actor: actor.uuid }] }
            });
            if (!(config.request instanceof Message)) throw new Error(t("CB.RestExecutionHandoff.CouldNotCreateTheNativeRest"));
            await RestSessionService.update(actor, { nativeRequestId: config.request.id }, sessionId);
          }
          await RestSessionService.update(actor, { nativeExecutionPending: true, nativeExecutionStage: "executing", nativeExecutionStartedAt: Date.now(), nativeExecutionStartedBy: game.user.id }, sessionId);
        }
        if (!managed && session?.id) await RestSessionService.update(actor, { nativeExecutionPending: true, nativeExecutionStage: "executing", nativeExecutionStartedAt: Date.now(), nativeExecutionStartedBy: game.user.id }, sessionId);
        if (sessionId) RestSessionService.assertCurrent(actor, sessionId);
        if (managed && RestAccessService.entry(actor, type)?.grantId !== grant.grantId) throw new Error(t("CB.RestExecutionHandoff.TheRestAuthorizationExpiredBeforeNative"));
        const result = await actor.initiateRest(config);
        if (session?.id) {
          if (completed) await RestSessionService.markNativeRestCompleted(actor, result, sessionId);
          else await RestSessionService.update(actor, { nativeExecutionPending: managed && preparedByKeeper, nativeExecutionStage: managed && preparedByKeeper ? "preparing" : null }, sessionId);
        }
        return { completed, cancelled: !completed, failed: false, provider, result: completed ? result : null, sessionId };
      } finally { Hooks.off("dnd5e.restCompleted", hook); if (before != null) Hooks.off(`dnd5e.${type}Rest`, before); }
    }

    return this.#executeRestRecovery(actor, type, config, { sessionId });
  }

  static async #executeRestRecovery(actor, type, config, { sessionId }) {
    const key = `${actor.id}:${type}`;
    if (this.#pending.has(key)) {
      throw new Error((type === "short" ? t("CB.RestExecutionHandoff.AShortRestHandoffIsAlready", { actorName: actor.name }) : t("CB.RestExecutionHandoff.ALongRestHandoffIsAlready", { actorName: actor.name })));
    }

    let resolveWait;
    const wait = new Promise(resolve => { resolveWait = resolve; });
    const pending = {
      key,
      actorId: actor.id,
      type,
      sessionId,
      provider: REST_RECOVERY_MODULE_ID,
      app: null,
      appSeen: false,
      settled: false,
      renderHook: null,
      closeHook: null,
      completedHook: null,
      discoveryTimer: null,
      completionTimer: null,
      resolve: resolveWait
    };

    const settle = payload => this.#settle(pending, payload);

    pending.completedHook = Hooks.on("dnd5e.restCompleted", (completedActor, result) => {
      if (pending.settled || completedActor?.id !== actor.id) return;
      const resultType = result?.type;
      if (resultType && resultType !== type) return;
      settle({
        completed: true,
        cancelled: false,
        failed: false,
        provider: REST_RECOVERY_MODULE_ID,
        result: result ?? { type },
        sessionId
      });
    });

    pending.renderHook = Hooks.on("renderApplicationV2", app => {
      if (pending.settled || !this.#isRestRecoveryApp(app, actor)) return;
      pending.app = app;
      pending.appSeen = true;
      if (pending.discoveryTimer) {
        clearTimeout(pending.discoveryTimer);
        pending.discoveryTimer = null;
      }
    });

    pending.closeHook = Hooks.on("closeApplicationV2", app => {
      if (pending.settled || !this.#isRestRecoveryApp(app, actor)) return;
      pending.app ??= app;
      pending.appSeen = true;
      if (pending.discoveryTimer) {
        clearTimeout(pending.discoveryTimer);
        pending.discoveryTimer = null;
      }

      // Rest Recovery resolves its internal Promise and closes the window
      // before actor._rest() completes. A resolved window is therefore a
      // successful handoff which must keep waiting for dnd5e.restCompleted.
      if (app?.resolved === true) {
        if (!pending.completionTimer) {
          pending.completionTimer = setTimeout(() => settle({
            completed: false,
            cancelled: false,
            failed: true,
            provider: REST_RECOVERY_MODULE_ID,
            result: null,
            sessionId,
            reason: t("CB.RestExecutionHandoff.RestRecoveryClosedAsCompletedBut")
          }), COMPLETION_FAILSAFE_MS);
        }
        return;
      }

      settle({
        completed: false,
        cancelled: true,
        failed: false,
        provider: REST_RECOVERY_MODULE_ID,
        result: null,
        sessionId,
        reason: t("CB.RestExecutionHandoff.RestRecoveryWasClosedBeforeCompleting")
      });
    });

    pending.discoveryTimer = setTimeout(() => {
      if (pending.settled || pending.appSeen) return;
      settle({
        completed: false,
        cancelled: true,
        failed: false,
        provider: REST_RECOVERY_MODULE_ID,
        result: null,
        sessionId,
        reason: t("CB.RestExecutionHandoff.RestRecoveryDidNotOpenA")
      });
    }, DISCOVERY_FAILSAFE_MS);

    this.#pending.set(key, pending);

    try {
      const immediate = await actor.initiateRest(config);
      if (immediate) {
        settle({
          completed: true,
          cancelled: false,
          failed: false,
          provider: pending.appSeen ? REST_RECOVERY_MODULE_ID : "dnd5e",
          result: immediate,
          sessionId
        });
      }
    } catch (error) {
      settle({
        completed: false,
        cancelled: false,
        failed: true,
        provider: REST_RECOVERY_MODULE_ID,
        result: null,
        sessionId,
        reason: error?.message || String(error)
      });
    }

    return wait;
  }

  static #isRestRecoveryApp(app, actor) {
    if (!app || app?.actor?.id !== actor.id) return false;
    const classes = app?.options?.classes ?? [];
    return classes.includes?.(REST_RECOVERY_APP_CLASS)
      || app?.classList?.contains?.(REST_RECOVERY_APP_CLASS)
      || app?.element?.classList?.contains?.(REST_RECOVERY_APP_CLASS);
  }

  static #settle(pending, payload) {
    if (!pending || pending.settled) return;
    pending.settled = true;
    this.#cleanup(pending);
    this.#pending.delete(pending.key);
    pending.resolve(payload);
  }

  static #cleanup(pending) {
    if (pending.renderHook !== null) Hooks.off("renderApplicationV2", pending.renderHook);
    if (pending.closeHook !== null) Hooks.off("closeApplicationV2", pending.closeHook);
    if (pending.completedHook !== null) Hooks.off("dnd5e.restCompleted", pending.completedHook);
    if (pending.discoveryTimer) clearTimeout(pending.discoveryTimer);
    if (pending.completionTimer) clearTimeout(pending.completionTimer);
    pending.renderHook = null;
    pending.closeHook = null;
    pending.completedHook = null;
    pending.discoveryTimer = null;
    pending.completionTimer = null;
  }

  static #cloneConfig(config = {}) {
    const copy = {};
    for (const [key, value] of Object.entries(config ?? {})) {
      if (key === "request" || typeof value === "function") {
        copy[key] = value;
        continue;
      }
      try { copy[key] = foundry.utils.deepClone(value); }
      catch (_error) { copy[key] = value; }
    }
    return copy;
  }
}
