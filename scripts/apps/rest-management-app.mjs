import { RestSuppliesExplorerApp } from "./rest-supplies-explorer-app.mjs";
import { SurvivalManagementService } from "../services/survival-management-service.mjs";
import { RestSuppliesService } from "../services/rest-supplies-service.mjs";
import { CalendarIntegrationService } from "../services/calendar-integration-service.mjs";
import { DASKnownFormsSyncService } from "../services/das-known-forms-sync-service.mjs";
import { chooseRuneWeapon } from "../services/warcraft-runeforging-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { SourceRegistry } from "../services/source-registry.mjs";
import { RestSessionService } from "../services/rest-session-service.mjs";
import { RuntimeFeatureService } from "../services/runtime-feature-service.mjs";
import { RuntimeTransactionService } from "../services/runtime-transaction-service.mjs";
import { ProtectedTransactionDialogService } from "../services/protected-transaction-dialog-service.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { ShortRestHomebrewService } from "../services/short-rest-homebrew-service.mjs";
import { RestAccessService } from "../services/rest-access-service.mjs";
import { RestEffectLifecycleService } from "../services/rest-effect-lifecycle-service.mjs";
import { RestExecutionHandoffService } from "../services/rest-execution-handoff-service.mjs";
import { RestDecisionAssistanceService } from "../services/rest-decision-assistance-service.mjs";
import { WarBondManagerApp } from "./war-bond-manager-app.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const SUPPLIES_ACTION = "food-drinks";

