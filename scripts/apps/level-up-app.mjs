import { spellPreview } from "../services/spell-progression-preview.mjs";
import { classVariants, levelThreeIdentity, warcraftClassPreview } from "../services/warcraft-class-preview.mjs";
import { bindLevelUpSearch, setSpellLevelCollapsed } from "../utils/level-up-search.mjs";
import { MODULE_ID } from "../constants.mjs";
import { SourceResolver } from "../services/source-resolver.mjs";
import { SourceRegistry } from "../services/source-registry.mjs";
import { LevelUpService } from "../services/level-up-service.mjs";
import { LevelUpDraftManager } from "../services/level-up-draft-manager.mjs";
import { HitPointAdvancementService } from "../services/hit-point-advancement-service.mjs";
import { LevelUpAdvancementService } from "../services/level-up-advancement-service.mjs";
import { LevelUpChoiceReader, assertAnswered, storeAnswer } from "../services/level-up-choice-service.mjs";
import { CreationPlanService } from "../services/creation-plan-service.mjs";
import { abilityRows, invocationAsks, pendingView, progressionView } from "../utils/level-up-choice-view.mjs";
import { bindIconPickers, focusField, refreshIconPickers } from "../utils/icon-picker.mjs";
import { needsReload, StepProgress } from "../utils/step-progress.mjs";
import { ScreenHold } from "../utils/screen-hold.mjs";
import { badgesToShow } from "../utils/badge-text.mjs";
import { connected, offline, workMark } from "../utils/pending-state.mjs";
import { captureForm, formSource, restoreForm, swapReason } from "../utils/level-up-form.mjs";
import { isSpellQuestion, LevelUpStageService } from "../services/level-up-stage-service.mjs";
import { LevelUpRulesService } from "../services/level-up-rules-service.mjs";
import { LevelUpCommitService } from "../services/level-up-commit-service.mjs";
import { AdvancementChoiceAnnotationService } from "../services/advancement-choice-annotation-service.mjs";
import { MetadataReconciliationService } from "../services/metadata-reconciliation-service.mjs";
import { InvocationChoiceService } from "../services/invocation-choice-service.mjs";
import { bindings as cantripInvocations, requirements as cantripRequirements } from "../services/invocation-targets.mjs";
import { WarlockProjectedCantripService } from "../services/warlock-projected-cantrip-service.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { ProtectedTransactionDialogService } from "../services/protected-transaction-dialog-service.mjs";
import { SourceFullDetailsApp } from "./source-full-details-app.mjs";
import { AdvancementCompletionGateService } from "../services/advancement-completion-gate-service.mjs";
import { bindSourceFeatChoices, refreshSourceFeatChoices } from "../utils/source-feat-choice-view.mjs";
import { LevelUpFeatureService } from "../services/level-up-feature-service.mjs";
import { itemPrerequisiteKeys, meetsItemPrerequisites, orderItemPrerequisites } from "../utils/advancement-utils.mjs";
import { StageWindow } from "../utils/stage-window.mjs";
import { setBlockReason } from "../utils/block-reason.mjs";
import { DetailsPanel } from "../utils/details-panel.mjs";
import { documentDetails } from "../utils/document-details.mjs";
import { answerText, drawChoices, levelChoices } from "../utils/level-summary.mjs";
import { t, tn } from "../utils/i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const STEPS = Object.freeze([
  { id: "class", get label() { return t("CB.Common.Class"); }, icon: "fa-solid fa-shield-halved" },
  { id: "advancements", get label() { return t("CB.LevelUp.ClassProgression"); }, icon: "fa-solid fa-diagram-project" },
  { id: "features", get label() { return t("CB.Common.ClassFeatures"); }, icon: "fa-solid fa-list-check", nested: true },
  { id: "spells", get label() { return t("CB.LevelUp.Spells"); }, icon: "fa-solid fa-wand-magic-sparkles" },
  { id: "review", get label() { return t("CB.Common.Review"); }, icon: "fa-solid fa-clipboard-check" }
]);

const DETAILS = Object.freeze({
  source: `modules/${MODULE_ID}/templates/partials/source-preview.hbs`,
  document: `modules/${MODULE_ID}/templates/partials/stage-details.hbs`
});