function cloneRestConfig(config = {}) {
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

function notifyRestCompletion(restLabel, homebrewResult = null) {
  if (homebrewResult?.status === "applied") {
    ui.notifications.info(`${restLabel} completed. Homebrew recovery restored ${homebrewResult.recoveries?.length ?? 0} resource reserve${homebrewResult.recoveries?.length === 1 ? "" : "s"}.`);
    return;
  }
  if (homebrewResult?.status === "cooldown") {
    ui.notifications.info(`${restLabel} completed successfully. Homebrew Short Rest Recovery is still on cooldown and will be available again in ${ShortRestHomebrewService.formatDuration(homebrewResult.remainingMs)}.`);
    return;
  }
  if (homebrewResult?.status === "no-resources") {
    ui.notifications.info(`${restLabel} completed successfully. No additional Long-Rest-only resource was eligible for homebrew recovery.`);
    return;
  }
  if (homebrewResult?.status === "unavailable") {
    ui.notifications.warn(`${restLabel} completed successfully, but the optional homebrew recovery could not be applied. ${homebrewResult.error || "A connected active GM is required."}`);
    return;
  }
  ui.notifications.info(`${restLabel} completed and Character Keeper changes were applied.`);
}

/**
 * Character Keeper interface for optional Short/Long Rest reconfiguration.
 * Feature choices are staged first. The D&D5e rest remains authoritative and
 * runs exactly once; Keeper mutations are applied atomically only afterward.
 */
export class RestManagementApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instances = new Map();

  constructor(actor, {
    restType = "long",
    restConfig = {},
    externalMode = false,
    registry = null,
    session = null,
    options = {}
  } = {}) {
    super(options);
    this.actor = actor;
    this.restType = restType === "short" ? "short" : "long";
    this.restConfig = cloneRestConfig(restConfig);
    this.externalMode = Boolean(externalMode);
    this.registry = registry ?? new SourceRegistry();
    this.session = session;
    this.actions = [];
    this.busy = false;
    this.busyLabel = "";
    this.operationToken = null;
    this.formBaseline = null;
    this.unconfirmedActionId = null;
    this.missingSuppliesConfirmation = null;
    this.supplyExplorerOpen = false;
  }

  static DEFAULT_OPTIONS = {
    id: "dnd5e-character-keeper",
    classes: ["dnd5e-character-builder", "character-builder", "rest-management-app", "standard-form"],
    tag: "form",
    position: { width: 1180, height: 820 },
    window: { title: "Character Keeper", resizable: true }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/rest-management.hbs` }
  };

  get id() {
    return this.externalMode
      ? `dnd5e-character-keeper-scribe-${this.actor.id}`
      : `dnd5e-character-keeper-${this.restType}-${this.actor.id}`;
  }

  get restLabel() {
    return this.restType === "short" ? "Short Rest" : "Long Rest";
  }

  async _onClose(options = {}) {
    super._onClose(options);
    const key = this.externalMode ? `${this.actor.id}:scribe` : `${this.actor.id}:${this.restType}`;
    RestManagementApp.#instances.delete(key);
    if (this.externalMode) return;
    const session = RestSessionService.get(this.actor);
    const pristine = session?.id && session.id === this.session?.id && !session.nativeRestCompleted && !session.nativeExecutionPending && !session.supplySelection?.ids?.length && !session.supplySelection?.confirmed
      && !Object.keys(session.operations ?? {}).length
      && !Object.keys(session.rollLocks ?? {}).length;
    if (pristine) {
      try { await RestSessionService.clear(this.actor, session.id); }
      catch (error) { console.warn(`${MODULE_ID} | Could not clear pristine Character Keeper session.`, error); }
    }
  }

  static async launch(actor, restType, restConfig = {}) {
    if (!actor || actor.type !== "character") return;
    if (!actor.isOwner) {
      ui.notifications.warn("You do not have permission to manage this character's rest.");
      return;
    }
    const type = restType === "short" ? "short" : "long";
    const key = `${actor.id}:${type}`;
    const existing = this.#instances.get(key);
    if (existing && !existing._stateIsClosing) {
      if (RestSessionService.get(actor)?.id === existing.session?.id) {
        existing.bringToFront?.();
        return existing;
      }
      await existing.close();
    }

    const grant = RestAccessService.enabled() ? RestAccessService.entry(actor, type) : null;
    if (grant?.scope === "global" && !RestSessionService.get(actor)?.nativeRestCompleted && !RestSessionService.get(actor)?.nativeExecutionPending) CalendarIntegrationService.requireActive(grant.calendarId);
    const registry = new SourceRegistry();
    await registry.load();
    let session = await RestSessionService.getOrCreate(actor, type);
    const actions = await RuntimeFeatureService.actions(actor, type, registry, session);
    RestSessionService.assertCurrent(actor, session.id);
    if (!actions.length && !SurvivalManagementService.applies(session) && !session.nativeExecutionPending && !Object.keys(session.operations ?? {}).length) {
      if (session.nativeRestCompleted) {
        session = await this.#applyPostNativeRestEffectLifecycle(actor, type, session);
        session = await this.#applyAutomaticRestLifecycle(actor, type, session);
        const homebrewResult = type === "short"
          ? await ShortRestHomebrewService.apply(actor, { session })
          : null;
        if (type === "long") await DASKnownFormsSyncService.safelySync(actor);
        await RestAccessService.consume(actor, type, { restSessionId: session.id, grantId: session.grantId });
        await RestSessionService.clear(actor, session.id);
        notifyRestCompletion(type === "short" ? "Short Rest" : "Long Rest", homebrewResult);
        return homebrewResult;
      }
      const hadPendingState = Object.keys(session.operations ?? {}).length || Object.keys(session.rollLocks ?? {}).length;
      if (hadPendingState) {
        await RestSessionService.clear(actor, session.id);
        session = await RestSessionService.getOrCreate(actor, type);
        ui.notifications.warn("A stale Character Keeper choice was discarded because its source feature is no longer present or eligible.");
      }
      if (RestExecutionHandoffService.restRecoveryActive()) {
        session = await RestSessionService.update(actor, {
          status: "waiting-external-rest",
          externalRestHandoff: {
            provider: "rest-recovery",
            sessionId: session.id,
            restType: type,
            startedAt: Date.now()
          }
        });
      }
      const execution = await RestExecutionHandoffService.execute(actor, type, cloneRestConfig(restConfig), {
        sessionId: session.id
      });
      if (execution.failed) {
        await RestSessionService.clear(actor, session.id);
        throw new Error(execution.reason || `${execution.provider} could not complete the ${type === "short" ? "Short" : "Long"} Rest.`);
      }
      if (!execution.completed) {
        await RestSessionService.clear(actor, session.id);
        return false;
      }
      session = await RestSessionService.markNativeRestCompleted(actor, execution.result, session.id);
      session = await this.#applyPostNativeRestEffectLifecycle(actor, type, session);
      session = await this.#applyAutomaticRestLifecycle(actor, type, session);
      const homebrewResult = type === "short"
        ? await ShortRestHomebrewService.apply(actor, { session })
        : null;
      if (type === "long") await DASKnownFormsSyncService.safelySync(actor);
      await RestAccessService.consume(actor, type, { restSessionId: session.id, grantId: session.grantId });
      await RestSessionService.clear(actor, session.id);
      notifyRestCompletion(type === "short" ? "Short Rest" : "Long Rest", homebrewResult);
      return execution.result;
    }

    const app = new this(actor, { restType: type, restConfig, registry, session });
    app.actions = actions;
    this.#instances.set(key, app);
    await app.render({ force: true });
    return app;
  }

  static async #applyPostNativeRestEffectLifecycle(actor, restType, session) {
    if (!session?.nativeRestCompleted || session.restEffectLifecycleApplied) return session;
    const type = restType === "short" ? "short" : "long";
    const result = await RestEffectLifecycleService.apply(actor, {
      restType: type,
      reason: `character-keeper-${type}-rest`
    });
    return RestSessionService.update(actor, {
      restEffectLifecycleApplied: true,
      restEffectLifecycleAppliedAt: Date.now(),
      // Keep legacy Long Rest markers for in-flight session compatibility.
      ...(type === "long" ? {
        longRestLifecycleApplied: true,
        longRestLifecycleAppliedAt: Date.now()
      } : {}),
      restEffectLifecycleResult: {
        restType: type,
        concentrationsEnded: Number(result?.concentrationsEnded ?? 0),
        effectsRemoved: (result?.effectsRemoved ?? []).map(row => ({ id: row.id, name: row.name }))
      }
    });
  }

  static async #applyAutomaticRestLifecycle(actor, restType, session) {
    if (!session?.nativeRestCompleted || session.keeperChangesApplied) return session;
    if (!RuntimeFeatureService.restLifecycleRequired(actor, restType)) return session;

    await RuntimeTransactionService.run(actor, {
      session,
      label: `${restType === "short" ? "Short Rest" : "Long Rest"} Character Keeper — Automatic Lifecycle`
    }, transactionId => RuntimeFeatureService.applyRestLifecycle(
      actor, restType, [], transactionId
    ));

    return RestSessionService.update(actor, {
      keeperChangesApplied: true,
      keeperChangesAppliedAt: Date.now(),
      status: "homebrew"
    });
  }

  static async launchScribe(actor) {
    if (!actor || actor.type !== "character" || !actor.isOwner) return;
    const key = `${actor.id}:scribe`;
    const existing = this.#instances.get(key);
    if (existing && !existing._stateIsClosing) {
      existing.bringToFront?.();
      return existing;
    }
    const registry = new SourceRegistry();
    await registry.load();
    const context = await RuntimeFeatureService.externalScribeContext(actor, registry);
    if (!context.enabled || !context.sources.length) {
      ui.notifications.warn(context.emptyMessage || "No eligible written Wizard spell is currently available to scribe.");
      return;
    }
    const app = new this(actor, { restType: "long", externalMode: true, registry });
    app.actions = [{
      id: "scribe-spell", label: "Scribe Spell to Spellbook", kind: "scribe-spell",
      description: "Copy an eligible written Wizard spell into the spellbook.",
      img: context.icon ?? "systems/dnd5e/icons/svg/ink-pot.svg", complete: false, order: 1
    }];
    this.#instances.set(key, app);
    await app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    if (!this.actor?.isOwner) throw new Error("You no longer have permission to manage this character.");
    await this.registry.load();
    if (!this.externalMode) {
      this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
      this.actions = await RuntimeFeatureService.actions(this.actor, this.restType, this.registry, this.session);
    }

    const survival = this.externalMode ? null : SurvivalManagementService.context(this.actor, this.session);
    const supplies = survival ? RestSuppliesService.inventory(this.actor, this.session) : [];
    if (survival) {
      const supplied = RestSuppliesService.preview(this.actor,this.session);
      survival.nutritionSelected = supplied.nutrition;
      survival.hydrationSelected = supplied.hydration;
      survival.allSatisfied = (!survival.settings.nutrition.enabled || survival.nutritionSelected) && (!survival.settings.hydration.enabled || survival.hydrationSelected);
      this.actions.push({ id: SUPPLIES_ACTION, kind: SUPPLIES_ACTION, label: "Food & Drinks", icon: "fa-solid fa-utensils", description: "Review nutrition, hydration and rest supplies." });
    }
    const selectedId = this.externalMode
      ? "scribe-spell"
      : (this.session?.activeActionId && this.actions.some(row => row.id === this.session.activeActionId)
        ? this.session.activeActionId
        : this.actions[0]?.id ?? null);
    const selectedBase = this.actions.find(row => row.id === selectedId) ?? null;
    const selected = selectedBase && selectedBase.id !== SUPPLIES_ACTION
      ? this.#decorateAction(await RuntimeFeatureService.actionContext(this.actor, selectedBase, this.registry, this.session))
      : null;

    const actionRows = this.actions.map(action => ({
      ...action,
      isSupplies: action.id === SUPPLIES_ACTION,
      selected: action.id === selectedId,
      complete: action.id === SUPPLIES_ACTION ? Boolean(this.session?.supplySelection?.confirmed) : Boolean(this.session?.completedActionIds?.includes(action.id))
    }));
    const interrupted = Boolean(this.session?.nativeExecutionPending && !this.session?.nativeRestCompleted);
    const recoveryAvailable = Boolean(interrupted || this.session?.nativeRestCompleted);
    const title = this.externalMode
      ? "Character Keeper — Scribe Spell"
      : `Character Keeper — ${this.restType === "short" ? "Short" : "Long"} Rest`;
    this.window.title = title;

    return {
      actor: {
        id: this.actor.id,
        name: this.actor.name,
        img: this.actor.img,
        level: this.#actorLevel(this.actor)
      },
      restType: this.restType,
      restLabel: this.restType === "short" ? "Short Rest" : "Long Rest",
      externalMode: this.externalMode,
      actions: actionRows,
      selected,
      hasActions: actionRows.length > 0,
      survival,
      supplies: supplies.filter(row=>row.selected),
      selectedServingCount: this.session?.supplySelection?.ids?.length ?? 0,
      missingSuppliesConfirmation: this.missingSuppliesConfirmation,
      foodActionSelected: selectedId === SUPPLIES_ACTION,
      suppliesConfirmed: Boolean(this.session?.supplySelection?.confirmed),
      interrupted,
      preparationInterrupted: interrupted && this.session?.nativeExecutionStage === "preparing",
      recoveryAvailable,
      canRecover: recoveryAvailable && game.user.isGM && (!game.users?.activeGM || game.users.activeGM.id === game.user.id),
      supplySelectionLocked: Boolean(this.session?.nativeRestCompleted || this.session?.nativeExecutionPending),
      busy: this.busy,
      busyLabel: this.busyLabel,
      nativeRestCompleted: Boolean(this.session?.nativeRestCompleted),
      hasRestChanges: Boolean(Object.keys(this.session?.operations ?? {}).length || this.session?.supplySelection?.ids?.length || this.session?.supplySelection?.confirmed),
      continueLabel: this.session?.nativeRestCompleted
        ? "Apply Pending Changes"
        : `Continue ${this.restType === "short" ? "Short" : "Long"} Rest`,
      continueHint: this.session?.nativeRestCompleted
        ? "Retry Character Keeper changes; the native rest will not run again"
        : "Run the native D&D5e rest exactly once",
      sourceOrder: SourceRegistry.orderedSources().map(source => source.label).join(" → ")
    };
  }

  _onRender() {
    const root = this.element;
    for (const button of root.querySelectorAll("[data-action]")) {
      button.addEventListener("click", event => this.#onAction(event));
    }
    for (const input of root.querySelectorAll("[data-filter-target]")) {
      input.addEventListener("input", event => this.#filterCards(event));
    }
    root.querySelectorAll('[name="keeper.mastery.oldKey"], [name="keeper.mastery.newKey"]').forEach(select => {
      select.addEventListener("change", () => this.#refreshMasteryOptions());
    });
    this.#refreshMasteryOptions();
    root.querySelectorAll('[name="keeper.spellMastery.oldItemId"]').forEach(input => {
      input.addEventListener("change", () => this.#refreshSpellMasteryOptions(input));
    });
    const masteryOld = root.querySelector('[name="keeper.spellMastery.oldItemId"]:checked');
    if (masteryOld) this.#refreshSpellMasteryOptions(masteryOld);
    root.querySelectorAll('[name="keeper.tome.cantrips"], [name="keeper.tome.rituals"]').forEach(input => {
      input.addEventListener("change", () => this.#refreshTomeCounts());
    });
    this.#refreshTomeCounts();
    root.querySelectorAll('[name="keeper.scribe.sourceItemId"]').forEach(input => {
      input.addEventListener("change", () => this.#refreshScribeCheckout());
    });
    root.querySelectorAll("[data-recovery-level]").forEach(input => {
      input.addEventListener("change", () => this.#refreshSpellRecoveryOptions());
    });
    this.#refreshSpellRecoveryOptions();
    root.querySelectorAll('[name="keeper.prepareSpells"]').forEach(input => {
      input.addEventListener("change", () => this.#refreshPreparedSpellOptions());
    });
    this.#refreshPreparedSpellOptions();
    root.querySelectorAll("input, select").forEach(input => {
      input.addEventListener("change", () => {
        this.#refreshApplyButton();
        if (input.matches('[name^="keeper."]')) this.#handleFormMutation();
      });
      if (input.matches('[name^="keeper."]')) {
        input.addEventListener("input", () => this.#handleFormMutation());
      }
    });
    this.#refreshScribeCheckout();
    this.#refreshApplyButton();
    this.formBaseline = this.#serializeCurrentActionForm();
    this.unconfirmedActionId = null;
    this.#refreshRestFlowState();
    if (this.session?.nativeExecutionPending && !this.session?.nativeRestCompleted) {
      for (const control of root.querySelectorAll("button[data-action], input, select")) {
        if (!["cancel-rest-management","select-rest-action","open-document","acknowledge-native-rest","resolve-interrupted-rest"].includes(control.dataset.action)) control.disabled = true;
      }
    }
  }

  async #onAction(event) {
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    const action = target.dataset.action;
    if ((this.busy || this.supplyExplorerOpen) && !["open-document"].includes(action)) return;
    try {
      if (!this.externalMode && RestSessionService.get(this.actor)?.id !== this.session?.id) {
        ui.notifications.warn("This rest was replaced by a new GM grant. Reopen Character Keeper.");
        await this.close(); return;
      }
      const saved = this.externalMode ? null : RestSessionService.assertCurrent(this.actor, this.session?.id);
      const locked = saved?.nativeExecutionPending && !saved?.nativeRestCompleted;
      if (locked && !["cancel-rest-management", "select-rest-action", "open-document", "acknowledge-native-rest", "resolve-interrupted-rest"].includes(action)) return;
      switch (action) {
        case "confirm-rest-supplies": {
          this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
          if (this.session?.nativeRestCompleted || this.session?.nativeExecutionPending || !SurvivalManagementService.applies(this.session)) break;
          RestSuppliesService.validate(this.actor, this.session);
          this.session = await RestSessionService.update(this.actor, { supplySelection: { confirmed: true } }, this.session.id);
          await this.render({ force: true });
          break;
        }
        case "acknowledge-native-rest":
          await this.#resolveInterrupted(true);
          break;
        case "resolve-interrupted-rest":
          await this.#resolveInterrupted(false);
          break;
        case "select-rest-action":
          await this.#selectAction(target.dataset.actionId);
          break;
        case "apply-current-action":
          await this.#confirmCurrentAction();
          break;
        case "roll-current-action":
          await this.#rollCurrentAction();
          break;
        case "invoke-native-feature":
          await this.#invokeNativeFeature();
          break;
        case "open-rest-supplies": {
          if (this.#hasUnconfirmedChanges() || this.supplyExplorerOpen) break;
          this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
          if (!this.session || this.session.nativeRestCompleted || this.session.nativeExecutionPending || !SurvivalManagementService.applies(this.session)) break;
          const sessionId=this.session.id;
          this.supplyExplorerOpen=true;
          try {
            const ids=await RestSuppliesExplorerApp.select(this,this.actor,this.session);
            if(ids===null) break;
            const current=RestSessionService.get(this.actor);
            if(current?.id!==sessionId || current.nativeExecutionPending || current.nativeRestCompleted) throw new Error("Rest session changed while selecting supplies.");
            RestSuppliesService.validate(this.actor,{...current,supplySelection:{ids}});
            this.missingSuppliesConfirmation=null;
            this.session=await RestSessionService.update(this.actor,{supplySelection:{ids,confirmed:true}},sessionId);
            await this.render({force:true});
          } finally {this.supplyExplorerOpen=false;}
          break;
        }
        case "review-rest-supplies":
          this.missingSuppliesConfirmation=null;
          await this.render({force:true});
          break;
        case "continue-without-supplies":
          await this.#continueRest(this.missingSuppliesConfirmation?.fingerprint);
          break;
        case "continue-rest":
          await this.#continueRest();
          break;
        case "discard-rest-changes":
          await this.#discardRestChanges();
          break;
        case "cancel-rest-management":
          await this.#cancelManagement();
          break;
        case "recover-rest-management":
          await this.#recoverManagement();
          break;
        case "open-document":
          await this.#openDocument(target.dataset.uuid);
          break;
        case "filter-prepare-spells":
          this.#setPreparedSpellFilter(target.dataset.filterMode);
          break;
        case "clear-prepare-spells":
          this.#clearPreparedSpellSelection();
          break;
        case "open-rune-manager": {
          const payload = await chooseRuneWeapon(this.actor, this.session?.operations?.runeforging?.payload);
          if (payload) await this.#confirmCurrentAction(payload);
          break;
        }
        case "open-war-bond-manager":
          await WarBondManagerApp.launch(this.actor, { featureItemId: this.#selectedAction()?.featureItemId ?? null });
          break;
      }
    } catch (error) {
      console.error(`${MODULE_ID} | Character Keeper action failed.`, error);
      ui.notifications.error(error.message, { permanent: Boolean(error.message?.includes("safety-locked")) });
      this.#setBusy(false);
      if (!this.externalMode && RestSessionService.get(this.actor)?.id !== this.session?.id) await this.close();
      else await this.render({ force: true });
    }
  }

  async #selectAction(actionId) {
    if (!this.actions.some(action => action.id === actionId)) return;
    const current = this.#selectedAction();
    if (actionId === current?.id) return;
    if (!this.externalMode && this.#hasUnconfirmedChanges()) {
      ui.notifications.warn(`Confirm or discard the unconfirmed ${current?.label ?? "Character Keeper"} changes before opening another action.`);
      return;
    }
    if (!this.externalMode) this.session = await RestSessionService.selectAction(this.actor, actionId, this.session.id);
    await this.render({ force: true });
  }

  async #confirmCurrentAction(selection = null) {
    if (this.busy) return;
    const action = this.#selectedAction();
    if (!action || action.native) return;
    const payload = selection ?? this.#payloadFor(action);
    if (action.kind === "scribe-spell" && !(await this.#confirmScribeCheckout(payload))) return;
    const token = foundry.utils.randomID();
    if (this.operationToken) return;
    this.operationToken = token;
    this.#setBusy(true, this.externalMode ? "Applying spellbook change…" : "Saving rest choice…");
    try {
      if (this.externalMode) {
        const syntheticSession = {
          id: `scribe:${this.actor.id}:${Date.now()}`,
          restType: null,
          operations: {
            "scribe-spell": { actionId: "scribe-spell", payload, token, confirmedAt: Date.now() }
          }
        };
        const result = await RuntimeTransactionService.run(this.actor, { session: syntheticSession, label: "Scribe Spell to Spellbook" }, async transactionId => {
          return RuntimeFeatureService.applyExternalScribe(this.actor, this.registry, payload, transactionId);
        });
        if (result?.success === false) {
          ui.notifications.warn(result?.chargedGp
            ? `The Arcana check failed. The Spell Scroll was destroyed and ${result.chargedGp} GP was spent.`
            : "The Arcana check failed. The Spell Scroll was destroyed, the spell was not copied, and currency was preserved.");
        } else {
          ui.notifications.info(result?.automaticSuccess
            ? "Spell scribed automatically to the Wizard spellbook; the GM disabled the Arcana check."
            : "Spell scribed to the Wizard spellbook.");
        }
        await this.close();
        return;
      }
      await RuntimeFeatureService.validateOperation(this.actor, this.registry, action.id, payload, this.session);
      this.session = await RestSessionService.setOperation(this.actor, action.id, payload, this.session.id);
      ui.notifications.info(`${action.label} is ready to apply when the ${this.restLabel} completes.`);
    } finally {
      if (this.operationToken === token) this.operationToken = null;
      this.#setBusy(false);
    }
    await this.render({ force: true });
  }

  async #rollCurrentAction() {
    if (this.busy || this.externalMode) return;
    const action = this.#selectedAction();
    if (!action || !["roll-cosmic-omen", "roll-portent"].includes(action.kind)) return;
    const actionId = action.id;
    this.#setBusy(true, "Rolling publicly…");
    try {
      const result = await RuntimeFeatureService.performPublicRoll(this.actor, actionId, this.session);
      this.session = await RestSessionService.setRollLock(this.actor, actionId, result, this.session.id);
      this.session = await RestSessionService.setOperation(this.actor, actionId, result, this.session.id);
      ui.notifications.info(`${action.label} result recorded for this rest.`);
    } finally {
      this.#setBusy(false);
    }
    await this.render({ force: true });
  }

  async #invokeNativeFeature() {
    if (this.busy || this.externalMode) return;
    const action = this.#selectedAction();
    if (!action?.native) return;
    this.#setBusy(true, `Opening ${action.label}…`);
    try {
      const result = await RuntimeFeatureService.invokeNativeFeature(this.actor, action.id);
      if (result !== false && result !== null && !action.immediateNative) {
        this.session = await RestSessionService.setOperation(this.actor, action.id, { native: true }, this.session.id);
      }
    } finally {
      this.#setBusy(false);
    }
    await this.render({ force: true });
  }

  async #continueRest(acceptedFingerprint = null) {
    if (this.busy || this.externalMode || this.supplyExplorerOpen) return;
    if (this.#hasUnconfirmedChanges()) {
      const action = this.#selectedAction();
      ui.notifications.warn(`Confirm or discard the unconfirmed ${action?.label ?? "Character Keeper"} changes before continuing the ${this.restLabel}.`);
      return;
    }
    if (this.actor.getFlag(MODULE_ID, "runtimeManagementSafetyLock")) {
      throw new Error("This Actor is safety-locked after a failed Character Keeper rollback. A GM must inspect it before another management transaction.");
    }
    const token = foundry.utils.randomID();
    if (this.operationToken) return;
    this.operationToken = token;
    this.#setBusy(true, this.session?.nativeRestCompleted ? "Applying Character Keeper changes…" : `Starting ${this.restLabel}…`);
    let homebrewResult = null;
    try {
      this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
      const grant = RestAccessService.enabled() ? RestAccessService.entry(this.actor, this.restType) : null;
      if (grant?.scope === "global" && !this.session?.nativeRestCompleted) CalendarIntegrationService.requireActive(grant.calendarId);
      if (this.session?.nativeExecutionPending && !this.session.nativeRestCompleted) throw new Error("Native rest is safety-locked after an interrupted execution. A GM must review the session before another rest.");
      const stagedOperations = Object.values(this.session?.operations ?? {});
      if (!this.session?.nativeRestCompleted && stagedOperations.length) {
        const preflightActions = await RuntimeFeatureService.actions(this.actor, this.restType, this.registry, this.session);
        const preflightMap = new Map(preflightActions.map(action => [action.id, action]));
        for (const operation of stagedOperations) {
          const action = preflightMap.get(operation.actionId);
          if (!action) throw new Error(`The staged ${operation.actionId} action is no longer eligible on this Actor.`);
          if (action.native) continue;
          await RuntimeFeatureService.validateOperation(
            this.actor,
            this.registry,
            operation.actionId,
            operation.payload,
            this.session
          );
        }
      }
      if (!this.session?.nativeRestCompleted) {
        if (SurvivalManagementService.applies(this.session)) {
          this.session = await RestSuppliesService.prepare(this.actor, this.session);
          const plan=this.session.survivalPlan;
          const fingerprint=RestSuppliesService.confirmationFingerprint(this.session);
          if (RestSuppliesService.needsConfirmation(this.session,acceptedFingerprint)) {
            // Explicit two-step confirmation inside Keeper. Do not rely on a
            // DialogV2 boolean or disable a native submit button before submit.
            this.missingSuppliesConfirmation={fingerprint,gain:plan.projectedGain};
            this.session=await RestSessionService.selectAction(this.actor,SUPPLIES_ACTION,this.session.id);
            this.#setBusy(false);
            await this.render({force:true});
            return;
          }
          this.missingSuppliesConfirmation=null;
        }
        if (RestAccessService.enabled()) this.session = await RestSessionService.update(this.actor, { nativeExecutionPending: true, nativeExecutionStage: "preparing" }, this.session.id);
        this.session = await RestDecisionAssistanceService.prepareBeforeRest(this.actor, this.session);
        if (RestExecutionHandoffService.restRecoveryActive()) {
          this.session = await RestSessionService.update(this.actor, {
            status: "waiting-external-rest",
            externalRestHandoff: {
              provider: "rest-recovery",
              sessionId: this.session?.id ?? null,
              restType: this.restType,
              startedAt: Date.now()
            }
          });
        }
        const execution = await RestExecutionHandoffService.execute(
          this.actor,
          this.restType,
          cloneRestConfig(this.restConfig),
          { sessionId: this.session?.id ?? null, preparedByKeeper: true }
        );
        if (execution.failed) {
          this.session = await RestDecisionAssistanceService.rollbackPreparation(this.actor, this.session) ?? this.session;
          this.session = await RestSessionService.update(this.actor, {
            status: "pending", nativeExecutionPending: false, nativeExecutionStage: null,
            externalRestHandoff: null
          });
          throw new Error(execution.reason || `${execution.provider} could not complete the ${this.restLabel}.`);
        }
        if (!execution.completed) {
          ui.notifications.warn(execution.reason || "Native rest did not complete. Review the native rest dialog or other module restrictions.");
          this.session = await RestDecisionAssistanceService.rollbackPreparation(this.actor, this.session) ?? this.session;
          this.session = await RestSessionService.update(this.actor, {
            status: "pending", nativeExecutionPending: false, nativeExecutionStage: null,
            externalRestHandoff: null
          });
          this.#setBusy(false);
          this.operationToken = null;
          await this.render({ force: true });
          return;
        }
        this.session = await RestSessionService.markNativeRestCompleted(this.actor, execution.result, this.session.id);
      }

      this.session = await RestManagementApp.#applyPostNativeRestEffectLifecycle(this.actor, this.restType, this.session);

      const operations = Object.values(this.session.operations ?? {});
      const lifecycleRequired = RuntimeFeatureService.restLifecycleRequired(this.actor, this.restType);
      if (!this.session.keeperChangesApplied && (operations.length || lifecycleRequired)) {
        const actions = await RuntimeFeatureService.actions(this.actor, this.restType, this.registry, this.session);
        const actionMap = new Map(actions.map(action => [action.id, action]));
        await RuntimeTransactionService.run(this.actor, {
          session: this.session,
          label: `${this.restLabel} Character Keeper`
        }, async transactionId => {
          const results = [];
          results.push(...await RuntimeFeatureService.applyRestLifecycle(
            this.actor,
            this.restType,
            operations,
            transactionId
          ));
          for (const operation of operations) {
            const action = actionMap.get(operation.actionId);
            if (!action) throw new Error(`The staged ${operation.actionId} action is no longer eligible on this Actor.`);
            if (action.native) continue;
            results.push(await RuntimeFeatureService.applyOperation(
              this.actor,
              this.registry,
              operation.actionId,
              operation.payload,
              transactionId,
              this.session
            ));
          }
          return results;
        });
      }
      if (!this.session.keeperChangesApplied) {
        this.session = await RestSessionService.update(this.actor, {
          keeperChangesApplied: true,
          keeperChangesAppliedAt: Date.now(),
          status: "homebrew"
        });
      }

      if (this.session.survivalPlan) {
        this.session = await RestSuppliesService.apply(this.actor, this.session);
        this.session = await SurvivalManagementService.apply(this.actor, this.session);
      }
      if (this.restType === "short") {
        homebrewResult = await ShortRestHomebrewService.apply(this.actor, { session: this.session });
      }

      if (this.restType === "long") await DASKnownFormsSyncService.safelySync(this.actor);
      await RestAccessService.consume(this.actor, this.restType, { restSessionId: this.session?.id ?? null, grantId: this.session?.grantId });
      await RestSessionService.clear(this.actor, this.session?.id);
      notifyRestCompletion(this.restLabel, homebrewResult);
      await this.close();
    } catch (error) {
      const current = RestSessionService.get(this.actor);
      if (current?.id === this.session?.id) {
        this.session = current;
        if (!current.nativeRestCompleted && (!current.nativeExecutionPending || current.nativeExecutionStage === "preparing")) {
          if (current.restDecisionPreparation?.prepared) this.session = await RestDecisionAssistanceService.rollbackPreparation(this.actor, current) ?? current;
          this.session = await RestSessionService.update(this.actor, { status: "pending", nativeExecutionPending: false, nativeExecutionStage: null, externalRestHandoff: null }, current.id);
        }
      }
      throw error;
    } finally {
      if (this.operationToken === token) this.operationToken = null;
      this.#setBusy(false);
    }
  }

  async #discardRestChanges() {
    if (this.busy || this.externalMode || this.session?.nativeRestCompleted) return;
    this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
    const hasConfirmed = Boolean(Object.keys(this.session?.operations ?? {}).length || this.session?.supplySelection?.ids?.length || this.session?.supplySelection?.confirmed);
    const hasUnconfirmed = this.#hasUnconfirmedChanges();
    if (!hasConfirmed && !hasUnconfirmed) return;

    const lockedRolls = Object.keys(this.session?.rollLocks ?? {}).length;
    const rollNotice = lockedRolls
      ? "<p>Public roll results already posted to chat will not be applied, but their roll locks remain for this pending rest to prevent rerolls.</p>"
      : "";
    const title = "Discard Rest Changes";
    const content = `<p>Discard every confirmed and unconfirmed Character Keeper choice for this ${this.restLabel}?</p>${rollNotice}<p>The native rest has not started and the Actor will not be changed.</p>`;
    const confirmed = await ProtectedTransactionDialogService.confirm({
      key: `discard-rest-changes:${this.actor.id}:${this.restType}`,
      matchClass: "cb-discard-rest-changes-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-discard-rest-changes-dialog"],
        window: { title, modal: true },
        content,
        yes: { label: "Discard Rest Changes", icon: "fa-solid fa-rotate-left" },
        no: { label: "Keep Changes", icon: "fa-solid fa-xmark" }
      },
      fallback: () => Dialog.confirm({ title, content, defaultYes: false })
    });
    if (!confirmed) return;

    this.#setBusy(true, "Discarding rest changes…");
    try {
      this.session = await RestSessionService.discardChanges(this.actor, { preserveRollLocks: true, expectedId: this.session.id });
      if (Object.keys(this.session?.operations ?? {}).length || (this.session?.completedActionIds ?? []).length) {
        throw new Error("Character Keeper could not fully discard the pending rest changes.");
      }
      this.formBaseline = null;
      this.unconfirmedActionId = null;
      ui.notifications.info("All pending Character Keeper choices were discarded.");
    } finally {
      this.#setBusy(false);
    }
    await this.render({ force: true });
  }

  async #cancelManagement() {
    if (this.busy) return;
    if (this.externalMode) return this.close();
    this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
    if (this.session?.nativeRestCompleted || this.session?.nativeExecutionPending) {
      // Closing is always safe; cancelling or discarding the durable session is not.
      await this.close();
      return;
    }
    if (Object.keys(this.session?.rollLocks ?? {}).length) {
      ui.notifications.info("Public rest rolls are locked for this pending rest. Closing Character Keeper preserves them against rerolls.");
      await this.close();
      return;
    }
    await RestSessionService.cancel(this.actor, this.session.id);
    await this.close();
  }

  async #resolveInterrupted(acknowledge) {
    if (this.busy || this.externalMode || !game.user.isGM || RestExecutionHandoffService.isExecuting(this.actor)) return;
    const session = RestSessionService.get(this.actor);
    if (!session?.id) return;
    const title = acknowledge ? "Confirm Native Rest Already Completed" : "Resolve Interrupted Rest";
    const content = acknowledge
      ? "<p>Only confirm after inspecting the Actor and verifying that the native recovery already happened. This marks the native rest complete without running it again. Pending Keeper and survival operations can then be applied.</p>"
      : "<p>This closes the session and consumes its authorization without running another rest, applying pending operations, reversing recovery or changing World Time. Inspect and manually reconcile any pending choices, inventory, effects and survival status first.</p>";
    const confirmed = await ProtectedTransactionDialogService.confirm({
      key: `resolve-rest:${this.actor.id}:${session.id}`, matchClass: "cb-resolve-rest-dialog",
      dialogOptions: { classes: ["dnd5e-character-builder", "character-builder", "cb-resolve-rest-dialog"], window: { title }, content, yes: { label: acknowledge ? "Confirm Already Completed" : "Resolve Without Replay" }, no: { label: "Keep Session" } },
      fallback: () => Dialog.confirm({ title, content, defaultYes: false })
    });
    if (!confirmed) return;
    this.#setBusy(true, "Resolving interrupted session…");
    try {
      if (acknowledge) this.session = await RestSessionService.acknowledgeNativeCompletion(this.actor, session.id);
      else { await RestSessionService.resolveInterrupted(this.actor, session.id); await this.close(); return; }
    } finally { this.#setBusy(false); }
    await this.render({ force: true });
  }

  async #recoverManagement() {
    if (this.busy || this.externalMode) return;
    this.session = RestSessionService.assertCurrent(this.actor, this.session?.id);
    if (!this.session?.nativeRestCompleted) return this.#cancelManagement();
    if (this.session.survivalPlan && (!this.session.suppliesApplied || !this.session.survivalApplied)) throw new Error("Mandatory survival operations remain pending. Resolve them before discarding optional Keeper changes.");
    const title = "Discard Pending Character Keeper Changes";
    const content = `<p>The native ${this.restLabel} has already completed.</p><p>Discard the pending Character Keeper choices and close this session? The completed rest and its native recovery will remain in place.</p>`;
    const confirmed = await ProtectedTransactionDialogService.confirm({
      key: `recover-keeper-session:${this.actor.id}:${this.restType}`,
      matchClass: "cb-recover-keeper-session-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-recover-keeper-session-dialog"],
        window: { title, modal: true },
        content,
        yes: { label: "Discard Pending Changes", icon: "fa-solid fa-rotate-left" },
        no: { label: "Keep Session", icon: "fa-solid fa-xmark" }
      },
      fallback: () => Dialog.confirm({ title, content, yes: () => true, no: () => false, defaultYes: false })
    });
    if (!confirmed) return;
    this.#setBusy(true, "Recovering Character Keeper session…");
    try {
      await RestSessionService.recover(this.actor);
      ui.notifications.warn(`Pending Character Keeper changes were discarded. The completed ${this.restLabel} was kept.`);
      await this.close();
    } finally {
      this.#setBusy(false);
    }
  }

  async #openDocument(uuid) {
    if (!uuid) return;
    const document = await fromUuid(uuid);
    if (!document) return ui.notifications.warn("The source document could not be opened.");
    if (document.sheet) ModalStackService.renderChild(this, document.sheet, true, {
      label: `${document.name ?? "Document"} Details`
    });
  }

  #selectedAction() {
    const selectedId = this.externalMode
      ? "scribe-spell"
      : (RestSessionService.get(this.actor)?.activeActionId ?? this.session?.activeActionId ?? this.actions[0]?.id);
    return this.actions.find(action => action.id === selectedId) ?? this.actions[0] ?? null;
  }

  #payloadFor(action) {
    const root = this.element;
    const checkedValues = name => [...root.querySelectorAll(`[name="${name}"]:checked`)].map(input => input.value);
    switch (action.kind) {
      case "weapon-mastery": {
        const changes = [];
        for (const group of root.querySelectorAll("[data-mastery-group]")) {
          for (const slot of group.querySelectorAll("[data-mastery-change-slot]")) {
            const oldKey = slot.querySelector('[name="keeper.mastery.oldKey"]')?.value ?? "";
            const newKey = slot.querySelector('[name="keeper.mastery.newKey"]')?.value ?? "";
            if (Boolean(oldKey) !== Boolean(newKey)) throw new Error("Complete both sides of each Weapon Mastery replacement or leave the row blank.");
            if (!oldKey) continue;
            if (oldKey === newKey) throw new Error("Choose a different replacement weapon.");
            changes.push({
              classItemId: group.dataset.classItemId,
              slotIndex: Number(slot.dataset.slotIndex ?? 0),
              oldKey,
              newKey
            });
          }
        }
        if (!changes.length) throw new Error("Choose at least one Weapon Mastery replacement.");
        return { changes };
      }
      case "effect-choice":
      case "fiendish-resilience": {
        const effectId = checkedValues("keeper.effectId")[0] ?? "";
        if (!effectId) throw new Error(action.kind === "fiendish-resilience" ? "Choose one damage resistance." : "Choose one feature option.");
        return { effectId };
      }
      case "activity-choice": {
        const value = checkedValues("keeper.activityValue")[0] ?? "";
        if (!value) throw new Error("Choose one feature option.");
        return { value };
      }
      case "land": {
        const land = checkedValues("keeper.land")[0] ?? "";
        if (!land) throw new Error("Choose one Land.");
        return { land };
      }
      case "wild-shape-form": {
        const oldUuid = checkedValues("keeper.wildShape.oldUuid")[0] ?? "";
        const newUuid = checkedValues("keeper.wildShape.newUuid")[0] ?? "";
        if (!oldUuid || !newUuid || oldUuid === newUuid) throw new Error("Choose a known form and a different eligible Beast.");
        return { oldUuid, newUuid };
      }
      case "pact-of-the-tome": {
        const selectedCantrips = checkedValues("keeper.tome.cantrips");
        const selectedRituals = checkedValues("keeper.tome.rituals");
        if (selectedCantrips.length !== 3 || selectedRituals.length !== 2) throw new Error("Choose exactly three cantrips and two level 1 Ritual spells.");
        return { selectedCantrips, selectedRituals };
      }
      case "replace-cantrip": {
        const oldItemId = checkedValues("keeper.cantrip.oldItemId")[0] ?? "";
        const newUuid = checkedValues("keeper.cantrip.newUuid")[0] ?? "";
        if (!oldItemId || !newUuid) throw new Error("Choose the cantrip to replace and its replacement.");
        return { oldItemId, newUuid };
      }
      case "replace-high-elf-cantrip": {
        const oldItemId = root.querySelector('[name="keeper.highElfCantrip.oldItemId"]')?.value ?? "";
        const newUuid = checkedValues("keeper.highElfCantrip.newUuid")[0] ?? "";
        if (!oldItemId || !newUuid) throw new Error("Choose a replacement Wizard cantrip for the High Elf lineage.");
        return { oldItemId, newUuid };
      }
      case "spell-mastery": {
        const oldItemId = checkedValues("keeper.spellMastery.oldItemId")[0] ?? "";
        const newItemId = checkedValues("keeper.spellMastery.newItemId")[0] ?? "";
        if (!oldItemId || !newItemId || oldItemId === newItemId) throw new Error("Choose one mastered spell and a different eligible spell of the same level.");
        return { oldItemId, newItemId };
      }
      case "spell-slot-recovery": {
        const slots = {};
        for (const input of root.querySelectorAll('[data-recovery-level]:checked')) {
          const slotKey = input.dataset.recoverySlot;
          if (!slotKey) continue;
          slots[slotKey] = Number(slots[slotKey] ?? 0) + 1;
        }
        if (!Object.values(slots).some(value => Number(value) > 0)) throw new Error("Choose at least one expended spell slot to recover.");
        return { slots };
      }
      case "prepare-spells": {
        const section = root.querySelector("[data-spell-preparation]");
        const classItemId = String(section?.dataset?.classItemId ?? action.classItemId ?? "");
        const limit = Math.max(0, Number(section?.dataset?.preparedLimit ?? 0));
        const preparedSpellItemIds = checkedValues("keeper.prepareSpells");
        if (!classItemId) throw new Error("The class for this prepared-spell choice is unavailable.");
        if (preparedSpellItemIds.length > limit) throw new Error(`Choose no more than ${limit} ordinary prepared spell${limit === 1 ? "" : "s"}.`);
        return { classItemId, preparedSpellItemIds };
      }
      case "replace-prepared-spell": {
        const removeItemId = checkedValues("keeper.replacePrepared.removeItemId")[0] ?? "";
        const addItemId = checkedValues("keeper.replacePrepared.addItemId")[0] ?? "";
        if (!removeItemId || !addItemId || removeItemId === addItemId) {
          throw new Error(`Choose one prepared ${action.className ?? action.classIdentifier ?? "class"} spell to replace and one different eligible spell to prepare.`);
        }
        return { classItemId: action.classItemId, removeItemId, addItemId };
      }
      case "memorize-spell": {
        const removeItemId = checkedValues("keeper.memorize.removeItemId")[0] ?? "";
        const addItemId = checkedValues("keeper.memorize.addItemId")[0] ?? "";
        if (!removeItemId || !addItemId || removeItemId === addItemId) {
          throw new Error("Choose one currently prepared Wizard spell and one different spellbook spell to prepare.");
        }
        return { removeItemId, addItemId };
      }
      case "native-rest-feature":
        return { native: true };
      case "scribe-spell": {
        const sourceItemId = checkedValues("keeper.scribe.sourceItemId")[0] ?? "";
        const escaped = globalThis.CSS?.escape ? CSS.escape(sourceItemId) : sourceItemId;
        const row = root.querySelector(`[data-scribe-source-id="${escaped}"]`);
        const spellUuid = row?.dataset.spellUuid ?? "";
        if (!sourceItemId || !spellUuid) throw new Error("Choose a written Wizard spell to scribe.");
        return { sourceItemId, spellUuid };
      }
      default:
        throw new Error(`The ${action.label} form is not available.`);
    }
  }

  #decorateAction(action) {
    const kind = action.kind;
    const labels = {
      "weapon-mastery": "Apply Weapon Mastery Changes",
      "effect-choice": `Confirm ${action.label}`,
      "fiendish-resilience": "Confirm Resistance",
      "activity-choice": `Confirm ${action.label}`,
      land: "Confirm Land",
      "wild-shape-form": "Replace Known Form",
      "pact-of-the-tome": "Confirm Pact of the Tome",
      "replace-cantrip": "Replace Cantrip",
      "replace-high-elf-cantrip": "Replace High Elf Cantrip",
      "spell-mastery": "Confirm Spell Mastery",
      "roll-cosmic-omen": "Roll Cosmic Omen",
      "roll-portent": "Roll Portent",
      "scribe-spell": "Scribe Spell to Spellbook",
      "war-bond-manager": "Manage War Bonds",
      "memorize-spell": "Confirm Spell Swap",
      "spell-slot-recovery": `Confirm ${action.label}`,
      "prepare-spells": `Confirm ${action.label}`,
      "replace-prepared-spell": "Confirm Spell Replacement",
      "native-rest-feature": `Confirm ${action.label}`,
      "native-feature": action.immediateNative ? `Use ${action.label}` : `Open ${action.label}`
    };
    return {
      ...action,
      applyLabel: labels[kind] ?? `Confirm ${action.label}`,
      isWeaponMastery: kind === "weapon-mastery",
      isEffectChoice: kind === "effect-choice",
      isFiendishResilience: kind === "fiendish-resilience",
      isActivityChoice: kind === "activity-choice",
      isLand: kind === "land",
      isWildShape: kind === "wild-shape-form",
      isPactTome: kind === "pact-of-the-tome",
      isReplaceCantrip: kind === "replace-cantrip",
      isReplaceHighElfCantrip: kind === "replace-high-elf-cantrip",
      isSpellMastery: kind === "spell-mastery",
      isCosmicOmen: kind === "roll-cosmic-omen",
      isPortent: kind === "roll-portent",
      isRoll: ["roll-cosmic-omen", "roll-portent"].includes(kind),
      isScribe: kind === "scribe-spell",
      isRuneManager: kind === "rune-manager",
      isWarBondManager: kind === "war-bond-manager",
      isMemorizeSpell: kind === "memorize-spell",
      isSpellSlotRecovery: kind === "spell-slot-recovery",
      isPrepareSpells: kind === "prepare-spells",
      isReplacePreparedSpell: kind === "replace-prepared-spell",
      isNativeRestFeature: kind === "native-rest-feature",
      isNativeFeature: kind === "native-feature"
    };
  }

  #filterCards(event) {
    const input = event.currentTarget;
    if (input?.matches?.("[data-prepare-spells-search]")) {
      this.#applyPreparedSpellFilters();
      return;
    }
    const target = this.element.querySelector(input.dataset.filterTarget);
    if (!target) return;
    const query = String(input.value ?? "").trim().toLowerCase();
    for (const row of target.querySelectorAll("[data-search]")) {
      row.hidden = Boolean(query && !String(row.dataset.search ?? row.textContent ?? "").toLowerCase().includes(query));
    }
    for (const group of target.querySelectorAll(".cb-source-group")) {
      group.hidden = ![...group.querySelectorAll("[data-search]")].some(row => !row.hidden);
    }
  }

  #setPreparedSpellFilter(mode) {
    const section = this.element?.querySelector?.("[data-spell-preparation]");
    if (!section) return;
    section.dataset.preparedFilter = ["current", "selected"].includes(mode) ? mode : "all";
    for (const button of section.querySelectorAll('[data-action="filter-prepare-spells"]')) {
      button.classList.toggle("active", button.dataset.filterMode === section.dataset.preparedFilter);
    }
    this.#applyPreparedSpellFilters();
  }

  #clearPreparedSpellSelection() {
    const section = this.element?.querySelector?.("[data-spell-preparation]");
    if (!section) return;
    for (const input of section.querySelectorAll('[name="keeper.prepareSpells"]')) input.checked = false;
    this.#refreshPreparedSpellOptions();
    this.#refreshApplyButton();
    this.#handleFormMutation();
  }

  #applyPreparedSpellFilters() {
    const section = this.element?.querySelector?.("[data-spell-preparation]");
    if (!section) return;
    const target = section.querySelector(".cb-prepare-spells-groups");
    if (!target) return;
    const query = String(section.querySelector("[data-prepare-spells-search]")?.value ?? "").trim().toLowerCase();
    const mode = ["current", "selected"].includes(section.dataset.preparedFilter) ? section.dataset.preparedFilter : "all";

    for (const row of target.querySelectorAll("[data-search]")) {
      const searchMatch = !query || String(row.dataset.search ?? row.textContent ?? "").toLowerCase().includes(query);
      const input = row.querySelector('[name="keeper.prepareSpells"]');
      const current = row.dataset.preparedCurrent === "true";
      const selected = Boolean(input?.checked);
      const filterMatch = mode === "current" ? current : mode === "selected" ? selected : true;
      row.hidden = !(searchMatch && filterMatch);
      row.dataset.preparedSelected = selected ? "true" : "false";
    }
    for (const group of target.querySelectorAll(".cb-source-group")) {
      group.hidden = ![...group.querySelectorAll("[data-search]")].some(row => !row.hidden);
    }
  }

  #refreshMasteryOptions() {
    const root = this.element;
    if (!root) return;
    const slots = [...root.querySelectorAll("[data-mastery-change-slot]")];
    const selectedOldBases = new Set(slots.map(slot => slot.querySelector('[name="keeper.mastery.oldKey"]')?.value ?? "")
      .filter(Boolean).map(value => String(value).split(":").at(-1)));
    const selectedNewKeys = slots.map(slot => slot.querySelector('[name="keeper.mastery.newKey"]')?.value ?? "").filter(Boolean);

    for (const group of root.querySelectorAll("[data-mastery-group]")) {
      const groupOldValues = [...group.querySelectorAll('[name="keeper.mastery.oldKey"]')].map(select => select.value).filter(Boolean);
      for (const slot of group.querySelectorAll("[data-mastery-change-slot]")) {
        const oldSelect = slot.querySelector('[name="keeper.mastery.oldKey"]');
        const newSelect = slot.querySelector('[name="keeper.mastery.newKey"]');
        if (!oldSelect || !newSelect) continue;

        for (const option of oldSelect.options) {
          if (!option.value) continue;
          option.disabled = groupOldValues.some(value => value === option.value && value !== oldSelect.value);
        }

        if (!oldSelect.value) {
          newSelect.value = "";
          newSelect.disabled = true;
          continue;
        }
        newSelect.disabled = false;
        for (const option of newSelect.options) {
          if (!option.value) continue;
          const baseDisabled = option.dataset.baseDisabled === "true";
          const baseItem = option.dataset.baseItem ?? "";
          const selectedElsewhere = selectedNewKeys.some(value => value === option.value && value !== newSelect.value);
          option.disabled = (baseDisabled && !selectedOldBases.has(baseItem)) || selectedElsewhere;
        }
        if (newSelect.selectedOptions[0]?.disabled) newSelect.value = "";
      }
    }
    this.#refreshApplyButton();
  }

  #refreshSpellMasteryOptions(oldInput) {
    const level = oldInput?.dataset.level ?? "";
    const currentId = oldInput?.value ?? "";
    for (const card of this.element.querySelectorAll("[data-spell-mastery-candidate]")) {
      const unavailable = Boolean(level && card.dataset.level !== level) || card.dataset.itemId === currentId;
      card.hidden = false;
      card.classList.toggle("disabled", unavailable);
      if (unavailable) card.setAttribute("aria-disabled", "true");
      else card.removeAttribute("aria-disabled");
      const input = card.querySelector('[name="keeper.spellMastery.newItemId"]');
      if (input) {
        input.disabled = unavailable;
        if (unavailable && input.checked) input.checked = false;
      }
      const details = card.querySelector('.cb-keeper-detail-zone[data-action="open-document"]');
      if (details) details.disabled = unavailable || !details.dataset.uuid;
    }
    this.#refreshApplyButton();
  }

  #refreshTomeCounts() {
    for (const section of this.element?.querySelectorAll?.("[data-keeper-tome-section], [data-managed-selection-section]") ?? []) {
      const required = Number(section.dataset.required ?? 0);
      const checked = section.querySelectorAll('input[type="checkbox"]:checked').length;
      const count = section.querySelector("[data-keeper-tome-count], [data-managed-selection-count]");
      if (count) count.textContent = `${checked} / ${required}`;
      section.classList.toggle("complete", checked === required);
      if (checked >= required) {
        for (const input of section.querySelectorAll('input[type="checkbox"]:not(:checked)')) {
          if (input.dataset.baseDisabled !== "true") input.disabled = true;
        }
      } else {
        for (const input of section.querySelectorAll('input[type="checkbox"]')) {
          input.disabled = input.dataset.baseDisabled === "true";
        }
      }
      for (const input of section.querySelectorAll('input[type="checkbox"]')) {
        const card = input.closest(".cb-keeper-tome-card");
        if (!card) continue;
        const unavailable = Boolean(input.disabled);
        card.classList.toggle("disabled", unavailable);
        if (unavailable) card.setAttribute("aria-disabled", "true");
        else card.removeAttribute("aria-disabled");
        const details = card.querySelector('.cb-keeper-detail-zone[data-action="open-document"]');
        if (details) details.disabled = unavailable || !details.dataset.uuid;
      }
    }
    this.#refreshApplyButton();
  }

  #refreshSpellRecoveryOptions() {
    const root = this.element;
    if (!root) return;
    const section = root.querySelector("[data-spell-recovery]");
    if (!section) return;
    const budget = Math.max(0, Number(section.dataset.recoveryBudget ?? 0));
    const inputs = [...section.querySelectorAll("[data-recovery-level]")];
    const spent = inputs.filter(input => input.checked)
      .reduce((sum, input) => sum + Math.max(0, Number(input.dataset.recoveryLevel ?? 0)), 0);
    const remaining = Math.max(0, budget - spent);
    for (const input of inputs) {
      const label = input.closest(".cb-spell-recovery-pip");
      label?.classList?.toggle?.("selected", input.checked);
      if (input.checked) {
        input.disabled = false;
        continue;
      }
      input.disabled = Math.max(0, Number(input.dataset.recoveryLevel ?? 0)) > remaining;
    }
    const spentTarget = section.querySelector("[data-recovery-spent]");
    const remainingTarget = section.querySelector("[data-recovery-remaining]");
    if (spentTarget) spentTarget.textContent = String(spent);
    if (remainingTarget) remainingTarget.textContent = String(remaining);
    section.classList.toggle("complete", spent > 0 && spent <= budget);
  }

  #refreshPreparedSpellOptions() {
    const root = this.element;
    if (!root) return;
    const section = root.querySelector("[data-spell-preparation]");
    if (!section) return;
    const limit = Math.max(0, Number(section.dataset.preparedLimit ?? 0));
    const inputs = [...section.querySelectorAll('[name="keeper.prepareSpells"]')];
    const selected = inputs.filter(input => input.checked).length;
    const atLimit = selected >= limit;
    for (const input of inputs) {
      input.disabled = !input.checked && atLimit;
      const card = input.closest(".cb-prepare-spell-card");
      card?.classList?.toggle?.("selected", input.checked);
      card?.classList?.toggle?.("limit-disabled", input.disabled && !input.checked);
    }
    const count = root.querySelector("[data-prepared-count]");
    const remaining = root.querySelector("[data-prepared-remaining]");
    const budget = root.querySelector("[data-prepared-budget]");
    if (count) count.textContent = String(selected);
    if (remaining) remaining.textContent = String(Math.max(0, limit - selected));
    section.classList.toggle("over-limit", selected > limit);
    budget?.classList?.toggle?.("over-limit", selected > limit);
    this.#applyPreparedSpellFilters();
  }

  #refreshScribeCheckout() {
    const root = this.element;
    if (!root) return;
    const checkout = root.querySelector("[data-scribe-checkout]");
    if (!checkout) return;
    const selected = root.querySelector('[name="keeper.scribe.sourceItemId"]:checked');
    const card = selected?.closest?.("[data-scribe-source-id]") ?? null;
    checkout.hidden = !card;
    const applyLabel = root.querySelector("[data-scribe-apply-label]");
    const applyCost = root.querySelector("[data-scribe-apply-cost]");
    if (applyLabel) applyLabel.textContent = card ? "Confirm Scribing" : "Select a Spell Scroll";
    if (applyCost) applyCost.textContent = card ? (card.dataset.costLabel ?? "0 GP") : "Select to review cost";
    if (!card) return;
    const set = (name, value) => {
      const target = checkout.querySelector(`[data-scribe-summary="${name}"]`);
      if (target) target.textContent = value ?? "";
    };
    set("spell", card.dataset.spellName);
    set("level", card.dataset.levelLabel);
    set("source", card.dataset.sourceItemName);
    set("rules-cost", `${card.dataset.rulesCostGp} GP`);
    set("effective-cost", card.dataset.costLabel);
    set("available", card.dataset.availableGpLabel);
    set("remaining", card.dataset.remainingGpLabel);
    set("time", `${card.dataset.timeHours} hours`);
    set("check", card.dataset.requireCheck === "true" ? `Intelligence (Arcana) ${card.dataset.arcanaBonusLabel} vs. DC ${card.dataset.arcanaDc}` : "No check — automatic success");
    set("failure-cost", card.dataset.failureCostLabel);
    checkout.classList.toggle("unaffordable", card.dataset.affordable !== "true");
  }

  async #confirmScribeCheckout(payload) {
    const escaped = globalThis.CSS?.escape ? CSS.escape(payload?.sourceItemId ?? "") : payload?.sourceItemId ?? "";
    const card = this.element?.querySelector?.(`[data-scribe-source-id="${escaped}"]`);
    if (!card) throw new Error("Choose a written Wizard spell to scribe.");
    if (card.dataset.affordable !== "true") throw new Error(`Not enough currency to pay ${card.dataset.effectiveCostGp ?? 0} GP.`);
    const spell = foundry.utils.escapeHTML(card.dataset.spellName ?? "Selected Spell");
    const source = foundry.utils.escapeHTML(card.dataset.sourceItemName ?? "Spell Scroll");
    const cost = foundry.utils.escapeHTML(card.dataset.costLabel ?? "0 GP");
    const remaining = foundry.utils.escapeHTML(card.dataset.remainingGpLabel ?? "");
    const time = foundry.utils.escapeHTML(`${card.dataset.timeHours ?? 0} hours`);
    const requireCheck = card.dataset.requireCheck === "true";
    const check = requireCheck
      ? `Intelligence (Arcana) ${foundry.utils.escapeHTML(card.dataset.arcanaBonusLabel ?? "+0")} vs. DC ${foundry.utils.escapeHTML(card.dataset.arcanaDc ?? "")}`
      : "No Arcana check; the GM configured automatic success.";
    const failure = requireCheck
      ? `${foundry.utils.escapeHTML(card.dataset.failureCostLabel ?? "")} The Spell Scroll is destroyed and the spell is not added on a failed check.`
      : "No failure is possible after the final eligibility validation.";
    const timing = this.externalMode
      ? "The attempt begins immediately after confirmation."
      : `The attempt will run after the native ${this.restLabel} completes.`;
    const content = `<section class="cb-scribe-confirm-dialog"><p><strong>${spell}</strong> from <strong>${source}</strong></p><dl><div><dt>Effective Cost</dt><dd>${cost}</dd></div><div><dt>Remaining Currency</dt><dd>${remaining}</dd></div><div><dt>Required Time</dt><dd>${time}</dd></div><div><dt>Resolution</dt><dd>${check}</dd></div></dl><p class="warning"><strong>Failure:</strong> ${failure}</p><p>${timing}</p></section>`;
    return ProtectedTransactionDialogService.confirm({
      key: `scribe-confirmation:${this.actor.id}`,
      matchClass: "cb-scribe-transaction-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-scribe-transaction-dialog"],
        window: { title: "Confirm Scribing Attempt", modal: true },
        content,
        yes: { label: `Confirm Scribing\n${cost}`, icon: "fa-solid fa-book" },
        no: { label: "Cancel", icon: "fa-solid fa-xmark" }
      },
      fallback: () => Dialog.confirm({ title: "Confirm Scribing Attempt", content, defaultYes: false })
    });
  }

  #refreshApplyButton() {
    const button = this.element?.querySelector?.('[data-action="apply-current-action"]');
    if (!button) return;
    const action = this.#selectedAction();
    if (!action || action.native || ["roll-cosmic-omen", "roll-portent"].includes(action.kind)) {
      button.disabled = true;
      return;
    }
    let valid = true;
    try { this.#payloadFor(action); } catch (_error) { valid = false; }
    if (action.kind === "scribe-spell") {
      const selected = this.element.querySelector('[name="keeper.scribe.sourceItemId"]:checked');
      if (selected?.dataset.affordable === "false") valid = false;
    }
    button.disabled = this.busy || !valid;
  }

  #setBusy(busy, label = "") {
    this.busy = Boolean(busy);
    this.busyLabel = label;
    const root = this.element;
    if (!root) return;
    root.classList.toggle("busy", this.busy);
    root.querySelectorAll("button, input, select").forEach(control => {
      if (this.busy) {
        if (!Object.hasOwn(control.dataset,"cbKeeperWasDisabled")) control.dataset.cbKeeperWasDisabled = control.disabled ? "true" : "false";
        control.disabled = true;
      } else if (Object.hasOwn(control.dataset,"cbKeeperWasDisabled")) {
        control.disabled = control.dataset.cbKeeperWasDisabled === "true";
        delete control.dataset.cbKeeperWasDisabled;
      }
    });
    const overlay = root.querySelector("[data-keeper-busy]");
    if (overlay) {
      overlay.hidden = !this.busy;
      const copy = overlay.querySelector("strong");
      if (copy) copy.textContent = this.busyLabel || "Applying Character Keeper changes…";
    }
    if (!this.busy) {
      this.#refreshSpellRecoveryOptions();
      this.#refreshPreparedSpellOptions();
      this.#refreshApplyButton();
    }
    this.#refreshRestFlowState();
  }

  #serializeCurrentActionForm() {
    const root = this.element;
    if (!root) return "[]";
    const controls = [...root.querySelectorAll('input[name^="keeper."], select[name^="keeper."]')];
    const state = controls.map((control, index) => ({
      index,
      name: control.name,
      type: control.type ?? control.tagName.toLowerCase(),
      value: String(control.value ?? ""),
      checked: "checked" in control ? Boolean(control.checked) : null
    }));
    return JSON.stringify(state);
  }

  #hasUnconfirmedChanges() {
    if (this.externalMode || this.formBaseline == null) return false;
    return this.#serializeCurrentActionForm() !== this.formBaseline;
  }

  #handleFormMutation() {
    if (this.externalMode || this.busy) return;
    const dirty = this.#hasUnconfirmedChanges();
    this.unconfirmedActionId = dirty ? this.#selectedAction()?.id ?? null : null;
    this.#refreshRestFlowState();
  }

  #refreshRestFlowState() {
    const root = this.element;
    if (!root || this.externalMode) return;
    const dirty = this.#hasUnconfirmedChanges();
    const selected = this.#selectedAction();
    this.unconfirmedActionId = dirty ? selected?.id ?? null : null;
    const operations = RestSessionService.get(this.actor)?.operations ?? this.session?.operations ?? {};
    const saved = RestSessionService.get(this.actor) ?? this.session;
    const interrupted = Boolean(saved?.nativeExecutionPending && !saved?.nativeRestCompleted);
    const hasConfirmed = Boolean(Object.keys(operations).length || saved?.supplySelection?.ids?.length || saved?.supplySelection?.confirmed);
    const hasChanges = dirty || hasConfirmed;

    root.classList.toggle("has-unconfirmed-changes", dirty);
    for (const row of root.querySelectorAll("[data-action-id]")) {
      const isDirty = dirty && row.dataset.actionId === this.unconfirmedActionId;
      row.classList.toggle("unconfirmed", isDirty);
      const status = row.querySelector("[data-keeper-action-status]");
      if (status) status.textContent = isDirty
        ? "Unconfirmed changes"
        : (row.classList.contains("complete") ? "Choice ready" : (status.dataset.defaultText ?? ""));
      const indicator = row.querySelector("[data-keeper-action-indicator]");
      if (indicator) {
        indicator.className = isDirty
          ? "fa-solid fa-triangle-exclamation"
          : (row.classList.contains("complete") ? "fa-solid fa-circle-check" : "fa-solid fa-chevron-right");
      }
    }

    const kicker = root.querySelector("[data-keeper-feature-kicker]");
    if (kicker) kicker.textContent = dirty
      ? "Unconfirmed Changes"
      : (selected?.complete ? "Choice Ready" : "Optional Rest Action");
    const notice = root.querySelector("[data-keeper-unconfirmed-notice]");
    if (notice) notice.hidden = !dirty;

    const continueButton = root.querySelector('[data-action="continue-rest"]');
    if (continueButton) {
      continueButton.disabled = this.busy || dirty || interrupted;
      const hint = continueButton.querySelector("small");
      if (hint) hint.textContent = dirty
        ? "Confirm or discard the current edits before resting"
        : (hint.dataset.defaultHint ?? hint.textContent);
    }
    const discardButton = root.querySelector('[data-action="discard-rest-changes"]');
    if (discardButton) {
      discardButton.hidden = !hasChanges || interrupted;
      discardButton.disabled = this.busy || !hasChanges || interrupted;
    }
  }

  #actorLevel(actor) {
    return actor.items.filter(item => item.type === "class").reduce((sum, item) => sum + Number(item.system?.levels ?? 0), 0);
  }
}