export class LevelUpApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instances = new Map();

  /** One window for each character. Opening it again shows the one that is open, as the player left it. */
  static async open(actor) {
    const key = actor.uuid;
    const existing = this.#instances.get(key);
    if (existing) {
      // Its first draw is still on the way: a second click has nothing more to do.
      if (!existing.element) return existing;
      if (!existing.draft || game.actors.get(existing.draft.id)) {
        existing.stage.show();
        if (existing.minimized) await existing.maximize();
        existing.bringToFront();
        existing.stage.raise();
        return existing;
      }
      // The GM reset this Level Up: that window shows a draft that is gone.
      await existing.close();
    }
    const app = new this(actor);
    this.#instances.set(key, app);
    try {
      await app.render({ force: true });
    } catch (error) {
      if (!app.element) app.#end();
      throw error;
    }
    return app;
  }

  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.draft = null;
    this.registry = new SourceRegistry();
    this.busy = false;
    this.progress = new StepProgress(this);
    this.hold = new ScreenHold(this);
    this.recovered = false;
    this.commitDialog = null;
    this.commitInProgress = false;
    this.commitTransactionToken = null;
    this.commitModalToken = null;
    this.metadataReconciled = false;
    this.warcraftPicks = new Map();
    this.multiclassPreview = null;
    this.choiceReader = new LevelUpChoiceReader();
    /** Ability points placed since the level was last read, by question. */
    this.points = new Map();
    this.screenQuestions = [];
    this.optionPreviews = new Map();
    this.browserViews = new Map();
    this.closedGroups = new Set();
    this.listFilters = new Map();
    /** What is marked in Class Features and Spells. It survives every render and going back. */
    this.choiceForm = null;
    this.stage = new StageWindow(this);
    this.details = new DetailsPanel(key => this.#details(key), panel => {
      for (const button of panel.querySelectorAll("[data-action]")) button.addEventListener("click", event => this.#onAction(event));
    });
    /** The answers of the screens that are not open, for the panel of this level. */
    this.savedChoices = [];
  }

  static DEFAULT_OPTIONS = {
    id: "dnd5e-character-level-up",
    classes: ["dnd5e-character-builder", "character-builder", "level-up-app", "standard-form"],
    tag: "form",
    position: { width: 1180, height: 820 },
    window: { title: "CB.LevelUp.CharacterBuilderLevelUp", resizable: true }
  };

  static PARTS = {
    main: {
      template: `modules/${MODULE_ID}/templates/level-up.hbs`,
      // Foundry keeps the place of these lists when the window draws again.
      scrollable: [".cb-stage-steps", ".cb-this-level.wide .cb-this-level-rows"]
    }
  };

  get id() {
    return `dnd5e-character-level-up-${this.actor.id}`;
  }

  async _prepareContext() {
    if (!this.metadataReconciled) {
      await MetadataReconciliationService.reconcile(this.actor);
      this.metadataReconciled = true;
    }
    const eligibility = LevelUpService.eligibility(this.actor);
    if (!eligibility.ready) throw new Error(eligibility.reason || t("CB.LevelUp.LevelUpIsNotAvailableFor"));
    this.draft ??= await LevelUpDraftManager.getOrCreate(this.actor);
    if (!this.recovered) await LevelUpAdvancementService.recover(this.draft);
    this.recovered = true;
    await HitPointAdvancementService.hydrateLockedRoll(this.actor, this.draft);
    await this.registry.load();

    const state = await this.#currentState();
    const hpRollLocked = Boolean(HitPointAdvancementService.lockedRoll(this.actor));
    const settings = LevelUpService.settings();
    const classes = LevelUpService.classItems(this.draft).map(item => ({
      id: item.id,
      uuid: item.uuid,
      name: item.name,
      img: item.img,
      identifier: item.system?.identifier,
      level: Number(item.system?.levels ?? 0),
      original: LevelUpService.originalClass(this.draft)?.id === item.id,
      selected: state.selectedClassId === item.id || state.selectedClassIdentifier === item.system?.identifier,
      disabled: state.nativeComplete
    }));

    const ownedIdentifiers = new Set(classes.map(row => row.identifier));
    const multiclassGroups = settings.allowMulticlassing && !state.nativeComplete
      ? this.registry.optionsByType("class").map(group => ({
        ...group,
        items: group.items
          .filter(option => !ownedIdentifiers.has(option.identifier))
          .map(option => {
            const prerequisite = LevelUpService.multiclassPrerequisite(this.draft, option);
            return {
              ...option,
              variants: classVariants(option, this.registry),
              expanded: this.multiclassPreview?.uuid === option.uuid,
              qualified: prerequisite.qualified,
              prerequisiteMessage: prerequisite.message,
              selected: state.multiclass && state.selectedClassSourceUuid === option.uuid
            };
          })
      })).filter(group => group.items.length)
      : [];

    let preview = null;
    let previewClass = null;
    if (state.step === "class" && this.multiclassPreview) {
      const { uuid, identity } = this.multiclassPreview;
      const row = multiclassGroups.flatMap(group => group.items).find(item => item.uuid === uuid);
      if (row && row.qualified) {
        previewClass = row;
        row.baseSelected = identity === "standard";
        row.variants = row.variants.map(child => ({ ...child, checked: child.id === identity }));
        preview = await warcraftClassPreview(await this.registry.enrichDocument(uuid), identity, this.registry, { multiclass: true });
      }
    }
    const hpMethodAvailability = state.selectedClassIdentifier
      ? await HitPointAdvancementService.methodAvailability(this.draft, this.registry)
      : HitPointAdvancementService.methods().map(method => ({ ...method, disabled: false }));

    const { progression, progressionError } = await this.#progressionContext(state);
    const rules = state.nativeComplete ? await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry) : null;
    const choices = state.step === "choices" ? await this.#choicesContext(state, rules) : null;
    const cls = state.selectedClassId ? this.draft.items.get(state.selectedClassId) : null;
    const warcraft = state.step === "advancements" && state.targetClassLevel === 3 && !state.nativeComplete
      ? await levelThreeIdentity(cls, state.selectedClassSourceUuid, this.registry, this.warcraftPicks.get(state.selectedClassId))
      : null;
    const review = this.#reviewContext(state);
    const menu = this.#menu(state, choices?.screens ?? (state.step === "review" ? state.menu : progression?.screens), hpRollLocked);
    const progressionLeft = (progression?.left ?? 0) + (state.hpResult ? 0 : 1);
    const hpSummary = HitPointAdvancementService.summary(state.hpResult);
    this.screenKey = menu.steps.find(step => step.active).id;
    this.savedChoices = state.nativeComplete
      ? await Promise.all([...CreationPlanService.answers(state)].map(async ([key, values]) => ({ key, text: await answerText(values) }))) : [];
    return {
      actor: {
        id: this.actor.id,
        name: this.actor.name,
        img: this.actor.img,
        level: LevelUpService.actorLevel(this.actor),
        targetLevel: state.targetCharacterLevel
      },
      state,
      settings,
      classes,
      preview, previewClass, multiclassGroups,
      multiclassAvailable: settings.allowMulticlassing && multiclassGroups.some(group => group.items.length),
      multiclassRequirementsEnforced: settings.enforceMulticlassRequirements,
      hpRollLocked,
      hpMethods: hpMethodAvailability.map(method => ({
        ...method,
        selected: state.hpMethod === method.id
      })),
      retainedHitPointRoll: HitPointAdvancementService.lockedRoll(this.actor),
      spellPreview: spellPreview(this.draft, cls ?? (state.step==="advancements" && state.multiclass && state.selectedClassSourceUuid
        ? await fromUuid(state.selectedClassSourceUuid).catch(()=>null) : null),state),
      hpSummary,
      rules,
      progression, progressionError, choices,
      warcraft,
      review,
      steps: menu.steps,
      bar: this.#bar(state, menu, { progressionLeft, choices, rules, preview, previewClass, hpRollLocked }),
      thisLevel: this.#thisLevel(state, review, hpSummary),
      ...await this.#firstDetails(progression, previewClass),
      isGM: game.user.isGM,
      busy: this.busy,
      commitDialog: this.commitDialog,
      commitInProgress: this.commitInProgress
    };
  }

  #identity(state) {
    return state.multiclass ? state.selectedWarcraftIdentity : this.warcraftPicks.get(state.selectedClassId) ?? null;
  }

  /** A draft of an earlier version may be on a screen that no longer exists. */
  async #currentState() {
    const state = LevelUpDraftManager.getState(this.draft);
    const step = state.step === "hp" ? "advancements" : state.step === "advancements" && state.nativeComplete ? "choices" : state.step;
    if (step !== state.step) await LevelUpDraftManager.setState(this.draft, { step });
    this.choiceForm ??= state.choiceForm?.length ? new Map(state.choiceForm) : null;
    return LevelUpDraftManager.getState(this.draft);
  }

  /** Only the steps that this level has. A finished one can be opened again. */
  #menu(state, screens, hpRollLocked) {
    const active = state.step === "choices" ? state.screen ?? "features" : state.step ?? "class";
    const rows = STEPS.filter(step => !LevelUpStageService.SCREENS.includes(step.id) || screens?.[step.id] || step.id === active);
    const index = Math.max(0, rows.findIndex(step => step.id === active));
    const canReopen = Boolean(state.nativeComplete && CreationPlanService.record(this.draft, "levelUpBase"));
    const reopens = step => step.id === "class" ? !state.nativeComplete && !hpRollLocked : canReopen;
    const steps = rows.map((step, position) => ({ ...step, active: position === index,
      complete: position < index || step.id === "review" && Boolean(state.commitReady),
      locked: position > index, reopen: position < index && reopens(step) }));
    return { steps, canReopen, nextStep: rows[index + 1]?.label ?? t("CB.Common.Review"), previousStep: rows[index - 1] ?? null };
  }

  /** The title, Back and Continue of the open screen, always in the same place. */
  #bar(state, { nextStep, previousStep, canReopen }, { progressionLeft, choices, rules, preview, previewClass, hpRollLocked }) {
    const goOn = { label: t("CB.LevelUp.ContinueTo", { nextStep }), note: t("CB.Common.EverythingIsChosen"), disabled: this.busy };
    const back = previousStep && { action: "go-step", step: previousStep.id, disabled: this.busy, title: t("CB.LevelUp.BackTo", { label: previousStep.label }) };
    if (state.step === "advancements") return {
      title: t("CB.LevelUp.ClassProgression"), intro: t("CB.LevelUp.SetTheHitPointsAndMake"),
      back: { ...back, action: "back-class", disabled: this.busy || hpRollLocked, ...hpRollLocked && { title: t("CB.LevelUp.UseRestartClassSelectionToChange") } },
      next: { ...goOn, action: "run-native", disabled: this.busy || progressionLeft > 0,
        note: this.#progressionNote(state, progressionLeft) }
    };
    // The marks on the screen decide about these two: they start locked, and the first check opens them.
    if (choices) return choices.screen === "features"
      ? { title: t("CB.Common.ClassFeatures"), intro: t("CB.LevelUp.ChooseTheFeaturesOfThisLevel"), back,
        next: { ...goOn, action: "save-features", pendingLeft: choices.pending.left, disabled: true } }
      : { title: t("CB.LevelUp.Spells"), intro: rules.note, back, next: { ...goOn, action: "save-additional", pendingLeft: choices.pending.left, disabled: true } };
    if (state.step === "review") return {
      title: t("CB.LevelUp.ReviewLevelUp"), intro: t("CB.LevelUp.NothingBelowIsOnTheLive"),
      back: { ...back, disabled: this.busy || !canReopen },
      next: { action: "commit", style: "cb-finish-character", label: t("CB.LevelUp.CommitLevelUp"), note: t("CB.LevelUp.ApplyTheCompleteTransactionToThe"),
        disabled: this.busy || !state.commitReady }
    };
    // A class of the character goes on with its own button. A new one is confirmed here, after the player looked at it.
    return { title: t("CB.LevelUp.ChooseTheClassToAdvance"), intro: t("CB.LevelUp.ClassLevelControlsClassFeaturesCharacter"), back: { disabled: true },
      next: preview ? { action: "select-multiclass", uuid: previewClass.uuid, label: t("CB.LevelUp.Confirm", { name: preview.name }), note: t("CB.LevelUp.NewMulticlass"), disabled: this.busy }
        : { ...goOn, disabled: true, note: t("CB.Stage.ChooseAClassBelow") } };
  }

  /** The rows of "This level" that do not depend on what is marked on the screen. */
  #thisLevel(state, review, hpSummary) {
    const rows = [{ label: t("CB.Common.Class"), text: state.selectedClassName && state.step !== "class"
      ? `${state.selectedClassName} ${state.sourceClassLevel} → ${state.targetClassLevel}` : "" }];
    if (state.step !== "class" && state.multiclass) rows.push({ label: t("CB.LevelUp.EntryType"), text: t("CB.LevelUp.NewMulticlass") });
    rows.push({ label: t("CB.LevelUp.HitPoints"), text: state.hpResult ? hpSummary : "" });
    if (state.step === "review") rows.push({ label: t("CB.LevelUp.AddedItems"), text: String(review.addedCount) },
      { label: t("CB.LevelUp.RemovedOrReplaced"), text: String(review.removedCount) });
    return rows;
  }

  /** What the column of details shows before the player points at another option. */
  async #firstDetails(progression, previewClass) {
    if (previewClass) {
      const { identity } = this.multiclassPreview;
      return { detailsKey: identity === "standard" ? previewClass.uuid : `${previewClass.uuid}|${identity}` };
    }
    const browser = progression?.browsers.find(row => row.preview);
    // A chosen option without a text of its own, such as points to distribute, still takes the place of the one under the mouse.
    if (!browser) return { detailsKey: progression?.browsers.some(row => row.option) ? "no-text" : "" };
    const { document, uuid, description } = browser.preview;
    return { detailsKey: uuid, details: await this.#documentDetails(document, uuid, description) };
  }

  async #documentDetails(document, uuid, description) {
    const actions = document.type === "subclass" ? [{ action: "open-subclass-source", icon: "fa-book-open", label: t("CB.LevelUpProgression.FullDetails") }] : [];
    actions.push({ action: "open-preview", icon: "fa-arrow-up-right-from-square", label: t("CB.Common.OpenSourceDocument") });
    return { ...await documentDetails(document, { description }), uuid, actions };
  }

  /** The text of an option that the player points at. It changes nothing in the draft. */
  async #details(key) {
    const { renderTemplate } = foundry.applications.handlebars;
    const [uuid, identity = "standard"] = key.split("|");
    if (this.registry.findOption(uuid)?.type === "class") {
      const preview = await warcraftClassPreview(await this.registry.enrichDocument(uuid), identity, this.registry, { multiclass: true });
      return preview ? renderTemplate(DETAILS.source, { preview }) : "";
    }
    const document = await fromUuid(uuid);
    return document ? renderTemplate(DETAILS.document, { details: await this.#documentDetails(document, uuid) }) : "";
  }

  /** The window left Foundry's own page, or came back to it. */
  _onDetach(from, to) {
    super._onDetach?.(from, to);
    this.stage.detached(true);
  }

  _onAttach(from, to) {
    super._onAttach?.(from, to);
    this.stage.detached(false);
  }

  /** The questions of Class Progression. A source that cannot be read does not lock the player out. */
  async #progressionContext(state) {
    if (state.step !== "advancements" || state.nativeComplete) return {};
    try {
      const points = this.points;
      const reading = await this.choiceReader.progression(this.draft, this.registry, state, this.#identity(state));
      this.screenQuestions = reading?.questions ?? [];
      // Points placed while this was read are newer than what it says.
      if (points === this.points) this.points = new Map();
      CreationPlanService.place(state, this.screenQuestions);
      return { progression: reading ? await progressionView(reading, this.registry, this.optionPreviews, Number(state.targetClassLevel)) : null };
    } catch (error) {
      console.error(`${MODULE_ID} | The choices of this level could not be read.`, error);
      return { progressionError: error.message };
    }
  }

  /** The Invocations selected on the screen that bring choices of their own. */
  #invocationPicks(rules) {
    const { slots = [], replacement } = rules?.invocations ?? {};
    const asking = new Set([...slots, replacement].flatMap(row => row?.levelGroups ?? []).flatMap(group => group.items)
      .filter(option => option.asks).map(option => option.uuid));
    const picks = slots.map((slot, index) => ({ slot: String(index), uuid: this.#marked(`levelUp.invocation.${index}.uuid`) }));
    if (this.#marked("levelUp.replaceInvocation.remove")) picks.push({ slot: "replacement", uuid: this.#marked("levelUp.replaceInvocation.add") });
    return picks.filter(pick => asking.has(pick.uuid));
  }

  #marked(name) {
    return this.choiceForm?.get(name)?.[0] ?? "";
  }

  /** The questions that D&D5e asks at this point, for the two screens that share them. */
  async #pendingQuestions(state, rules) {
    const own = await this.choiceReader.features(this.draft, this.registry, state);
    const invocations = await this.choiceReader.invocations(this.draft, this.registry, state, this.#invocationPicks(rules));
    return CreationPlanService.place(state, [...own?.questions ?? [], ...invocations]);
  }

  /** Class Features and Spells: which of them this level has, and what each one shows. */
  async #screensOf(state, rules) {
    const questions = await this.#pendingQuestions(state, rules);
    const views = LevelUpStageService.views(rules);
    const chosen = new Set([...CreationPlanService.answers(state).values()].flat());
    const gained = LevelUpStageService.gainedSpells(this.draft, CreationPlanService.record(this.draft, "levelUpBase"), chosen);
    return { questions, native: views.native, gained, screens: {
      features: views.features || questions.some(question => !isSpellQuestion(question)),
      spells: views.spells || questions.some(isSpellQuestion) || gained.length > 0
    } };
  }

  async #choicesContext(state, rules) {
    const { questions, native, gained, screens } = await this.#screensOf(state, rules);
    const screen = state.screen ?? (screens.features ? "features" : "spells");
    const spells = questions.filter(isSpellQuestion);
    const shown = screen === "spells" ? spells : questions.filter(question => !isSpellQuestion(question));
    // What an Invocation asks is below that Invocation, and not among the other choices.
    const slots = [...(rules.invocations.slots ?? []).keys(), "replacement"];
    const asks = {};
    for (const slot of slots) asks[slot] = await invocationAsks(shown, InvocationChoiceService.place(slot));
    const pending = { ...await pendingView(shown.filter(question => !slots.some(slot => question.key.startsWith(InvocationChoiceService.place(slot))))),
      left: shown.filter(question => !question.complete).length };
    for (const group of pending.groups) group.closed = this.closedGroups.has(group.id);
    const cls = this.draft.items.get(state.selectedClassId);
    // Class Features stays in the menu once its choices are on the draft.
    if (state.featuresApplied && state.menu?.features) screens.features = true;
    return { screen, screens, native, gained, asks,
      next: screen === "features" ? [...new Set(spells.map(question => question.owners.at(-1).name))].join(", ") : "",
      pending: { ...pending, img: cls?.img, name: cls ? `${cls.name} ${state.targetClassLevel}` : state.selectedClassName } };
  }

  #bindChoices(root) {
    for (const control of root.querySelectorAll("select[data-choice-key], input[data-choice-key]")) {
      control.addEventListener("change", () => this.#storeChoice(control));
    }
    for (const group of root.querySelectorAll("details[data-choice-group]")) {
      group.addEventListener("toggle", () => this.closedGroups[group.open ? "delete" : "add"](group.dataset.choiceGroup));
    }
    for (const browser of root.querySelectorAll("[data-level-browser]")) {
      const key = browser.dataset.levelBrowser;
      const rows = browser.querySelector(".cb-level-browser-rows");
      const search = browser.querySelector("[data-choice-search]");
      const saved = this.browserViews.get(key);
      if (saved?.query) {
        search.value = saved.query;
        search.dispatchEvent(new Event("input"));
      }
      if (saved) rows.scrollTop = saved.scroll;
      const remember = () => this.browserViews.set(key, { query: search.value, scroll: rows.scrollTop });
      rows.addEventListener("scroll", remember, { passive: true });
      search.addEventListener("input", remember);
    }
    // Every answer renders the screen again: keep the place where the player is.
    const step = root.querySelector("[data-level-step]")?.dataset.levelStep ?? "";
    for (const selector of [".cb-level-step", ".cb-level-up-choices-scroll", ".cb-level-browser-detail"]) {
      const pane = root.querySelector(selector);
      if (!pane) continue;
      const key = `${step}|${selector}`;
      pane.scrollTop = this.paneScroll?.get(key) ?? 0;
      pane.addEventListener("scroll", () => (this.paneScroll ??= new Map()).set(key, pane.scrollTop), { passive: true });
    }
    if (this.pendingFocus) {
      const { key, index } = this.pendingFocus;
      this.pendingFocus = null;
      focusField([...root.querySelectorAll("select[data-choice-key]")].find(row => row.dataset.choiceKey === key && row.dataset.index === index));
    }
  }

  /** One dropdown, checkbox or card changed. The screen follows at once, and Continue saves the answers together. */
  #storeChoice(control) {
    if (this.busy) return this.render({ force: true });
    const { choiceKey: key, index } = control.dataset;
    const lists = [...this.element.querySelectorAll("[data-choice-key]")]
      .filter(row => row.dataset.choiceKey === key && (!["checkbox", "radio"].includes(row.type) || row.checked)).map(row => row.value);
    this.hold.choice(control.getAttribute("aria-label") || t("CB.Common.Choice"));
    this.pendingFocus = control.matches("select") ? { key, index } : null;
    this.#rememberForm();
    storeAnswer(this.draft, key, lists);
    this.render({ force: true });
  }

  async #currentQuestion(key) {
    const state = LevelUpDraftManager.getState(this.draft);
    const reading = await this.choiceReader.progression(this.draft, this.registry, state, this.#identity(state));
    return reading?.questions.find(question => question.key === key) ?? null;
  }

  /** Clicks on cards and points are done one after the other: each counts from what the previous one left. */
  #inTurn(change) {
    const turn = Promise.resolve(this.turn).then(change);
    this.turn = turn.catch(() => null);
    return turn;
  }

  /** A card shows its text. It is also chosen, unless something blocks it. */
  async #pickOption(key, value) {
    const question = await this.#currentQuestion(key);
    const option = question?.options.find(row => row.value === value);
    if (!option) return;
    this.hold.choice(question.title);
    if (this.optionPreviews.get(key) !== value) this.paneScroll?.delete("advancements|.cb-level-browser-detail");
    this.optionPreviews.set(key, value);
    if (!option.reason && !question.selected.includes(value)) {
      storeAnswer(this.draft, key, [value]);
      // The mark goes to the new card at once. The text and what it asks come with the next draw.
      for (const card of this.element.querySelectorAll('[data-action="pick-option"]')) {
        if (card.dataset.key !== key) continue;
        const chosen = card.dataset.value === value;
        card.classList.toggle("selected", chosen);
        card.setAttribute("aria-pressed", String(chosen));
      }
    }
    this.render({ force: true });
  }

  async #abilityPoint(key, ability, delta) {
    const question = this.#pointQuestions().find(row => row.key === key);
    const row = question && abilityRows(question).find(entry => entry.key === ability);
    if (!row || !(delta > 0 ? row.canAdd : row.canRemove)) return;
    this.hold.choice(t("CB.Common.AbilityScore"));
    const selected = [...question.selected];
    if (delta > 0) selected.push(ability);
    else selected.splice(selected.lastIndexOf(ability), 1);
    storeAnswer(this.draft, key, selected, { repeat: true });
    this.points = new Map([...this.points, [key, selected]]);
    this.#paintPoints();
    // The rest of the level is read again only when the last point is placed, and not between two clicks.
    if (selected.length === question.count) this.hold.soon();
    else this.hold.settled();
  }

  /** The points of the screen, with the clicks that came after it was drawn. */
  #pointQuestions() {
    return (this.screenQuestions ?? []).filter(question => question.kind === "asi").map(question => {
      const selected = this.points.get(question.key) ?? question.selected;
      return { ...question, selected, complete: selected.length === question.count };
    });
  }

  /** Show the numbers of a click at once. Reading a whole level again takes too long for that. */
  #paintPoints() {
    if (!this.points.size) return;
    const questions = this.#pointQuestions();
    for (const question of questions) {
      const block = [...this.element.querySelectorAll("[data-ability-points]")].find(row => row.dataset.abilityPoints === question.key);
      if (!block) continue;
      const left = question.count - question.selected.length;
      block.classList.toggle("complete", !left);
      block.querySelector("[data-points-open]").hidden = !left;
      block.querySelector("[data-points-open]").textContent = left ? tn("CB.LevelUpProgression.PointsLeft", left, { left }) : "";
      block.querySelector("[data-points-done]").hidden = left > 0;
      for (const row of abilityRows(question)) {
        const line = block.querySelector(`[data-ability-row="${row.key}"]`);
        if (!line) continue;
        line.dataset.chosen = row.total ? `${row.label} +${row.total}` : "";
        line.querySelector("strong").textContent = `${row.current}${row.total ? ` → ${row.final}` : ""}`;
        line.querySelector("output").textContent = row.total ? `+${row.total}` : "0";
        line.querySelector('[data-delta="-1"]').disabled = !row.canRemove;
        line.querySelector('[data-delta="1"]').disabled = !row.canAdd;
      }
    }
    const state = LevelUpDraftManager.getState(this.draft);
    const progressionLeft = this.screenQuestions.filter(question => !(questions.find(row => row.key === question.key) ?? question).complete).length + (state.hpResult ? 0 : 1);
    const button = this.element.querySelector('[data-action="run-native"]');
    if (button) {
      button.disabled = this.busy || progressionLeft > 0;
      for (const [name, on] of [["fa-circle-half-stroke", button.disabled], ["fa-circle-check", !button.disabled]]) button.querySelector("i").classList.toggle(name, on);
      button.querySelector("small").textContent = this.#progressionNote(state, progressionLeft);
    }
    this.#refreshSummary();
  }

  #progressionNote(state, progressionLeft) {
    if (!progressionLeft) return t("CB.Common.EverythingIsChosen");
    return progressionLeft === 1 && !state.hpResult ? t("CB.Stage.ChooseTheHitPoints") : tn("CB.LevelUp.ChoicesLeft", progressionLeft, { progressionLeft });
  }

  _onRender() {
    const root = this.element;
    this.stage.bind();
    this.hold.bind(root);
    bindIconPickers(root);
    const list = root.querySelector(".cb-multiclass-list");
    if (list) {
      const main = root.querySelector(".cb-level-step");
      const saved = this.multiclassScroll;
      const restore = () => {
        if (!list.isConnected || !saved) return;
        if (main) main.scrollTop = saved.main;
        list.scrollTop = saved.list;
        const anchor = Array.from(list.querySelectorAll("[data-class-row]")).find(el=>el.dataset.classRow === saved.anchor);
        if (anchor) list.scrollTop += anchor.getBoundingClientRect().top - list.getBoundingClientRect().top - saved.offset;
        if (saved.focus) {
          const control = Array.from(list.querySelectorAll("button[data-uuid]")).find(el=>
            el.dataset.uuid === saved.focus && el.dataset.identity === saved.identity);
          control?.focus({preventScroll:true});
        }
      };
      restore();
      const remember = () => {
        if (!list.isConnected) return;
        const top = list.getBoundingClientRect().top;
        const anchor = Array.from(list.querySelectorAll("[data-class-row]")).find(el=>el.getBoundingClientRect().bottom > top);
        const focused = list.querySelector("button:focus");
        this.multiclassScroll = {list:list.scrollTop,main:main?.scrollTop ?? 0,
          anchor:anchor?.dataset.classRow,offset:anchor ? anchor.getBoundingClientRect().top-top : 0,
          focus:focused?.dataset.uuid,identity:focused?.dataset.identity};
      };
      for (const el of [list, main]) el?.addEventListener("scroll",remember,{passive:true});
      list.addEventListener("click",remember,true);
      remember();
    } else this.multiclassScroll = null;
    root.querySelectorAll('[name="warcraftIdentity"]').forEach(input => input.addEventListener("change", () => {
      const state = LevelUpDraftManager.getState(this.draft);
      this.warcraftPicks.set(state.selectedClassId ?? state.selectedClassSourceUuid, input.value);
      this.#refreshSummary();
    }));
    root.querySelectorAll("[data-action]").forEach(element => {
      element.addEventListener("click", event => this.#onAction(event));
    });
    root.querySelectorAll('[name^="levelUp.invocation."], [name^="levelUp.replaceInvocation."], [name^="levelUp.invocationTarget."]').forEach(input => {
      const asked = this.#asks(input);
      input.addEventListener("change", () => {
        this.#clearInvalidInvocationDependents(input);
        this.#refreshSpellSelectionState();
        // An Invocation with choices of its own shows them on the same screens.
        if (asked || this.#asks(input) || /^levelUp\.replaceInvocation\.remove$/.test(input.name) && this.#asks(root.querySelector('[name="levelUp.replaceInvocation.add"]'))) {
          this.#rememberForm();
          this.render({ force: true });
        }
      });
    });
    root.querySelectorAll("[data-spell-selection-control], [data-managed-selection-control], [data-prepare-control]").forEach(input => {
      input.addEventListener("change", () => {
        if (input.dataset.linked && !input.checked) this.#releaseCantrip(input.value);
        this.#refreshSpellSelectionState();
      });
    });
    root.querySelectorAll("[data-filter-target]").forEach(input => {
      input.addEventListener("input", event => this.#filterSpellOptions(event));
    });
    root.querySelectorAll('[name^="levelUp.replaceSpell."], [name^="levelUp.replaceCantrip."], [name^="levelUp.replaceMetamagic."], [name^="levelUp.featureReplace."], select[name^="levelUp.nativeChoice."], [name^="levelUp.featureOption."], [name="levelUp.land"], [name="levelUp.wildShapeForms"], [name^="levelUp.featureSpell."], [name^="levelUp.featureTarget."]').forEach(input => {
      input.addEventListener("change", () => {
        if (input.matches("[data-land-select]")) this.#refreshLandPreview(input.value);
        this.#clearInvalidCantripReplacementDependents(input);
        this.#refreshSpellSelectionState();
      });
    });
    bindSourceFeatChoices(root, () => this.#refreshSpellSelectionState());
    bindLevelUpSearch(root, this.listFilters);
    this.#bindChoices(root);
    this.#bindSpellCardDetails(root);
    if (root.querySelector("[data-spell-selection-root]") && this.choiceForm) {
      restoreForm(root, this.choiceForm);
      refreshSourceFeatChoices(root.querySelector("[data-spell-selection-root]"));
    }
    this.#refreshSpellSelectionState();
    refreshIconPickers(root);
    this.#refreshSummary();
    this.details.bind(root, this.screenKey);
  }

  /** The panel of this level follows what is marked, without another draw of the screen. */
  #refreshSummary() {
    drawChoices(this.element, levelChoices(this.element.querySelector(".cb-level-up-main"), this.savedChoices));
  }

  #asks(select) {
    return select?.selectedOptions?.[0]?.dataset.asks === "true";
  }

  #rememberForm() {
    if (this.element?.querySelector("[data-spell-selection-root]")) this.choiceForm = captureForm(this.element);
  }

  /** Remember what is marked before the screen changes. The next write takes it to the draft. */
  #saveForm() {
    this.#rememberForm();
    LevelUpDraftManager.stageState(this.draft, { choiceForm: [...this.choiceForm ?? []] });
  }

  /**
   * Behind the notice, one screen goes to the draft. The first write sends every choice of the screen together, and
   * marks the work as unfinished: after a lost connection, `LevelUpAdvancementService.recover` undoes what was half done.
   */
  #save(label, work) {
    return this.progress.run(label, async () => {
      await this.turn;
      await LevelUpDraftManager.setState(this.draft, { working: workMark("level") });
      try {
        return await work();
      } finally {
        if (LevelUpDraftManager.getState(this.draft).working) await LevelUpDraftManager.setState(this.draft, { working: null });
      }
    });
  }

  #filterSpellOptions(event) {
    const input = event.currentTarget;
    const target = this.element.querySelector(input.dataset.filterTarget);
    if (!target) return;
    const query = input.value.trim().toLowerCase();
    for (const card of target.querySelectorAll("[data-spell-option]")) {
      const search = String(card.dataset.search ?? card.textContent ?? "").toLowerCase();
      card.hidden = Boolean(query && !search.includes(query));
    }
    for (const group of target.querySelectorAll(".cb-source-group")) {
      group.hidden = ![...group.querySelectorAll("[data-spell-option]")].some(card => !card.hidden);
    }
  }

  #bindSpellCardDetails(root) {
    for (const card of root.querySelectorAll(".cb-spell-option, .cb-spell-choice-card")) {
      card.addEventListener("click", event => {
        if (event.target.closest("input, label, select, option, a, button")) return;
        const details = card.querySelector('[data-action="open-document"]');
        if (details && !details.disabled) details.click();
      });
    }
  }

  async #onAction(event) {
    event.preventDefault();
    const target = event.currentTarget;
    const action = target.dataset.action;
    const modalActions = new Set(["confirm-commit", "cancel-commit", "restart-after-failed-commit", "close-critical-commit"]);
    if (this.progress.active || (this.busy && !modalActions.has(action))) return;
    try {
      switch (action) {
        case "select-class":
          await this.progress.run(t("CB.LevelUp.OpeningClassProgression"), () => this.#selectExistingClass(target.dataset.itemId));
          break;
        case "preview-multiclass": {
          const { uuid } = target.dataset;
          const current = this.multiclassPreview?.uuid === uuid ? this.multiclassPreview.identity : null;
          // The card of the class that is already selected keeps its Warcraft identity.
          const identity = target.dataset.identity ?? current ?? "standard";
          const repeat = target.dataset.identity && current === identity;
          this.multiclassPreview = { uuid, identity: repeat ? "standard" : identity };
          await this.render({ force: true });
          break;
        }
        case "select-multiclass":
          await this.progress.run(t("CB.LevelUp.OpeningClassProgression"), () => this.#selectMulticlass(target.dataset.uuid));
          break;
        case "resolve-hp":
          await this.#resolveHitPoints(target.dataset.method);
          break;
        case "back-class":
          await this.progress.run(t("CB.Common.GoingBack"), () => LevelUpDraftManager.setState(this.draft, { step: "class" }));
          break;
        case "restart-class":
          await this.progress.run(t("CB.LevelUp.RestartingClassSelection"), () => this.#restartClassSelection());
          break;
        case "run-native":
          await this.#save(t("CB.LevelUp.SavingClassProgression"), () => this.#runNativeAdvancements());
          break;
        case "pick-option":
          await this.#inTurn(() => this.#pickOption(target.dataset.key, target.dataset.value));
          break;
        case "ability-point":
          await this.#inTurn(() => this.#abilityPoint(target.dataset.key, target.dataset.ability, Number(target.dataset.delta)));
          break;
        case "save-features":
          this.#saveForm();
          await this.#save(t("CB.Common.SavingClassFeatures"), () => this.#saveFeatures());
          break;
        case "go-step":
          this.#saveForm();
          await this.progress.run(t("CB.Common.GoingBack"), () => this.#goStep(target.dataset.step));
          break;
        case "open-subclass-source": {
          const subclass = target.dataset.uuid ? await fromUuid(target.dataset.uuid) : null;
          if (!subclass) throw new Error(t("CB.LevelUp.TheSelectedSubclassSourceCouldNot"));
          const app = new SourceFullDetailsApp(subclass, this);
          ModalStackService.renderChild(this, app, { force: true }, {
            label: t("CB.LevelUp.FullDetails", { subclassName: subclass.name }),
            message: t("CB.Common.CloseFullDetailsToReturnTo")
          });
          break;
        }
        case "save-additional":
          if (this.#askAboutOpenPlaces()) break;
          this.#saveForm();
          await this.#save(t("CB.Common.SavingSpells"), () => this.#saveSpells());
          break;
        case "keep-choosing":
          this.#hideOpenPlaces();
          this.element.querySelector("[data-open-places-allowed]:not(.complete)")?.scrollIntoView({ block: "start" });
          break;
        case "continue-open-places":
          if (this.element.querySelector('[data-action="save-additional"]')?.disabled) break;
          this.#saveForm();
          await this.#save(t("CB.Common.SavingSpells"), () => this.#saveSpells());
          break;
        case "commit":
          await this.#commit();
          break;
        case "confirm-commit":
          await this.#executeCommit();
          break;
        case "cancel-commit":
          if (!this.commitInProgress) {
            this.commitDialog = null;
            this.#releaseCommitDialog();
            this.render({ force: true });
          }
          break;
        case "restart-after-failed-commit":
          if (!this.commitInProgress) {
            this.commitDialog = null;
            this.#releaseCommitDialog();
            await this.progress.run(t("CB.LevelUp.RestartingClassSelection"), () => this.#restartClassSelection({ skipConfirmation: true }));
          }
          break;
        case "close-critical-commit":
          if (!this.commitInProgress) {
            this.commitDialog = null;
            this.#releaseCommitDialog();
            await this.close();
          }
          break;
        case "open-preview":
        case "open-document": {
          const uuid = target.dataset.uuid;
          if (!uuid) break;
          const document = await fromUuid(uuid);
          if (document?.sheet) ModalStackService.renderChild(this, document.sheet, true, {
            label: t("CB.Common.Details", { documentName: document.name ?? t("CB.Common.Document") })
          });
          break;
        }
        case "change-invocation-cantrip": {
          const { invocationId, uuid } = target.dataset;
          for (const [side, value] of [["remove", invocationId], ["add", uuid]]) {
            const select = this.element.querySelector(`[name="levelUp.replaceInvocation.${side}"]`);
            select.value = value;
            select.dispatchEvent(new Event("change", { bubbles: true }));
          }
          this.element.querySelector("[data-invocation-replacement]").scrollIntoView({ block: "nearest" });
          break;
        }
        case "toggle-spell-level": {
          const group = target.closest("[data-spell-level-group]");
          if (!group) break;
          setSpellLevelCollapsed(group, !group.classList.contains("collapsed"));
          break;
        }
      }
    } catch (error) {
      console.error(`${MODULE_ID} | Level Up action failed.`, error?.diagnostic ?? error);
      this.busy = false;
      if (error?.structuralLevelUp) {
        await this.#handleStructuralLevelUpError(error);
        return;
      }
      ui.notifications.error(t("CB.LevelUp.LevelUpFailed", { message: error.message }), { permanent: true });
      this.render({ force: true });
    }
  }

  async #selectExistingClass(itemId) {
    const state = LevelUpDraftManager.getState(this.draft);
    if (state.nativeComplete) throw new Error(t("CB.LevelUp.AskTheGMToResetThe"));
    const cls = this.draft.items.get(itemId);
    if (!cls || cls.type !== "class") throw new Error(t("CB.LevelUp.TheSelectedClassWasNotFound"));
    const level = Number(cls.system?.levels ?? 0);
    const lockedResult = HitPointAdvancementService.assertClassSelectionAllowed(this.actor, {
      selectedClassIdentifier: cls.system?.identifier,
      targetClassLevel: level + 1
    }, { allowRetarget: Boolean(state.restartClassSelection) });
    await LevelUpDraftManager.setState(this.draft, {
      step: "advancements",
      selectedClassId: cls.id,
      selectedClassSourceUuid: LevelUpService.classSourceUuid(cls),
      selectedClassIdentifier: cls.system?.identifier,
      selectedClassName: cls.name,
      multiclass: false,
      sourceClassLevel: level,
      targetClassLevel: level + 1,
      hpMethod: state.restartClassSelection ? null : (lockedResult ? "roll" : null),
      hpResult: state.restartClassSelection ? null : lockedResult,
      choiceAnswers: [],
      choicePlaces: [],
      choiceForm: [],
      menu: null,
      screen: null,
      pendingAdvancements: [],
      featuresApplied: false,
      spellsRecorded: false,
      nativeComplete: false,
      itemGrantIntegrity: { items: [], repairedItemIds: [] },
      itemGrantReconciliation: { items: [], repairedItemIds: [] },
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false
    });
    this.choiceForm = null;
  }

  async #selectMulticlass(uuid) {
    const state = LevelUpDraftManager.getState(this.draft);
    const settings = LevelUpService.settings();
    if (!settings.allowMulticlassing) throw new Error(t("CB.LevelUp.MulticlassingIsDisabledInCharacterBuilder"));
    if (state.nativeComplete) throw new Error(t("CB.LevelUp.AskTheGMToResetThe"));
    const option = this.registry.findOption(uuid);
    if (!option || option.type !== "class") throw new Error(t("CB.LevelUp.TheSelectedMulticlassIsUnavailableFrom"));
    if (this.draft.items.some(item => item.type === "class" && item.system?.identifier === option.identifier)) {
      throw new Error(t("CB.LevelUp.AlreadyExistsOnThisActorAdvance", { optionName: option.name }));
    }
    const prerequisite = LevelUpService.multiclassPrerequisite(this.draft, option);
    if (!prerequisite.qualified) throw new Error(prerequisite.message);
    const identity = this.multiclassPreview?.uuid === uuid ? this.multiclassPreview.identity : "standard";
    const variant = classVariants(option, this.registry).find(row => row.id === identity);
    if (identity !== "standard" && !variant) throw new Error(t("CB.LevelUp.TheSelectedWarcraftIdentityIsNo"));
    const lockedResult = HitPointAdvancementService.assertClassSelectionAllowed(this.actor, {
      selectedClassIdentifier: option.identifier,
      targetClassLevel: 1
    }, { allowRetarget: Boolean(state.restartClassSelection) });
    await LevelUpDraftManager.setState(this.draft, {
      step: "advancements",
      selectedClassId: null,
      selectedClassSourceUuid: option.uuid,
      selectedClassIdentifier: option.identifier,
      selectedClassName: variant?.name ?? option.name,
      selectedWarcraftIdentity: identity,
      multiclass: true,
      sourceClassLevel: 0,
      targetClassLevel: 1,
      hpMethod: state.restartClassSelection ? null : (lockedResult ? "roll" : null),
      hpResult: state.restartClassSelection ? null : lockedResult,
      choiceAnswers: [],
      choicePlaces: [],
      choiceForm: [],
      menu: null,
      screen: null,
      pendingAdvancements: [],
      featuresApplied: false,
      spellsRecorded: false,
      nativeComplete: false,
      itemGrantIntegrity: { items: [], repairedItemIds: [] },
      itemGrantReconciliation: { items: [], repairedItemIds: [] },
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false
    });
    this.choiceForm = null;
  }

  /** Written at once, not on Continue: leaving the game must not give another roll. */
  async #resolveHitPoints(method) {
    if (!connected()) return ui.notifications.warn(offline());
    this.busy = true;
    this.render({ force: true });
    await HitPointAdvancementService.resolve(this.draft, this.registry, method);
    this.busy = false;
    this.render({ force: true });
  }

  /** A service tells how far the work is. */
  #onStep = (percent, detail) => this.progress.step(percent, detail);

  async #runNativeAdvancements() {
    const current = LevelUpDraftManager.getState(this.draft);
    const identity = current.multiclass ? current.selectedWarcraftIdentity : this.element.querySelector('[name="warcraftIdentity"]:checked')?.value;
    this.busy = true;
    const reading = await this.choiceReader.progression(this.draft, this.registry, current, this.#identity(current)).catch(() => null);
    if (reading) assertAnswered(reading);
    const result = await LevelUpAdvancementService.apply(this.draft, this.registry, identity, { onStep: this.#onStep });
    this.progress.step(65, t("CB.LevelUp.ReadingTheNextChoices"));
    if (result.completed) await this.#advance();
    this.busy = false;
  }

  /** After Class Progression: open the first screen that this level has, or Review. */
  async #advance() {
    let state = LevelUpDraftManager.getState(this.draft);
    let found = await this.#screensOf(state, await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry));
    if (state.pendingAdvancements?.length && !found.questions.length) {
      await LevelUpAdvancementService.applyFeatures(this.draft, this.registry);
      state = LevelUpDraftManager.getState(this.draft);
      found = await this.#screensOf(state, await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry));
    }
    const { screens } = found;
    await LevelUpDraftManager.setState(this.draft, { menu: screens, screen: screens.features ? "features" : screens.spells ? "spells" : null });
    if (screens.features || screens.spells) return;
    if (!await LevelUpRulesService.autoCompleteIfEmpty(this.actor, this.draft, this.registry)) {
      // Nothing to choose: the same checks run, and Review comes next.
      await LevelUpRulesService.apply(this.actor, this.draft, this.registry, formSource(null));
    }
  }

  /** The questions of one screen have their answers. */
  async #assertAnswered(spells) {
    const state = LevelUpDraftManager.getState(this.draft);
    const rules = await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry);
    const questions = await this.#pendingQuestions(state, rules);
    assertAnswered({ questions: questions.filter(question => spells || !isSpellQuestion(question)) });
  }

  async #saveFeatures() {
    this.busy = true;
    await this.#assertAnswered(false);
    const later = await this.choiceReader.later(this.draft, this.registry, LevelUpDraftManager.getState(this.draft));
    const result = await LevelUpAdvancementService.applyFeatures(this.draft, this.registry, { later, onStep: this.#onStep });
    if (result.completed) {
      this.progress.step(65, t("CB.LevelUp.ReadingTheNextChoices"));
      const state = LevelUpDraftManager.getState(this.draft);
      const { screens } = await this.#screensOf(state, await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry));
      await LevelUpDraftManager.setState(this.draft, { menu: { features: true, spells: screens.spells }, screen: screens.spells ? "spells" : "features" });
      if (!screens.spells) await this.#applyRules("features");
    }
    this.busy = false;
  }

  async #saveSpells() {
    this.busy = true;
    await this.#assertAnswered(true);
    await this.#applyRules("spells");
    this.busy = false;
  }

  /** The last part of the choices goes to the draft as a whole, or the screen stays as it was. */
  async #applyRules(screen) {
    await LevelUpAdvancementService.recordSpells(this.draft);
    try {
      const { completed } = await LevelUpAdvancementService.applyFeatures(this.draft, this.registry, { onStep: this.#onStep });
      if (!completed) throw new Error(t("CB.LevelUp.DD5eDidNotFinishThe"));
      this.progress.step(65, t("CB.LevelUp.ApplyingTheChoicesOfThisLevel"));
      await LevelUpRulesService.apply(this.actor, this.draft, this.registry, formSource(this.choiceForm));
      if (LevelUpDraftManager.getState(this.draft).step === "review") ui.notifications.info(t("CB.LevelUp.TheChoicesOfThisLevelAre"));
    } catch (error) {
      await LevelUpAdvancementService.reopen(this.draft, screen);
      this.choiceReader.clear();
      throw error;
    }
  }

  async #goStep(step) {
    if (step === "class") {
      await LevelUpDraftManager.setState(this.draft, { step });
      return;
    }
    this.busy = true;
    this.progress.step(30, t("CB.LevelUp.RestoringTheDraft"));
    await LevelUpAdvancementService.reopen(this.draft, step === "advancements" ? "progression" : step);
    this.choiceReader.clear();
    this.busy = false;
  }

  /** Places that the player may leave empty: the class can fill them after a Long Rest. */
  #openPlaces() {
    return [...this.element.querySelectorAll("[data-open-places-allowed]")]
      .reduce((sum, section) => sum + Number(section.dataset.openPlaces ?? 0), 0);
  }

  #hideOpenPlaces() {
    const notice = this.element.querySelector("[data-open-places]");
    if (notice) notice.hidden = true;
  }

  /** Says in the screen itself that more spells can be prepared. True while the player has to answer. */
  #askAboutOpenPlaces() {
    const notice = this.element.querySelector("[data-open-places]");
    const count = this.#openPlaces();
    if (!notice || !count) return false;
    notice.querySelector("[data-open-places-text]").textContent = tn("CB.LevelUp.YouCanStillPrepare", count, { count });
    notice.hidden = false;
    notice.querySelector("button")?.focus({ preventScroll: true });
    return true;
  }

  /** The Wizard prepares from the book, and a spell enters this list once it is picked for the book above. */
  #refreshPreparation(selectionRoot, added, bonusOwner) {
    const section = selectionRoot.querySelector("[data-spell-preparation-section]");
    if (!section) return true;
    for (const option of section.querySelectorAll("[data-preparation-option][data-pending]")) {
      const control = option.querySelector("[data-prepare-control]");
      option.hidden = !added.has(control.value);
      if (option.hidden) control.checked = false;
    }
    for (const group of section.querySelectorAll("[data-preparation-group]")) {
      // The search of the list uses `hidden`, so an empty group has its own class.
      group.classList.toggle("cb-preparation-empty", !group.querySelector("[data-preparation-option]:not([hidden])"));
    }
    const bonus = bonusOwner && section.dataset.bonusOwner === bonusOwner ? Number(section.dataset.bonusCount ?? 0) : 0;
    const controls = [...section.querySelectorAll("[data-prepare-control]")];
    const visible = controls.filter(control => !control.closest("[data-preparation-option]").hidden);
    const expected = Number(section.dataset.required ?? 0) + bonus;
    const selected = controls.filter(control => control.checked).length;
    for (const control of controls) control.disabled = !control.checked && selected >= expected;
    section.querySelectorAll("[data-selection-count]").forEach(node => { node.textContent = `${selected} / ${expected}`; });
    section.dataset.openPlaces = Math.max(0, Math.min(expected, visible.length) - selected);
    section.classList.toggle("complete", selected === expected);
    section.classList.toggle("invalid", selected > expected);
    return selected <= expected;
  }

  async #commit() {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      return;
    }
    const state = LevelUpDraftManager.getState(this.draft);
    try {
      if (state.additionalComplete && state.commitReady) {
        await LevelUpFeatureService.restoreDraftSpellChoices(this.draft, state);
      }
      await AdvancementCompletionGateService.assertComplete(this.draft, {
        registry: this.registry,
        baselineActor: this.actor,
        context: t("CB.Common.LevelUp")
      });
    } catch (error) {
      console.warn(`${MODULE_ID} | Level Up completeness gate blocked finalization.`, error);
      return ui.notifications.error(error.message, { permanent: true });
    }
    // A repeated click before confirmation intentionally replaces the pending
    // confirmation with a fresh singleton state. It can never touch an active
    // commit because commitInProgress is set synchronously on confirmation.
    this.commitDialog = {
      open: true,
      mode: "confirmation",
      title: t("CB.LevelUp.CommitLevelUp"),
      targetLevel: state.targetCharacterLevel,
      actorName: this.actor.name,
      percent: 0,
      stage: t("CB.LevelUp.ReadyToCommit"),
      detail: t("CB.LevelUp.TheLiveActorHasNotBeen")
    };
    this.#protectCommitDialog();
    this.render({ force: true });
  }

  async #executeCommit() {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      return;
    }
    // Guard before the first await.
    this.commitInProgress = true;
    this.busy = true;
    this.#protectCommitDialog();
    this.commitTransactionToken = foundry.utils.randomID?.(24) ?? crypto.randomUUID();
    this.commitDialog = {
      ...(this.commitDialog ?? {}),
      open: true,
      mode: "progress",
      title: t("CB.LevelUp.ApplyingLevelUp"),
      percent: 1,
      stage: t("CB.Common.Starting"),
      detail: t("CB.LevelUp.PreparingTheProtectedLevelUpTransaction")
    };
    this.render({ force: true });

    try {
      const result = await LevelUpCommitService.commit(this.actor, this.draft, {
        transactionToken: this.commitTransactionToken,
        onProgress: payload => this.#updateCommitProgress(payload),
        registry: this.registry
      });
      this.commitDialog = {
        ...this.commitDialog,
        mode: "success",
        title: t("CB.LevelUp.LevelUpComplete"),
        percent: 100,
        stage: t("CB.Common.Complete"),
        detail: t("CB.LevelUp.ReachedCharacterLevel", { actorName: this.actor.name, targetCharacterLevel: result.history.targetCharacterLevel })
      };
      // The Milestone grant is intentionally consumed by the completed commit.
      // Do not force a full ApplicationV2 render here: _prepareContext would
      // correctly reject the now-consumed grant and turn a successful commit
      // into a false post-commit eligibility error. Update only the already
      // rendered protected-transaction dialog, then close normally.
      this.#renderCommitSuccessState();
      ui.notifications.info(t("CB.LevelUp.ReachedLevel", { actorName: this.actor.name, targetCharacterLevel: result.history.targetCharacterLevel }));
      await new Promise(resolve => setTimeout(resolve, 700));
      this.draft = null;
      this.commitInProgress = false;
      this.busy = false;
      this.commitTransactionToken = null;
      this.commitDialog = null;
      this.#releaseCommitDialog();
      this.#end();
      await super.close();
      try {
        const sheet = this.actor.sheet;
        if (sheet) {
          await sheet.render({ force: true });
          await sheet.maximize?.();
          sheet.bringToFront?.();
        }
      } catch (sheetError) {
        console.warn(`${MODULE_ID} | Level Up completed, but the character sheet could not be restored.`, sheetError);
      }
    } catch (error) {
      console.error(`${MODULE_ID} | Protected Level Up commit failed.`, error);
      this.commitInProgress = false;
      this.busy = false;
      this.commitTransactionToken = null;
      const critical = Boolean(error?.criticalRollback);
      this.commitDialog = {
        ...(this.commitDialog ?? {}),
        open: true,
        mode: critical ? "critical" : "error",
        title: critical ? t("CB.Common.CriticalRollbackFailure") : t("CB.LevelUp.LevelUpNotApplied"),
        percent: 100,
        stage: critical ? t("CB.Common.GMInterventionRequired") : t("CB.Common.ActorRestored"),
        detail: critical
          ? t("CB.Common.TheActorCouldNotBeVerified")
          : t("CB.LevelUp.TheLevelUpFailedAndThe"),
        error: error.message
      };
      ui.notifications.error(error.message, { permanent: true });
      if (critical || this.actor.getFlag(MODULE_ID,"commitSafetyLock")) {
        await this.close();
        return;
      }
      await this.render({ force: true });
    }
  }

  #updateCommitProgress(payload) {
    if (!this.commitDialog) return;
    this.commitDialog = {
      ...this.commitDialog,
      percent: Math.max(0, Math.min(100, Number(payload.percent ?? this.commitDialog.percent ?? 0))),
      stage: payload.stage ?? this.commitDialog.stage,
      detail: payload.detail ?? this.commitDialog.detail
    };
    const root = this.element;
    const fill = root?.querySelector?.("[data-commit-progress-fill]");
    const value = root?.querySelector?.("[data-commit-progress-value]");
    const stage = root?.querySelector?.("[data-commit-progress-stage]");
    const detail = root?.querySelector?.("[data-commit-progress-detail]");
    if (fill) fill.style.width = `${this.commitDialog.percent}%`;
    if (value) value.textContent = `${Math.round(this.commitDialog.percent)}%`;
    if (stage) stage.textContent = this.commitDialog.stage;
    if (detail) detail.textContent = this.commitDialog.detail;
  }

  #renderCommitSuccessState() {
    const root = this.element;
    if (!root || !this.commitDialog) return;
    const dialog = root.querySelector?.(".cb-commit-transaction-dialog");
    if (dialog) {
      dialog.classList.remove("progress", "confirmation", "error", "critical");
      dialog.classList.add("success");
    }
    const title = root.querySelector?.("#cb-commit-title");
    if (title) title.textContent = this.commitDialog.title;
    const icon = root.querySelector?.(".cb-commit-state-icon");
    if (icon) {
      icon.className = "fa-solid fa-circle-check cb-commit-state-icon success";
      icon.setAttribute("aria-hidden", "true");
    }
    const track = root.querySelector?.(".cb-commit-progress-track");
    track?.setAttribute?.("aria-valuenow", "100");
    this.#updateCommitProgress({
      percent: 100,
      stage: this.commitDialog.stage,
      detail: this.commitDialog.detail
    });
  }

  #protectCommitDialog() {
    if (this.commitModalToken) {
      ModalStackService.refresh({ focus: true });
      return this.commitModalToken;
    }
    this.commitModalToken = ModalStackService.beginRoot(this, {
      label: t("CB.LevelUp.LevelUpCommit"),
      message: t("CB.LevelUp.CompleteOrCancelTheLevelUp")
    });
    // The stack has just put the window above the others, and at full size it only moves when it is told to.
    this.stage.raise();
    return this.commitModalToken;
  }

  #releaseCommitDialog() {
    if (!this.commitModalToken) return;
    ModalStackService.end(this.commitModalToken, { closeDescendants: true, restoreFocus: true });
    this.commitModalToken = null;
  }

  #focusCommitDialog() {
    const dialog = this.element?.querySelector?.(".cb-commit-transaction-dialog");
    dialog?.focus?.();
    dialog?.animate?.([
      { transform: "scale(1)" },
      { transform: "scale(1.015)" },
      { transform: "scale(1)" }
    ], { duration: 180 });
  }

  async #restartClassSelection({ skipConfirmation = false } = {}) {
    const lock = HitPointAdvancementService.lockedRoll(this.actor);
    const confirmed = skipConfirmation || await this.progress.pause(() => this.#confirm({
      title: t("CB.LevelUp.RestartClassSelection"),
      content: lock
        ? `<p>${t("CB.LevelUp.DiscardTheCurrentClassMulticlassAnd")}</p><p>${t("CB.LevelUp.TheLockedHitDieResultOn", { raw: foundry.utils.escapeHTML(String(lock.result?.raw ?? "—")), denomination: foundry.utils.escapeHTML(lock.result?.denomination ?? lock.denomination ?? t("CB.Common.HitDie")) })}</p>`
        : `<p>${t("CB.LevelUp.DiscardTheCurrentClassMulticlassAndAll")}</p>`,
      yes: t("CB.LevelUp.RestartClassSelection")
    }));
    if (!confirmed) return;
    this.busy = true;
    this.draft = await LevelUpDraftManager.restartClassSelection(this.actor);
    this.multiclassPreview = null;
    this.warcraftPicks.clear();
    this.busy = false;
    ui.notifications.info(lock
      ? t("CB.LevelUp.ClassSelectionRestartedTheLockedHit")
      : t("CB.LevelUp.ClassSelectionRestarted"));
  }

  /** While a screen changes, the window draws once, when the next screen is ready. */
  render(options = {}) {
    if (this.progress.holdsRender || needsReload()) return Promise.resolve(this);
    return this.hold.draw(() => super.render(options), { now: this.progress.active || this.busy || Boolean(this.commitDialog) });
  }

  async _renderHTML(context, options) {
    const parts = await super._renderHTML(context, options);
    await this.hold.ready();
    return parts;
  }

  async close(options = {}) {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      ui.notifications.warn(t("CB.LevelUp.TheLevelUpCommitIsIn"));
      return this;
    }
    this.#releaseCommitDialog();
    await this.#keepChoices();
    this.#end();
    return super.close(options);
  }

  /** The window goes away: nothing of it stays on the page, and the sheet can open a new one. */
  #end() {
    this.hold.end();
    this.details.end();
    this.stage.end();
    const { uuid } = this.actor;
    if (LevelUpApp.#instances.get(uuid) === this) LevelUpApp.#instances.delete(uuid);
  }

  /** Closing the window keeps what is marked. Without a connection, the draft stays at its last confirmed point. */
  async #keepChoices() {
    if (!this.draft || this.progress.active || !connected() || !game.actors.get(this.draft.id)) return;
    this.#rememberForm();
    const { choiceForm, step } = LevelUpDraftManager.getState(this.draft);
    const form = [...this.choiceForm ?? []];
    if (step === "choices" && JSON.stringify(form) !== JSON.stringify(choiceForm ?? [])) LevelUpDraftManager.stageState(this.draft, { choiceForm: form });
    if (!LevelUpDraftManager.hasPendingState(this.draft)) return;
    try {
      await LevelUpDraftManager.setState(this.draft, {});
    } catch (error) {
      console.error(`${MODULE_ID} | The open choices could not be saved.`, error);
      ui.notifications.warn(t("CB.LevelUp.TheChoicesOfThisScreenCould"));
    }
  }

  /** The connection dropped in the middle of a save. */
  async connectionLost() {
    this.#releaseCommitDialog();
    this.#end();
    await super.close();
  }

  #reviewContext(state) {
    const sourceIds = new Set(this.actor.items.map(item => item.id));
    const draftIds = new Set(this.draft.items.map(item => item.id));
    const added = this.draft.items
      .filter(item => !sourceIds.has(item.id))
      .map(item => ({
        id: item.id,
        uuid: item.uuid,
        name: item.name,
        img: item.img,
        type: item.type
      }));
    const removed = this.actor.items
      .filter(item => !draftIds.has(item.id))
      .map(item => ({ id: item.id, uuid: item.uuid, name: item.name, img: item.img, type: item.type }));
    const selectedClass = this.draft.items.get(state.selectedClassId)
      ?? this.draft.items.find(item => item.type === "class" && item.system?.identifier === state.selectedClassIdentifier);
    const cantripAugmentChanges = this.#cantripAugmentChanges();
    const retiredSpellBenefits = this.#retiredSpellBenefitChanges();
    const alwaysPreparedChanges = foundry.utils.deepClone(
      state.alwaysPreparedSpellReconciliation?.items ?? []
    );
    return {
      sourceCharacterLevel: state.sourceCharacterLevel,
      targetCharacterLevel: state.targetCharacterLevel,
      className: state.selectedClassName,
      sourceClassLevel: state.sourceClassLevel,
      targetClassLevel: state.targetClassLevel,
      multiclass: Boolean(state.multiclass),
      hpSummary: HitPointAdvancementService.summary(state.hpResult),
      classItem: selectedClass ? {
        id: selectedClass.id,
        name: selectedClass.name,
        img: selectedClass.img,
        badges: badgesToShow(AdvancementChoiceAnnotationService.getBadges(selectedClass))
      } : null,
      added,
      removed,
      addedCount: added.length,
      removedCount: removed.length,
      retiredSpellBenefits,
      cantripAugmentChanges,
      readiedSpells: LevelUpRulesService.readiedSpells(this.actor, this.draft),
      alwaysPreparedChanges,
      alwaysPreparedChangeCount: alwaysPreparedChanges.length
    };
  }


  #retiredSpellBenefitChanges() {
    const removed = [];
    const freeActivities = item => Object.values(item.toObject().system?.activities ?? {})
      .filter(activity => activity?.type === "forward"
        && (activity.consumption?.targets ?? []).some(target => target?.type === "itemUses"));
    for (const prior of this.actor.items.filter(item => item.type === "spell")) {
      const current = this.draft.items.get(prior.id);
      if (!current || current.type !== "spell") continue;
      const before = prior.toObject().system ?? {};
      const after = current.toObject().system ?? {};
      const removedForward = Math.max(0, freeActivities(prior).length - freeActivities(current).length);
      // Only describe this as a grant retirement when the original Item has
      // an identified grant receipt. Other routine spell edits should not
      // appear under the grant-benefit review heading.
      const hasGrant = Boolean(prior.getFlag(MODULE_ID, "alwaysPreparedReconciliation")
        || prior.getFlag(MODULE_ID, "mergedItemGrants")?.length);
      if (!hasGrant) continue;
      const oldMax = String(before.uses?.max ?? "");
      const newMax = String(after.uses?.max ?? "");
      const oldRecovery = JSON.stringify(before.uses?.recovery ?? []);
      const newRecovery = JSON.stringify(after.uses?.recovery ?? []);
      if (!removedForward && oldMax === newMax && oldRecovery === newRecovery) continue;
      const details = [];
      if (removedForward) details.push(tn("CB.LevelUp.FreeCastActivitiesRetired", removedForward, { removedForward }));
      if (oldMax !== newMax || oldRecovery !== newRecovery) details.push(t("CB.LevelUp.GrantSpecificUsesRecoveryRemovedOr"));
      removed.push({ id: prior.id, name: prior.name, img: current.img, detail: details.join("; ") });
    }
    return removed;
  }

  #cantripAugmentChanges() {
    const source = this.#collectCantripAugments(this.actor);
    const draft = this.#collectCantripAugments(this.draft);
    const changes = [];
    const handledSource = new Set();
    const handledDraft = new Set();

    // An Invocation that is left without a cantrip says so, in place of a plain "Removed".
    const withoutTarget = new Map(this.draft.items
      .filter(item => item.type === "feat" && AdvancementChoiceAnnotationService.invocationTarget(this.draft, item)?.missing)
      .map(item => [item.id, item]));
    for (const item of withoutTarget.values()) {
      changes.push({
        change: t("CB.LevelUp.NoTarget"),
        name: item.name,
        img: item.img,
        invocation: t("CB.LevelUp.ItImprovesNoCantripNow"),
        detail: t("CB.LevelUp.GoBackToChooseOneOr")
      });
    }

    const sourceByInvocation = new Map();
    const draftByInvocation = new Map();
    for (const row of source.values()) sourceByInvocation.set(row.invocationKey, row);
    for (const row of draft.values()) draftByInvocation.set(row.invocationKey, row);

    for (const [key, before] of sourceByInvocation) {
      const after = draftByInvocation.get(key);
      if (!after || before.cantripKey === after.cantripKey) continue;
      changes.push({
        change: t("CB.LevelUp.Changed"),
        name: after.cantripName,
        img: after.cantripImg,
        invocation: after.invocationName,
        detail: `${before.cantripName} → ${after.cantripName}`
      });
      handledSource.add(before.pairKey);
      handledDraft.add(after.pairKey);
    }

    for (const [pairKey, row] of draft) {
      if (source.has(pairKey) || handledDraft.has(pairKey)) continue;
      changes.push({
        change: t("CB.LevelUp.Added"),
        name: row.cantripName,
        img: row.cantripImg,
        invocation: row.invocationName,
        detail: t("CB.LevelUp.AddedTo", { invocationName: row.invocationName, cantripName: row.cantripName })
      });
    }
    for (const [pairKey, row] of source) {
      if (draft.has(pairKey) || handledSource.has(pairKey) || withoutTarget.has(row.invocationKey)) continue;
      changes.push({
        change: t("CB.LevelUp.Removed"),
        name: row.cantripName,
        img: row.cantripImg,
        invocation: row.invocationName,
        detail: t("CB.LevelUp.RemovedFrom", { invocationName: row.invocationName, cantripName: row.cantripName })
      });
    }
    return changes.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  }

  #collectCantripAugments(actor) {
    const rows = new Map();
    for (const cantrip of actor.items.filter(item => item.type === "spell" && Number(item.system?.level ?? 0) === 0)) {
      for (const augment of cantrip.getFlag(MODULE_ID, "eldritchInvocationAugments") ?? []) {
        const invocationKey = String(augment.invocationItemId ?? augment.instanceId ?? augment.sourceUuid ?? augment.identifier ?? augment.name);
        const pairKey = `${cantrip.id}::${invocationKey}`;
        rows.set(pairKey, {
          pairKey,
          invocationKey,
          cantripKey: cantrip.id,
          cantripName: cantrip.name,
          cantripImg: cantrip.img,
          invocationName: augment.name ?? augment.identifier ?? t("CB.LevelUp.EldritchInvocation")
        });
      }
    }
    return rows;
  }

  #refreshLandPreview(selectedLand) {
    const section = this.element.querySelector("[data-land-selection]");
    if (!section) return;
    const value = String(selectedLand ?? "");
    const empty = section.querySelector("[data-land-preview-empty]");
    if (empty) empty.hidden = Boolean(value);
    for (const preview of section.querySelectorAll("[data-land-preview]")) {
      preview.hidden = preview.dataset.landPreview !== value;
    }
  }

  #clearInvalidCantripReplacementDependents(changedInput) {
    if (!changedInput.matches('[name^="levelUp.replaceCantrip."]')) return;
    const section = changedInput.closest("[data-optional-pair]");
    if (!section) return;
    const remove = section.querySelector('[name="levelUp.replaceCantrip.remove"]');
    const add = section.querySelector('[name="levelUp.replaceCantrip.add"]');
    if (changedInput === remove && !remove?.value && add) add.value = "";
  }

  #clearInvalidInvocationDependents(changedInput) {
    const replacement = changedInput.closest("[data-invocation-replacement]");
    if (replacement) {
      const remove = replacement.querySelector('[name="levelUp.replaceInvocation.remove"]');
      const add = replacement.querySelector('[name="levelUp.replaceInvocation.add"]');
      const target = this.element.querySelector('[name="levelUp.replaceInvocation.target"]');
      if (changedInput === remove && !remove?.value) {
        if (add) add.value = "";
        if (target) target.value = "";
      }
      if (changedInput === add) {
        const requiresTarget = add.selectedOptions?.[0]?.dataset?.targetCantrip === "true";
        if (!add.value || !requiresTarget) {
          if (target) target.value = "";
        }
      }
    }

    const slot = changedInput.closest("[data-invocation-slot]");
    if (slot && changedInput.matches("select[data-invocation-select]")) {
      const target = this.#targetRow(slot)?.querySelector("select");
      const requiresTarget = changedInput.selectedOptions?.[0]?.dataset?.targetCantrip === "true";
      if (!changedInput.value || !requiresTarget) {
        if (target) target.value = "";
      }
    }
  }

  /** The field of the cantrip that an Invocation improves. */
  #targetRow(container) {
    const slot = container?.matches("[data-invocation-replacement]") ? "replacement" : container?.dataset.invocationSlot;
    return this.element.querySelector(`[data-invocation-target-row="${slot}"]`);
  }

  #refreshInvocationSelectionState() {
    const root = this.element;
    const selectionRoot = root.querySelector("[data-spell-selection-root]");
    const section = root.querySelector("[data-invocation-selection-section]");
    const targetClassLevel = Number(section?.dataset.targetClassLevel
      ?? selectionRoot?.dataset.invocationTargetClassLevel
      ?? 0);
    const replacement = root.querySelector("[data-invocation-replacement]");
    if (!section && !replacement) return;
    const remove = replacement?.querySelector('select[name="levelUp.replaceInvocation.remove"]');
    if (remove?.selectedOptions?.[0]?.disabled) remove.value = "";
    const excluded = new Set(String(remove?.selectedOptions?.[0]?.dataset.excludedItemIds ?? "").split("|"));
    const available = this.#projectedItemPrerequisites(selectionRoot, excluded);
    const slots = section ? [...section.querySelectorAll("[data-invocation-slot]")] : [];
    const controls = slots.map(slot => ({
      container: slot,
      select: slot.querySelector("[data-invocation-select]")
    }));
    if (replacement && remove?.value) controls.push({
      container: replacement,
      select: replacement.querySelector('[name="levelUp.replaceInvocation.add"]')
    });
    const splitKeys = value => String(value ?? "").split("|").filter(Boolean);
    const selected = controls.map(({ select }) => select?.selectedOptions?.[0]).filter(option => option?.value);
    for (const { container, select } of controls) {
      if (!select) continue;
      const current = select.selectedOptions?.[0];
      const others = selected.filter(option => option !== current);
      const { prerequisites: projected } = orderItemPrerequisites(
        others.filter(option => Number(option.dataset.minimumLevel ?? 0) <= targetClassLevel
          && option.dataset.alreadyKnown !== "true").map(option => ({
          requires: splitKeys(option.dataset.prerequisites),
          provides: splitKeys(option.dataset.prerequisiteKeys)
        })),
        available
      );
      for (const option of [...select.options].slice(1)) {
        const minimumLevel = Number(option.dataset.minimumLevel ?? 0);
        const prerequisites = splitKeys(option.dataset.prerequisites);
        const duplicate = option.dataset.repeatable !== "true" && others.some(other => other.value === option.value);
        const reason = minimumLevel > targetClassLevel ? t("CB.Common.RequiresWarlockLevel", { minimumLevel })
          : !meetsItemPrerequisites(prerequisites, projected) ? t("CB.Common.Requires", { prerequisiteLabels: option.dataset.prerequisiteLabels })
          : option.dataset.alreadyKnown === "true" ? t("CB.Common.AlreadyKnown")
          : duplicate ? t("CB.Common.AlreadySelected") : "";
        option.disabled = Boolean(reason);
        option.textContent = `${option.dataset.baseLabel}${reason ? ` — ${reason}` : ""}`;
      }
      this.#refreshInvocationSlot(container, current);
    }
    if (replacement && !remove?.value) {
      const select = replacement.querySelector('[name="levelUp.replaceInvocation.add"]');
      if (select) {
        select.value = "";
        select.disabled = true;
      }
      this.#refreshInvocationSlot(replacement, null);
    } else if (replacement) {
      const select = replacement.querySelector('[name="levelUp.replaceInvocation.add"]');
      if (select) select.disabled = false;
    }

    this.#refreshInvocationDetailCards();
  }

  #projectedItemPrerequisites(root, excluded) {
    for (const field of ["replaceSpell", "replaceCantrip"]) {
      const id = root.querySelector(`[name="levelUp.${field}.remove"]`)?.value;
      if (id) excluded.add(id);
    }
    const owned = JSON.parse(root.dataset.prerequisiteItems || "[]");
    const available = new Set(owned.filter(item => !excluded.has(item.id)).flatMap(item => item.keys));
    for (const control of root.querySelectorAll(
      '[data-spell-selection-control]:checked, [name="levelUp.replaceSpell.add"], [name="levelUp.replaceCantrip.add"]'
    )) {
      if (control.disabled) continue;
      for (const key of itemPrerequisiteKeys({ type: "spell", identifier: control.value })) available.add(key);
    }
    return available;
  }

  #refreshInvocationSlot(container, selectedOption) {
    const requiresTarget = selectedOption?.dataset?.targetCantrip === "true";
    const targetRow = this.#targetRow(container);
    if (targetRow) {
      targetRow.hidden = !requiresTarget;
      targetRow.querySelector("[data-invocation-target-name]").textContent = selectedOption?.dataset?.name ?? "";
      targetRow.querySelector("[data-invocation-target-img]").src = selectedOption?.dataset?.img ?? "icons/svg/book.svg";
      const target = targetRow.querySelector("select");
      if (target) {
        target.required = requiresTarget;
        if (!requiresTarget) target.value = "";
      }
    }
    const card = container.querySelector("[data-invocation-detail]");
    if (!card) return;
    const placeholder = card.querySelector("[data-invocation-detail-placeholder]");
    const content = card.querySelector("[data-invocation-detail-content]");
    if (!selectedOption?.value) {
      card.disabled = true;
      card.dataset.uuid = "";
      placeholder?.removeAttribute("hidden");
      content?.setAttribute("hidden", "");
      return;
    }
    card.disabled = false;
    card.dataset.uuid = selectedOption.value;
    placeholder?.setAttribute("hidden", "");
    content?.removeAttribute("hidden");
    const img = card.querySelector("img");
    if (img) img.src = selectedOption.dataset.img ?? "icons/svg/book.svg";
    const name = card.querySelector("[data-invocation-detail-name]");
    if (name) name.textContent = selectedOption.dataset.name ?? selectedOption.textContent;
    const meta = card.querySelector("[data-invocation-detail-meta]");
    if (meta) meta.textContent = selectedOption.dataset.detailMeta ?? t("CB.LevelUp.EldritchInvocation");
  }

  #refreshInvocationDetailCards() {
    for (const card of this.element.querySelectorAll("[data-invocation-detail]")) {
      const container = card.closest("[data-invocation-slot], [data-invocation-replacement]");
      const select = container?.querySelector("select[data-invocation-select], select[name=\"levelUp.replaceInvocation.add\"]");
      this.#refreshInvocationSlot(container, select?.selectedOptions?.[0]);
    }
  }

  #refreshCantripReplacementProjection() {
    const root = this.element;
    const addSelect = root.querySelector('[name="levelUp.replaceCantrip.add"]');
    if (!addSelect) return;
    const removeInvocationId = String(root.querySelector('[name="levelUp.replaceInvocation.remove"]')?.value ?? "");
    const removeCantripId = String(root.querySelector('[name="levelUp.replaceCantrip.remove"]')?.value ?? "");
    const selectedCantrips = new Set(
      [...root.querySelectorAll('input[name="levelUp.cantrips"][data-spell-identifier]:checked')]
        .map(input => input.dataset.spellIdentifier)
        .filter(Boolean)
    );
    const current = addSelect.value;
    let currentValid = !current;
    for (const option of [...addSelect.options].slice(1)) {
      const identifier = option.value;
      const staticDisabled = option.dataset.staticDisabled === "true";
      const projectableOwnership = option.dataset.projectableOwnership === "true";
      const acquisitions = WarlockProjectedCantripService.parseAcquisitions(option.dataset.acquisitionBindings ?? "");
      const projectedAvailable = WarlockProjectedCantripService.replacementAvailable({
        acquisitions: projectableOwnership ? acquisitions : [],
        staticDisabled
      }, {
        removeInvocationId,
        removeCantripId
      });
      const duplicateSelection = selectedCantrips.has(identifier);
      const eligible = projectedAvailable && !duplicateSelection;
      const baseLabel = option.dataset.baseLabel ?? option.textContent;
      let reason = "";
      if (duplicateSelection) reason = t("CB.Common.AlreadySelectedAsANewCantrip");
      else if (!projectedAvailable) {
        reason = option.dataset.disabledReason
          || (projectableOwnership
            ? t("CB.LevelUp.AlreadyKnownThroughAnAcquisitionThat")
            : t("CB.LevelUp.ThisCantripIsNotEligibleFor"));
      }
      option.disabled = !eligible;
      option.textContent = reason ? `${baseLabel} — ${reason}` : baseLabel;
      if (identifier === current && eligible) currentValid = true;
    }
    if (current && !currentValid) addSelect.value = "";
  }

  /** Every way to have a cantrip at the end of this Level Up, as the two screens stand now. */
  #cantripSources() {
    const value = name => String(this.element.querySelector(`[name="${name}"]`)?.value ?? "");
    const boxes = new Map([...this.element.querySelectorAll('input[name="levelUp.cantrips"][data-spell-identifier]')].map(input => [input.value, input]));
    const section = [...boxes.values()][0]?.closest("[data-spell-selection-section]");
    return { boxes, places: Number(section?.dataset.required ?? 0), tome: new Set(this.#chosenTomeCantrips()), swap: value("levelUp.replaceCantrip.add"),
      removals: { removeInvocationId: value("levelUp.replaceInvocation.remove"), removeCantripId: value("levelUp.replaceCantrip.remove") } };
  }

  /** Where the cantrip of an option comes from, or null when the character cannot have it. */
  #cantripOrigin(option, { boxes, places, tome, swap, removals }) {
    const identifier = option.value;
    if (option.dataset.hasExistingAcquisition === "true" && WarlockProjectedCantripService.hasSurvivingAcquisition(
      WarlockProjectedCantripService.parseAcquisitions(option.dataset.acquisitionBindings ?? ""), removals)) return { rank: 0, group: t("CB.LevelUp.YourCantrips"), known: true };
    if (tome.has(identifier)) return { rank: 1, group: t("CB.LevelUp.ChosenInPactOfTheTome"), known: true };
    if (swap === identifier) return { rank: 2, group: t("CB.LevelUp.FromYourCantripSwap"), known: true };
    const box = boxes.get(identifier);
    if (!box || !places || box.dataset.baseDisabled === "true") return null;
    return { rank: 3, group: tn("CB.LevelUp.LearnNowTheNewCantripsOf", places), known: box.checked, learn: true };
  }

  /** The cantrip fields that are in use, for new Invocations and for the ones that lost their cantrip. */
  #cantripFields() {
    return [...this.element.querySelectorAll("[data-invocation-target-select], [data-invocation-retarget-select]")]
      .filter(select => !select.closest("[data-invocation-target-row], [data-invocation-retarget]").hidden);
  }

  /** Cantrips that a field takes from the new ones of the level: identifier and the name of the Invocation. */
  #learnedByFields(sources, except = null) {
    const learned = new Map();
    for (const select of this.#cantripFields()) {
      const option = select.selectedOptions[0];
      if (select === except || !option?.value || !this.#cantripOrigin(option, sources)?.learn) continue;
      const row = select.closest("[data-invocation-target-row], [data-invocation-retarget]");
      learned.set(option.value, row.querySelector("[data-invocation-target-name], strong")?.textContent ?? t("CB.LevelUp.AnInvocation"));
    }
    return learned;
  }

  /** Fill one cantrip field. `taken` has the reason for each cantrip that the same Invocation already improves. */
  #offerCantrips(select, sources, taken, fits = () => true) {
    const learned = this.#learnedByFields(sources, select);
    const rows = [...select.options].slice(1).map(option => {
      const origin = fits(option) ? this.#cantripOrigin(option, sources) : null;
      const reason = !origin ? "" : taken.get(option.value)
        ?? (origin.learn && !learned.has(option.value) && learned.size >= sources.places ? t("CB.LevelUp.TheNewCantripOfThisLevel") : "");
      option.hidden = !origin;
      option.disabled = !origin || Boolean(reason);
      option.dataset.group = origin?.group ?? "";
      option.textContent = `${option.dataset.baseLabel}${reason ? ` — ${reason}` : ""}`;
      return { option, origin, open: Boolean(origin) && !reason };
    });
    const current = select.value;
    const order = [...rows].sort((left, right) => (left.origin?.rank ?? 9) - (right.origin?.rank ?? 9)
      || left.option.dataset.baseLabel.localeCompare(right.option.dataset.baseLabel, game.i18n.lang));
    if (order.some((row, index) => row !== rows[index])) select.append(...order.map(row => row.option));
    select.value = rows.some(row => row.open && row.option.value === current) ? current : "";
    return rows.filter(row => row.open);
  }

  /** A row stays beside its Invocation. On Spells, one that a cantrip swap left open, or can change, comes to that swap. */
  #placeCantripRow(row, home, toSpells) {
    const names = toSpells ? ["cantrip", "targets"] : [];
    const place = names.map(name => this.element.querySelector(`[data-invocation-retarget-place="${name}"]`)).find(Boolean) ?? home;
    if (place && row.parentElement !== place) place.append(row);
  }

  #refreshInvocationTargets(sources, active, mark) {
    const root = this.element;
    const { removeInvocationId } = sources.removals;
    const rows = [...root.querySelectorAll("[data-invocation-target-row]")].filter(row => !row.hidden).map(row => {
      const slot = row.dataset.invocationTargetRow;
      const option = root.querySelector(slot === "replacement" ? '[name="levelUp.replaceInvocation.add"]' : `[name="levelUp.invocation.${slot}.uuid"]`)?.selectedOptions[0];
      return { row, slot, select: row.querySelector("select"), identifier: option?.dataset.identifier ?? "", name: option?.dataset.name ?? "" };
    });
    const owned = [...root.querySelectorAll("[data-existing-target]")];
    const canSwap = Boolean(root.querySelector('[name="levelUp.replaceCantrip.add"]'));
    for (const { row, slot, select, identifier, name } of rows) {
      const taken = new Map();
      for (const option of owned.filter(option => option.dataset.identifier === identifier)) {
        if (option.value !== removeInvocationId) taken.set(this.#projectedTarget(option.value) ?? option.dataset.existingTarget, t("CB.LevelUp.AlreadyImprovedBy", { name }));
        else if (slot === "replacement") taken.set(option.dataset.existingTarget, t("CB.LevelUp.CurrentCantrip"));
      }
      for (const other of rows) if (other.row !== row && other.identifier === identifier && other.select.value) taken.set(other.select.value, t("CB.LevelUp.AlreadyChosenFor", { name }));
      const rule = cantripInvocations.has(identifier) ? identifier : "";
      const open = this.#offerCantrips(select, sources, taken, option => !rule || (option.dataset.targetRules ?? "").split("|").includes(rule));
      const swapFits = open.some(({ option }) => option.value === sources.swap);
      this.#placeCantripRow(row, root.querySelector(`[data-invocation-target-place="${slot}"]`), active === "spells" && (!select.value || swapFits));
      // Without any cantrip that fits, the swap of Spells can still bring one.
      const waits = !open.length && canSwap && active === "features";
      const notice = row.querySelector("[data-invocation-target-notice]");
      notice.hidden = open.length > 0;
      notice.querySelector("span").textContent = t(taken.size ? "CB.LevelUp.NoOtherWarlockCantripThat" : "CB.LevelUp.NoWarlockCantripThat", {
        requirement: cantripRequirements[identifier] ?? t("CB.InvocationTarget.AnyCantrip"),
        next: waits ? t("CB.LevelUp.YouCanGoOnAndChoose") : t("CB.LevelUp.ChooseAnotherInvocationInClassFeatures")
      });
      row.querySelector("[data-invocation-target-count]").textContent = `${select.value ? 1 : 0} / 1`;
      row.querySelector(".cb-choice-field").classList.toggle("complete", Boolean(select.value));
      mark(row, select.value || waits, 1);
    }
  }

  /** The cantrips that the fields above take are marked in the list of Spells, with the Invocation that they are for. */
  #markLearnedCantrips(sources) {
    const learned = this.#learnedByFields(sources);
    for (const [identifier, box] of sources.boxes) {
      const name = learned.get(identifier);
      const small = box.closest("[data-spell-option]")?.querySelector("small");
      small?.querySelector("[data-linked-note]")?.remove();
      if (!name) {
        if (box.dataset.linked) box.checked = false;
        delete box.dataset.linked;
        continue;
      }
      if (!box.dataset.linked && !box.checked) {
        // It takes the place of the level. What was marked there and is not in use gives way.
        const others = [...sources.boxes.values()].filter(other => other.checked && !learned.has(other.value));
        const marked = [...sources.boxes.values()].filter(other => other.checked).length;
        for (const other of others.slice(0, Math.max(0, marked + 1 - sources.places))) other.checked = false;
      }
      box.checked = true;
      box.dataset.linked = name;
      if (small) {
        const note = document.createElement("em");
        note.className = "cb-known-note";
        note.dataset.linkedNote = "";
        note.textContent = ` ${t("CB.LevelUp.ChosenInClassFeaturesFor", { name })}`;
        small.append(note);
      }
    }
  }

  /** The player takes back a new cantrip that an Invocation was going to improve. */
  #releaseCantrip(identifier) {
    for (const select of this.#cantripFields()) if (select.value === identifier) select.value = "";
  }

  /** The cantrips ticked for a Pact of the Tome that the character takes in this Level Up. */
  #chosenTomeCantrips() {
    return [...this.element.querySelectorAll('input[name="levelUp.pactOfTheTome.cantrips"]:checked:not(:disabled)')].map(input => input.value);
  }

  /** Where an Invocation points once this Level Up is applied, or null when its field is not in use. */
  #projectedTarget(invocationId) {
    const row = this.element.querySelector(`[data-invocation-retarget="${invocationId}"]`);
    return !row ? null : row.hidden ? row.dataset.currentIdentifier : row.querySelector("select").value;
  }

  /**
   * Shows a field only for the Invocations without a cantrip, or whose cantrip leaves now. It stays
   * below what caused it: the Invocation itself, the one that leaves, or the cantrip swap.
   */
  #refreshInvocationRetargets(sources, active, mark) {
    const root = this.element;
    const { removals, swap } = sources;
    const rows = [...root.querySelectorAll("[data-invocation-retarget]")];
    for (const row of rows) {
      const { invocationRetarget: id, identifier } = row.dataset;
      const stale = row.dataset.stale === "true";
      const select = row.querySelector("select");
      const [current] = WarlockProjectedCantripService.parseAcquisitions(row.dataset.currentAcquisition);
      const leaves = change => !stale && !WarlockProjectedCantripService.acquisitionSurvives(current, change);
      const withInvocation = leaves({ removeInvocationId: removals.removeInvocationId });
      row.hidden = id === removals.removeInvocationId || !stale && !leaves(removals);
      select.disabled = row.hidden;
      if (row.hidden) { select.value = ""; continue; }
      const taken = new Map(rows.filter(other => other !== row && other.dataset.identifier === identifier
        && other.dataset.invocationRetarget !== removals.removeInvocationId)
        .map(other => [this.#projectedTarget(other.dataset.invocationRetarget), t("CB.LevelUp.AlreadyImprovedByTheSameInvocation")]));
      const offered = this.#offerCantrips(select, sources, taken);
      const open = offered.filter(({ origin }) => origin.known);
      if (!stale && !select.value && open.length === 1) select.value = open[0].option.value;
      const home = root.querySelector(`[data-invocation-retarget-place="${stale ? "owned" : "invocation"}"]`);
      const swapFits = open.some(({ option }) => option.value === swap);
      this.#placeCantripRow(row, home, !stale && !withInvocation || active === "spells" && (stale ? swapFits : !select.value && open.length > 0));
      // While the other side of the swap is blank, the incoming cantrip may still be an eligible one.
      const waiting = !stale && !withInvocation && !swap;
      row.querySelector("[data-invocation-retarget-notice]").hidden = offered.length > 0 || waiting;
      row.classList.toggle("invalid", !stale && !select.value && open.length > 0);
      mark(row, stale || select.value || !open.length, 1);
    }
  }

  #refreshPactOfTheTomeVisibility() {
    const section = this.element?.querySelector?.("[data-pact-tome-level-up]");
    if (!section) return;
    const tomeIdentifier = "pact-of-the-tome";
    const selectedInvocationOptions = [
      ...this.element.querySelectorAll('select[data-invocation-select]'),
      ...this.element.querySelectorAll('select[name="levelUp.replaceInvocation.add"]')
    ].map(select => select.selectedOptions?.[0]).filter(Boolean);
    const acquiring = selectedInvocationOptions.some(option => option.dataset.identifier === tomeIdentifier);
    const remove = this.element.querySelector('select[name="levelUp.replaceInvocation.remove"]')?.selectedOptions?.[0];
    const add = this.element.querySelector('select[name="levelUp.replaceInvocation.add"]')?.selectedOptions?.[0];
    const removing = remove?.dataset.identifier === tomeIdentifier && add?.dataset.identifier !== tomeIdentifier;
    const needsInitial = section.dataset.needsInitial === "true";
    const visible = acquiring || (needsInitial && !removing);
    section.hidden = !visible;
    // Below the place where the Invocation is chosen, or below the list of what the character has.
    const chosen = selectedInvocationOptions.find(option => option.dataset.identifier === tomeIdentifier)?.closest("select");
    const slot = chosen ? chosen.closest("[data-invocation-slot]")?.dataset.invocationSlot ?? "replacement" : "owned";
    const place = this.element.querySelector(`[data-pact-tome-place="${slot}"]`);
    if (place && section.parentElement !== place) place.append(section);
    for (const input of section.querySelectorAll('input[type="checkbox"]')) {
      if (!visible) input.checked = false;
      input.disabled = !visible || input.dataset.baseDisabled === "true";
    }
  }

  #refreshSpellSelectionState() {
    const root = this.element;
    const selectionRoot = root.querySelector("[data-spell-selection-root]");
    if (!selectionRoot) return;

    const active = selectionRoot.dataset.screenActive;
    const complete = { features: true, spells: true };
    const left = { features: 0, spells: 0 };
    /** `missing` is how many choices this place still needs. */
    const mark = (element, done, missing = 0) => {
      const screen = typeof element === "string" ? element : element.closest("[data-screen]").dataset.screen;
      complete[screen] &&= Boolean(done);
      if (!done) left[screen] += Math.max(0, missing);
    };

    this.#hideOpenPlaces();
    this.#refreshCantripReplacementProjection();
    this.#refreshInvocationSelectionState();
    this.#refreshPactOfTheTomeVisibility();
    const sources = this.#cantripSources();
    this.#refreshInvocationRetargets(sources, active, mark);
    this.#refreshInvocationTargets(sources, active, mark);
    this.#markLearnedCantrips(sources);
    const targets = root.querySelector("[data-invocation-targets]");
    if (targets) targets.hidden = ![...targets.querySelectorAll("[data-invocation-target-row], [data-invocation-retarget]")].some(row => !row.hidden);
    const leaving = sources.removals.removeInvocationId;
    for (const row of root.querySelectorAll("[data-owned-invocation]")) {
      row.classList.toggle("leaving", row.dataset.ownedInvocation === leaving);
      row.querySelector("[data-owned-leaving]").hidden = row.dataset.ownedInvocation !== leaving;
      const change = row.querySelector('[data-action="change-invocation-cantrip"]');
      if (change) change.hidden = row.dataset.ownedInvocation === leaving;
    }
    mark("features", this.#refreshMetamagicSelectionState(selectionRoot));

    const allSpellControls = [...selectionRoot.querySelectorAll("input[type=checkbox][data-spell-identifier]")];
    const controls = allSpellControls.filter(control => !control.matches("[data-managed-selection-control]"));
    const replacement = selectionRoot.querySelector('[name="levelUp.replaceSpell.add"]');
    const replacementRemove = selectionRoot.querySelector('[name="levelUp.replaceSpell.remove"]');
    const selectedControls = controls.filter(control => control.checked);
    const allSelectedControls = allSpellControls.filter(control => control.checked);
    const selectedByIdentifier = new Map();
    for (const control of allSelectedControls) {
      const identifier = control.dataset.spellIdentifier;
      const rows = selectedByIdentifier.get(identifier) ?? [];
      rows.push(control);
      selectedByIdentifier.set(identifier, rows);
    }
    const replacementIdentifier = String(replacement?.value ?? "");
    const swapIdentifiers = new Set([...selectionRoot.querySelectorAll("[data-native-choice-swap]")]
      .map(select => select.selectedOptions[0]?.dataset.spellIdentifier).filter(Boolean));
    const land = selectionRoot.querySelector("[data-land-select]")?.value ?? "";
    for (const section of selectionRoot.querySelectorAll("[data-land-gain]")) section.hidden = section.dataset.landGain !== land;
    this.#refreshLandPreview(land);
    let conflict = false;

    for (const control of allSpellControls) {
      const identifier = control.dataset.spellIdentifier;
      const selectedElsewhere = (selectedByIdentifier.get(identifier) ?? []).some(row => row !== control);
      const selectedAsReplacement = Boolean(replacementIdentifier && replacementIdentifier === identifier)
        || control.matches("[data-native-choice-pick]") && swapIdentifiers.has(identifier);
      const baseDisabled = control.dataset.baseDisabled === "true";
      const duplicateDisabled = !control.checked && (selectedElsewhere || selectedAsReplacement);
      control.disabled = baseDisabled || duplicateDisabled;
      const card = control.closest("[data-spell-option]");
      card?.classList.toggle("duplicate-disabled", duplicateDisabled || baseDisabled);
      if (!baseDisabled) setBlockReason(card, !duplicateDisabled ? "" : selectedAsReplacement
        ? t("CB.LevelUp.AlreadySelectedAsTheReplacementSpell")
        : t("CB.Common.AlreadySelectedThroughAnotherSpellChoice"));
      if (control.checked && (selectedElsewhere || selectedAsReplacement)) conflict = true;
    }

    if (replacement) {
      for (const option of replacement.options) {
        if (!option.value) continue;
        const baseDisabled = option.dataset.baseDisabled === "true";
        const checkedElsewhere = selectedByIdentifier.has(option.value);
        option.disabled = baseDisabled || (checkedElsewhere && replacement.value !== option.value);
        if (replacement.value === option.value && checkedElsewhere) conflict = true;
      }
    }

    let conditionalSpells = 0;
    let openSpells = 0;
    const bonusOwner = selectionRoot.querySelector('[name="sourceFeat.archcaster.class"]')?.value;
    for (const section of selectionRoot.querySelectorAll("[data-spell-selection-section]")) {
      const bonus = bonusOwner && section.dataset.bonusOwner === bonusOwner ? Number(section.dataset.bonusCount ?? 0) : 0;
      conditionalSpells += bonus;
      const expected = Number(section.dataset.required ?? 0) + bonus;
      const selected = [...section.querySelectorAll("input[type=checkbox][data-spell-identifier]:checked")].length;
      section.querySelectorAll("[data-selection-count]").forEach(node => {
        node.textContent = `${selected} / ${expected}`;
      });
      const filled = selected === expected;
      const open = section.matches("[data-open-places-allowed]") ? Math.max(0, expected - selected) : 0;
      if (section.matches("[data-open-places-allowed]")) section.dataset.openPlaces = open;
      openSpells += open;
      section.classList.toggle("complete", filled);
      section.classList.toggle("invalid", selected > expected);
      mark(section, filled || open > 0, expected - selected);
    }

    const pendingSpellIdentifiers = new Set(selectedControls.map(control => control.dataset.spellIdentifier).filter(Boolean));
    for (const control of selectionRoot.querySelectorAll('[data-managed-target-identifier][data-pending="true"]')) {
      const eligible = pendingSpellIdentifiers.has(control.dataset.managedTargetIdentifier);
      control.disabled = !eligible;
      if (!eligible) control.checked = false;
      const card = control.closest("[data-spell-option]");
      card?.classList.toggle("duplicate-disabled", !eligible);
      setBlockReason(card, eligible ? "" : t("CB.LevelUp.SelectThisSpellInTheWizard"));
      if (card && eligible) card.title = t("CB.LevelUp.SelectedDuringThisLevelUp");
    }

    mark("spells", this.#refreshPreparation(selectionRoot, pendingSpellIdentifiers, bonusOwner));

    for (const section of selectionRoot.querySelectorAll("[data-managed-selection-section]")) {
      const hidden = section.closest("[hidden]") !== null;
      const expected = Number(section.dataset.required ?? 0);
      const controls = [...section.querySelectorAll("input[type=checkbox][data-managed-selection-control]")];
      const selected = controls.filter(control => control.checked).length;
      section.querySelectorAll("[data-managed-selection-count]").forEach(node => {
        node.textContent = `${selected} / ${expected}`;
      });
      for (const control of controls) {
        const baseDisabled = control.dataset.baseDisabled === "true";
        const duplicateDisabled = control.closest("[data-spell-option]")?.classList.contains("duplicate-disabled") && !control.checked;
        control.disabled = hidden || baseDisabled || duplicateDisabled || (!control.checked && selected >= expected);
      }
      const filled = hidden || selected === expected;
      section.classList.toggle("complete", !hidden && filled);
      section.classList.toggle("invalid", !hidden && selected > expected);
      // A native spell list is in both groups of sections. It counts once.
      mark(section, filled, section.matches("[data-spell-selection-section]") ? 0 : expected - selected);
    }

    for (const select of selectionRoot.querySelectorAll("[data-managed-required-select]")) {
      mark(select, select.value, 1);
      select.closest("[data-managed-select-section]")?.classList.toggle("invalid", !select.value);
    }

    for (const section of selectionRoot.querySelectorAll("[data-optional-pair]")) {
      const remove = section.querySelector("[data-optional-pair-remove]");
      const add = section.querySelector("[data-optional-pair-add]");
      const paired = Boolean(remove?.value) === Boolean(add?.value);
      mark(section, paired, 1);
      section.classList.toggle("invalid", !paired);
    }

    for (const section of selectionRoot.querySelectorAll("[data-feature-replacement]")) {
      const remove = section.querySelector("[data-feature-replace-remove]");
      const add = section.querySelector("[data-feature-replace-add]");
      const selectedLevel = Number(remove?.selectedOptions?.[0]?.dataset.spellLevel ?? 0);
      const sameLevel = section.dataset.sameLevel === "true";
      if (sameLevel && add) {
        const current = add.value;
        for (const option of [...add.options].slice(1)) {
          const eligible = !remove?.value || Number(option.dataset.spellLevel ?? 0) === selectedLevel;
          const picked = add.matches("[data-native-choice-swap]") && selectedByIdentifier.has(option.dataset.spellIdentifier);
          const reason = !eligible ? selectedLevel ? t("CB.LevelUp.RequiresLevel", { selectedLevel }) : t("CB.LevelUp.RequiresACantrip") : picked ? t("CB.LevelUp.AlreadySelected") : option.dataset.disabledReason ?? "";
          option.disabled = Boolean(reason);
          option.textContent = `${option.dataset.baseLabel ?? option.textContent}${reason ? ` — ${reason}` : ""}`;
        }
        if (current && add.selectedOptions?.[0]?.disabled) add.value = "";
      }
      const paired = Boolean(remove?.value) === Boolean(add?.value);
      mark(section, paired, 1);
      section.classList.toggle("invalid", !paired);
      this.#refreshSwapDetails(section, remove, add);
    }

    const expectedTotal = Number(selectionRoot.dataset.required ?? 0) + conditionalSpells - openSpells;
    const selectedTotal = selectedControls.length;
    const spellReplacementComplete = !replacement && !replacementRemove
      || Boolean(replacement?.value) === Boolean(replacementRemove?.value);

    mark("spells", spellReplacementComplete, 1);
    mark("spells", selectedTotal === expectedTotal && !conflict);

    const invocationSection = selectionRoot.querySelector("[data-invocation-selection-section]");
    if (invocationSection) {
      const slots = [...invocationSection.querySelectorAll("[data-invocation-slot]")];
      let selected = 0;
      for (const slot of slots) {
        const select = slot.querySelector('select[data-invocation-select]');
        const option = select?.selectedOptions?.[0];
        if (select?.value && !option?.disabled) selected++;
      }
      const expected = Number(invocationSection.dataset.required ?? slots.length);
      const invocationComplete = selected === expected;
      mark("features", invocationComplete, expected - selected);
      invocationSection.querySelectorAll("[data-invocation-count]").forEach(node => {
        node.textContent = `${selected} / ${expected}`;
      });
      invocationSection.classList.toggle("complete", invocationComplete);
      invocationSection.classList.toggle("invalid", !invocationComplete && selected > 0);
    }

    const invocationReplacement = selectionRoot.querySelector("[data-invocation-replacement]");
    if (invocationReplacement) {
      const remove = invocationReplacement.querySelector('[name="levelUp.replaceInvocation.remove"]');
      const add = invocationReplacement.querySelector('[name="levelUp.replaceInvocation.add"]');
      const option = add?.selectedOptions?.[0];
      const invocationReplacementComplete = Boolean(remove?.value) === Boolean(add?.value) && !option?.disabled;
      mark("features", invocationReplacementComplete, 1);
      invocationReplacement.classList.toggle("invalid", !invocationReplacementComplete);
    }

    mark("features", refreshSourceFeatChoices(selectionRoot), 1);
    selectionRoot.classList.toggle("complete", complete[active]);
    selectionRoot.classList.toggle("invalid", active === "spells" && (conflict || selectedTotal > expectedTotal || !spellReplacementComplete));
    this.#refreshConfirm(selectionRoot, active, complete, left);
    refreshIconPickers(root);
    this.#refreshSummary();
  }

  /** The button says what is missing, or where it leads. */
  #refreshConfirm(selectionRoot, active, complete, left) {
    const unfinishedSwap = this.#refreshSwapReasons(selectionRoot, active);
    const button = this.element.querySelector('[data-action="save-features"], [data-action="save-additional"]');
    if (!button || button.dataset.busy === "true") return;
    if (active === "spells" && !complete.features && !this.returnedToFeatures) {
      // A choice of Class Features stopped being valid, or a new one opened: show it.
      this.returnedToFeatures = true;
      this.#saveForm();
      this.#goStep("features").catch(error => ui.notifications.error(error.message));
      return;
    }
    if (active === "features" && complete.features) this.returnedToFeatures = false;
    const pending = Number(button.dataset.pendingLeft ?? 0);
    const missing = pending + left[active];
    const open = active === "spells" ? this.#openPlaces() : 0;
    button.disabled = pending > 0 || !complete[active] || !complete.features;
    button.title = unfinishedSwap;
    const note = button.querySelector("[data-confirm-note]");
    note.dataset.next ??= note.textContent;
    button.querySelector("i").className = `fa-solid ${missing ? "fa-circle-half-stroke" : "fa-circle-check"}`;
    note.textContent = missing ? tn("CB.LevelUp.ChoicesLeft2", missing, { missing })
      : button.disabled ? t("CB.Common.AChoiceIsNotValid") : open ? t("CB.LevelUp.MoreCanBePrepared", { open }) : note.dataset.next;
  }

  #refreshSwapDetails(section, remove, add) {
    const details = section.querySelector("[data-swap-details]");
    if (!details) return;
    for (const card of details.querySelectorAll("[data-swap-detail]")) {
      card.hidden = card.dataset.detailKey !== (card.dataset.swapDetail === "remove" ? remove : add)?.value;
    }
    details.hidden = !remove?.value && !add?.value;
  }

  /** Every optional swap has two sides. Says next to a half-filled one why the step cannot be confirmed. */
  #refreshSwapReasons(selectionRoot, active) {
    let first = "";
    for (const row of selectionRoot.querySelectorAll(".cb-replacement-row")) {
      const [remove, add] = row.querySelectorAll("select");
      if (!remove || !add) continue;
      const reason = swapReason(remove.selectedOptions[0], add.selectedOptions[0]);
      if (row.nextElementSibling?.matches("[data-swap-reason]")) row.nextElementSibling.remove();
      if (reason) {
        const note = document.createElement("p");
        note.className = "cb-notice";
        note.dataset.swapReason = "";
        note.textContent = reason;
        row.after(note);
      }
      if (row.closest("[data-screen]")?.dataset.screen === active) first ||= reason;
    }
    return first;
  }

  #refreshMetamagicSelectionState(selectionRoot) {
    const selectionSection = selectionRoot.querySelector("[data-metamagic-selection-section]");
    const replacementSection = selectionRoot.querySelector("[data-metamagic-replacement]");
    if (!selectionSection && !replacementSection) return true;

    const controls = [...(selectionSection?.querySelectorAll("input[type=checkbox][data-metamagic-control]") ?? [])];
    const selectedControls = controls.filter(control => control.checked);
    const selectedIdentifiers = new Set(selectedControls.map(control => control.dataset.metamagicIdentifier).filter(Boolean));
    const remove = replacementSection?.querySelector("[data-metamagic-replace-remove]") ?? null;
    const add = replacementSection?.querySelector("[data-metamagic-replace-add]") ?? null;
    const section = selectionSection ?? replacementSection;
    const targetLevel = Number(section.dataset.targetLevel ?? 0);
    const splitKeys = value => String(value ?? "").split("|").filter(Boolean);
    const owned = this.#projectedItemPrerequisites(selectionRoot, new Set(remove?.value ? [remove.value] : []));

    if (add && !remove?.value && add.value) add.value = "";

    const removeIdentifier = String(remove?.selectedOptions?.[0]?.dataset.identifier ?? "");
    let addOption = add?.selectedOptions?.[0] ?? null;
    let addIdentifier = String(addOption?.dataset.identifier ?? "");
    const selectionRules = control => {
      if (control.dataset.alreadyKnown === "true") return t("CB.Common.AlreadyKnown");
      const minimumLevel = Number(control.dataset.minimumLevel ?? 0);
      if (minimumLevel > targetLevel) return t("CB.Common.RequiresSorcererLevel", { minimumLevel });
      return "";
    };
    const prerequisiteReason = (control, available) => meetsItemPrerequisites(
      splitKeys(control.dataset.prerequisites), available
    ) ? "" : t("CB.Common.Requires", { prerequisiteLabels: control.dataset.prerequisiteLabels });
    const projected = choices => orderItemPrerequisites(choices.filter(control => !selectionRules(control))
      .map(control => ({
        requires: splitKeys(control.dataset.prerequisites),
        provides: splitKeys(control.dataset.prerequisiteKeys)
      })), owned).prerequisites;

    if (add) {
      const available = projected(selectedControls);
      for (const option of add.options) {
        if (!option.value) continue;
        const identifier = String(option.dataset.identifier ?? "");
        const reason = selectionRules(option)
          || (identifier === removeIdentifier ? t("CB.LevelUp.CannotReplaceItself") : "")
          || (selectedIdentifiers.has(identifier) ? t("CB.LevelUp.SelectedAsANewOption") : "")
          || prerequisiteReason(option, available);
        option.disabled = Boolean(reason);
        option.textContent = `${option.dataset.baseLabel}${reason ? ` — ${reason}` : ""}`;
      }
      if (add.value && addOption?.disabled) add.value = "";
      addOption = add.value ? add.selectedOptions?.[0] : null;
      addIdentifier = String(addOption?.dataset.identifier ?? "");
    }

    let conflict = false;
    for (const control of controls) {
      const selectedAsReplacement = Boolean(addIdentifier && control.dataset.metamagicIdentifier === addIdentifier);
      const choices = selectedControls.filter(selected => selected !== control);
      if (addOption) choices.push(addOption);
      const reason = selectionRules(control)
        || (selectedAsReplacement ? t("CB.LevelUp.AlreadySelectedAsTheMetamagicReplacement") : "")
        || prerequisiteReason(control, projected(choices));
      control.disabled = Boolean(reason) && !control.checked;
      const card = control.closest("[data-metamagic-option]");
      card?.classList.toggle("duplicate-disabled", Boolean(reason));
      setBlockReason(card, reason);
      if (control.checked && reason) conflict = true;
    }

    const details = replacementSection?.querySelector("[data-metamagic-replacement-details]") ?? null;
    const removeColumn = details?.querySelector("[data-metamagic-remove-detail-column]") ?? null;
    const addColumn = details?.querySelector("[data-metamagic-add-detail-column]") ?? null;
    const removeValue = String(remove?.value ?? "");
    const addValue = String(add?.value ?? "");
    for (const card of details?.querySelectorAll("[data-metamagic-remove-detail]") ?? []) {
      card.hidden = card.dataset.detailKey !== removeValue;
    }
    for (const card of details?.querySelectorAll("[data-metamagic-add-detail]") ?? []) {
      card.hidden = card.dataset.detailKey !== addValue;
    }
    if (removeColumn) removeColumn.hidden = !removeValue;
    if (addColumn) addColumn.hidden = !addValue;
    if (details) details.hidden = !removeValue && !addValue;

    const pairComplete = !replacementSection || Boolean(removeValue) === Boolean(addValue);
    replacementSection?.classList.toggle("invalid", !pairComplete || conflict);
    return pairComplete && !conflict;
  }

  async #handleStructuralLevelUpError(error) {
    const choice = foundry.utils.escapeHTML(error.choiceName ?? t("CB.LevelUp.TheSelectedOption"));
    const reason = foundry.utils.escapeHTML(error.reason ?? error.message ?? t("CB.LevelUp.TheNativeAdvancementResultIsInconsistent"));
    const returnToChoices = error.returnStep === "choices";
    const returnLabel = error.actionLabel ?? (returnToChoices ? t("CB.LevelUp.ReturnToTheChoices") : t("CB.LevelUp.ReturnToClassProgression"));
    const content = error.concise
      ? `<div class="cb-structural-error"><p>${reason}</p></div>`
      : `<div class="cb-structural-error">
        <p><strong>${t("CB.LevelUp.CannotBeAppliedSafely", { choice })}</strong></p>
        <p>${reason}</p>
        <p>${t("CB.LevelUp.TheInvalidChoiceWasRevertedTo")}</p>
        <p>${t("CB.LevelUp.YourLiveCharacterHasNotBeen")}</p>
      </div>`;
    const DialogV2 = foundry.applications.api.DialogV2;
    if (DialogV2?.wait) {
      await DialogV2.wait({
        window: { title: error.title ?? t("CB.Common.NativeChoiceMustBeReopened"), modal: true },
        content,
        buttons: [{ action: "return", label: returnLabel, icon: "fa-solid fa-rotate-left", default: true }],
        close: () => "return"
      });
    } else {
      await new Promise(resolve => {
        new Dialog({
          title: error.title ?? t("CB.Common.NativeChoiceMustBeReopened"),
          content,
          buttons: { reopen: { label: returnLabel, callback: resolve } },
          default: "reopen",
          close: resolve
        }).render(true);
      });
    }
    await LevelUpDraftManager.setState(this.draft, {
      nativeRunning: false,
      nativeComplete: returnToChoices,
      spellsRecorded: false,
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false,
      step: returnToChoices ? "choices" : "advancements"
    });
    if (!error.concise) {
      ui.notifications.warn(returnToChoices
        ? t("CB.LevelUp.TheInvalidChoiceWasRevertedChoose")
        : t("CB.LevelUp.TheInvalidNativeChoiceWasReverted"), { permanent: true });
    }
    this.render({ force: true });
  }

  async #confirm({ title, content, yes }) {
    const key = `level-up-confirm:${this.actor?.id ?? "actor"}:${String(title ?? "confirm").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return ProtectedTransactionDialogService.confirm({
      key,
      matchClass: "cb-level-up-transaction-confirm-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-level-up-transaction-confirm-dialog"],
        window: { title, modal: true },
        content,
        yes: { label: yes, icon: "fa-solid fa-check" },
        no: { label: t("CB.Common.Cancel"), icon: "fa-solid fa-xmark" }
      },
      fallback: () => new Promise(resolve => {
        new Dialog({
          title,
          content,
          buttons: {
            yes: { label: yes, callback: () => resolve(true) },
            no: { label: t("CB.Common.Cancel"), callback: () => resolve(false) }
          },
          default: "no",
          close: () => resolve(false)
        }).render(true);
      })
    });
  }
}
