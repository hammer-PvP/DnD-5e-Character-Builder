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
import { abilityRows, featuresView, progressionView } from "../utils/level-up-choice-view.mjs";
import { LevelUpRulesService } from "../services/level-up-rules-service.mjs";
import { LevelUpCommitService } from "../services/level-up-commit-service.mjs";
import { AdvancementChoiceAnnotationService } from "../services/advancement-choice-annotation-service.mjs";
import { MetadataReconciliationService } from "../services/metadata-reconciliation-service.mjs";
import { WarlockProjectedCantripService } from "../services/warlock-projected-cantrip-service.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { ProtectedTransactionDialogService } from "../services/protected-transaction-dialog-service.mjs";
import { SourceFullDetailsApp } from "./source-full-details-app.mjs";
import { AdvancementCompletionGateService } from "../services/advancement-completion-gate-service.mjs";
import { bindSourceFeatChoices, refreshSourceFeatChoices } from "../utils/source-feat-choice-view.mjs";
import { swapReason } from "../utils/swap-reason.mjs";
import { LevelUpFeatureService } from "../services/level-up-feature-service.mjs";
import {
  advancementName, itemPrerequisiteKeys, meetsItemPrerequisites, orderItemPrerequisites
} from "../utils/advancement-utils.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class LevelUpApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.draft = null;
    this.registry = new SourceRegistry();
    this.busy = false;
    this.commitDialog = null;
    this.commitInProgress = false;
    this.commitTransactionToken = null;
    this.commitModalToken = null;
    this.metadataReconciled = false;
    this.warcraftPicks = new Map();
    this.multiclassPreview = null;
    this.choiceReader = new LevelUpChoiceReader();
    this.optionPreviews = new Map();
    this.browserViews = new Map();
    this.closedGroups = new Set();
  }

  static DEFAULT_OPTIONS = {
    id: "dnd5e-character-level-up",
    classes: ["dnd5e-character-builder", "character-builder", "level-up-app", "standard-form"],
    tag: "form",
    position: { width: 1180, height: 820 },
    window: { title: "Character Builder — Level Up", resizable: true }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/level-up.hbs` }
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
    if (!eligibility.ready) throw new Error(eligibility.reason || "Level Up is not available for this Actor.");
    this.draft ??= await LevelUpDraftManager.getOrCreate(this.actor);
    await HitPointAdvancementService.hydrateLockedRoll(this.actor, this.draft);
    await this.registry.load();

    const state = LevelUpDraftManager.getState(this.draft);
    const hpRollLocked = Boolean(HitPointAdvancementService.lockedRoll(this.actor));
    const settings = LevelUpService.settings();
    const classes = LevelUpService.classItems(this.draft).map(item => ({
      id: item.id,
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

    const pending = Boolean(state.nativeComplete && state.pendingAdvancements?.length);
    const { progression, progressionError } = await this.#progressionContext(state);
    const features = pending && state.step === "choices" ? await this.#featuresContext(state) : null;
    const rules = state.nativeComplete && !pending
      ? await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry)
      : null;
    const subclassReview = state.subclassReviewRequired
      ? await this.#subclassReviewContext(state)
      : null;
    const cls = state.selectedClassId ? this.draft.items.get(state.selectedClassId) : null;
    const warcraft = state.step === "advancements" && state.targetClassLevel === 3 && !state.nativeComplete
      ? await levelThreeIdentity(cls, state.selectedClassSourceUuid, this.registry, this.warcraftPicks.get(state.selectedClassId))
      : null;
    const review = this.#reviewContext(state);
    const stepOrder = ["class", "hp", "advancements", "choices", "review"];
    const activeIndex = Math.max(0, stepOrder.indexOf(state.step ?? "class"));
    const steps = [
      { id: "class", label: "Class", icon: "fa-solid fa-shield-halved" },
      { id: "hp", label: "Hit Points", icon: "fa-solid fa-heart-pulse" },
      { id: "advancements", label: "Class Progression", icon: "fa-solid fa-diagram-project" },
      { id: "choices", label: "Spells & Features", icon: "fa-solid fa-wand-magic-sparkles" },
      { id: "review", label: "Review", icon: "fa-solid fa-clipboard-check" }
    ].map((step, index) => ({
      ...step,
      active: step.id === state.step,
      complete: index < activeIndex || (step.id === "review" && state.commitReady),
      locked: index > activeIndex
    }));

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
      hpSummary: HitPointAdvancementService.summary(state.hpResult),
      rules,
      progression, progressionError, features,
      canReopen: Boolean(state.nativeComplete && CreationPlanService.record(this.draft, "levelUpBase")),
      warcraft,
      subclassReview,
      review,
      steps,
      isGM: game.user.isGM,
      busy: this.busy,
      commitDialog: this.commitDialog,
      commitInProgress: this.commitInProgress
    };
  }

  #identity(state) {
    return state.multiclass ? state.selectedWarcraftIdentity : this.warcraftPicks.get(state.selectedClassId) ?? null;
  }

  /** The questions of Class Progression. A source that cannot be read does not lock the player out. */
  async #progressionContext(state) {
    if (state.step !== "advancements" || state.nativeComplete || !state.hpResult) return {};
    try {
      const reading = await this.choiceReader.progression(this.draft, this.registry, state, this.#identity(state));
      return { progression: reading ? await progressionView(reading, this.registry, this.optionPreviews) : null };
    } catch (error) {
      console.error(`${MODULE_ID} | The choices of this level could not be read.`, error);
      return { progressionError: error.message };
    }
  }

  async #featuresContext(state) {
    const view = await featuresView(await this.choiceReader.features(this.draft, this.registry, state));
    for (const group of view.groups) group.closed = this.closedGroups.has(group.id);
    const chosen = new Set([...CreationPlanService.answers(state).values()].flat());
    const base = new Set((CreationPlanService.record(this.draft, "levelUpBase")?.items ?? []).map(item => item._id));
    const gives = this.draft.items.filter(item => !base.has(item.id) && !["class", "subclass", "spell"].includes(item.type)
      && !chosen.has(item.getFlag("dnd5e", "sourceId")))
      .map(item => ({ uuid: item.uuid, name: item.name, img: item.img, text: item.type === "feat" ? "Feature" : item.type }));
    const cls = this.draft.items.get(state.selectedClassId);
    return { ...view, gives, img: cls?.img, name: cls ? `${cls.name} ${state.targetClassLevel}` : state.selectedClassName };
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
    for (const selector of [".cb-level-up-main", ".cb-level-up-choices-scroll", ".cb-level-browser-detail"]) {
      const pane = root.querySelector(selector);
      if (!pane) continue;
      const key = `${step}|${selector}`;
      pane.scrollTop = this.paneScroll?.get(key) ?? 0;
      pane.addEventListener("scroll", () => (this.paneScroll ??= new Map()).set(key, pane.scrollTop), { passive: true });
    }
    if (this.pendingFocus) {
      const { key, index } = this.pendingFocus;
      this.pendingFocus = null;
      [...root.querySelectorAll("select[data-choice-key]")].find(row => row.dataset.choiceKey === key && row.dataset.index === index)?.focus();
    }
  }

  /** One dropdown, checkbox or card changed. The answer is saved, and the questions are read again. */
  async #storeChoice(control) {
    if (this.busy) return this.render({ force: true });
    const { choiceKey: key, index } = control.dataset;
    const controls = [...this.element.querySelectorAll("[data-choice-key]")].filter(row => row.dataset.choiceKey === key);
    const selected = controls.filter(row => !["checkbox", "radio"].includes(row.type) || row.checked).map(row => row.value).filter(Boolean);
    this.pendingFocus = control.matches("select") ? { key, index } : null;
    await storeAnswer(this.draft, key, selected);
    this.render({ force: true });
  }

  async #currentQuestion(key) {
    const state = LevelUpDraftManager.getState(this.draft);
    const reading = await this.choiceReader.progression(this.draft, this.registry, state, this.#identity(state));
    return reading?.questions.find(question => question.key === key) ?? null;
  }

  /** A card shows its text. It is also chosen, unless something blocks it. */
  async #pickOption(key, value) {
    const question = await this.#currentQuestion(key);
    const option = question?.options.find(row => row.value === value);
    if (!option) return;
    if (this.optionPreviews.get(key) !== value) this.paneScroll?.delete("advancements|.cb-level-browser-detail");
    this.optionPreviews.set(key, value);
    if (!option.reason && !question.selected.includes(value)) await storeAnswer(this.draft, key, [value]);
    this.render({ force: true });
  }

  async #abilityPoint(key, ability, delta) {
    const question = await this.#currentQuestion(key);
    const row = question && abilityRows(question).find(entry => entry.key === ability);
    if (!row || !(delta > 0 ? row.canAdd : row.canRemove)) return;
    const selected = [...question.selected];
    if (delta > 0) selected.push(ability);
    else selected.splice(selected.lastIndexOf(ability), 1);
    await storeAnswer(this.draft, key, selected);
    this.render({ force: true });
  }

  _onRender() {
    const root = this.element;
    const list = root.querySelector(".cb-multiclass-list");
    if (list) {
      const main = root.querySelector(".cb-level-up-main");
      const saved = this.multiclassScroll;
      const details = root.querySelector(".cb-multiclass-detail .cb-source-preview");
      const key = JSON.stringify(this.multiclassPreview);
      const restore = () => {
        if (!list.isConnected || !saved) return;
        if (main) main.scrollTop = saved.main;
        list.scrollTop = saved.list;
        if (details) details.scrollTop = saved.key === key ? saved.details : 0;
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
        this.multiclassScroll = {list:list.scrollTop,main:main?.scrollTop ?? 0,details:details?.scrollTop ?? 0,key,
          anchor:anchor?.dataset.classRow,offset:anchor ? anchor.getBoundingClientRect().top-top : 0,
          focus:focused?.dataset.uuid,identity:focused?.dataset.identity};
      };
      for (const el of [list, main, details]) el?.addEventListener("scroll",remember,{passive:true});
      list.addEventListener("click",remember,true);
      remember();
    } else this.multiclassScroll = null;
    root.querySelectorAll('[name="warcraftIdentity"]').forEach(input => input.addEventListener("change", () => {
      const state = LevelUpDraftManager.getState(this.draft);
      this.warcraftPicks.set(state.selectedClassId ?? state.selectedClassSourceUuid, input.value);
    }));
    root.querySelectorAll("[data-action]").forEach(element => {
      element.addEventListener("click", event => this.#onAction(event));
    });
    root.querySelectorAll('[name^="levelUp.invocation."], [name^="levelUp.replaceInvocation."], [name^="levelUp.invocationTarget."]').forEach(input => {
      input.addEventListener("change", () => {
        this.#clearInvalidInvocationDependents(input);
        this.#refreshSpellSelectionState();
      });
    });
    root.querySelectorAll("[data-spell-selection-control], [data-managed-selection-control], [data-prepare-control]").forEach(input => {
      input.addEventListener("change", () => this.#refreshSpellSelectionState());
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
    bindLevelUpSearch(root);
    this.#bindChoices(root);
    this.#bindSpellCardDetails(root);
    this.#refreshSpellSelectionState();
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
    if (this.busy && !modalActions.has(action)) return;
    try {
      switch (action) {
        case "select-class":
          await this.#selectExistingClass(target.dataset.itemId);
          break;
        case "preview-multiclass": {
          const { uuid, identity = "standard" } = target.dataset;
          const repeat = this.multiclassPreview?.uuid === uuid && this.multiclassPreview.identity === identity;
          this.multiclassPreview = { uuid, identity: repeat ? "standard" : identity };
          await this.render({ force: true });
          break;
        }
        case "select-multiclass":
          await this.#selectMulticlass(target.dataset.uuid);
          break;
        case "resolve-hp":
          await this.#resolveHitPoints(target.dataset.method);
          break;
        case "confirm-hp":
          await this.#confirmHitPoints();
          break;
        case "back-class":
          await LevelUpDraftManager.setState(this.draft, { step: "class" });
          this.render({ force: true });
          break;
        case "restart-class":
          await this.#restartClassSelection();
          break;
        case "run-native":
          await this.#runNativeAdvancements();
          break;
        case "pick-option":
          await this.#pickOption(target.dataset.key, target.dataset.value);
          break;
        case "ability-point":
          await this.#abilityPoint(target.dataset.key, target.dataset.ability, Number(target.dataset.delta));
          break;
        case "save-features":
          await this.#saveFeatures();
          break;
        case "reopen-progression":
        case "reopen-features":
          await this.#reopen(action === "reopen-features" ? "features" : "progression");
          break;
        case "continue-subclass-review":
          await this.#continueSubclassReview();
          break;
        case "open-subclass-source": {
          const itemId = target.dataset.itemId;
          const subclass = itemId ? this.draft?.items?.get?.(itemId) : null;
          if (!subclass) throw new Error("The selected subclass source could not be resolved.");
          const app = new SourceFullDetailsApp(subclass, this);
          ModalStackService.renderChild(this, app, { force: true }, {
            label: `${subclass.name} Full Details`,
            message: "Close Full Details to return to Level Up."
          });
          break;
        }
        case "save-additional":
          if (!this.#askAboutOpenPlaces()) await this.#saveAdditionalRules();
          break;
        case "keep-choosing":
          this.#hideOpenPlaces();
          this.element.querySelector("[data-open-places-allowed]:not(.complete)")?.scrollIntoView({ block: "start" });
          break;
        case "continue-open-places":
          if (!this.element.querySelector('[data-action="save-additional"]')?.disabled) await this.#saveAdditionalRules();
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
            await this.#restartClassSelection({ skipConfirmation: true });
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
            label: `${document.name ?? "Document"} Details`
          });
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
      ui.notifications.error(`Level Up failed: ${error.message}`, { permanent: true });
      this.render({ force: true });
    }
  }

  async #selectExistingClass(itemId) {
    const state = LevelUpDraftManager.getState(this.draft);
    if (state.nativeComplete) throw new Error("Ask the GM to reset the pending Level Up before changing the advanced Class.");
    const cls = this.draft.items.get(itemId);
    if (!cls || cls.type !== "class") throw new Error("The selected Class was not found.");
    const level = Number(cls.system?.levels ?? 0);
    const lockedResult = HitPointAdvancementService.assertClassSelectionAllowed(this.actor, {
      selectedClassIdentifier: cls.system?.identifier,
      targetClassLevel: level + 1
    }, { allowRetarget: Boolean(state.restartClassSelection) });
    await LevelUpDraftManager.setState(this.draft, {
      step: "hp",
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
      pendingAdvancements: [],
      featuresApplied: false,
      nativeComplete: false,
      subclassReviewRequired: false,
      subclassReviewComplete: false,
      subclassReviewItemId: null,
      itemGrantIntegrity: { items: [], repairedItemIds: [] },
      itemGrantReconciliation: { items: [], repairedItemIds: [] },
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false
    });
    this.render({ force: true });
  }

  async #selectMulticlass(uuid) {
    const state = LevelUpDraftManager.getState(this.draft);
    const settings = LevelUpService.settings();
    if (!settings.allowMulticlassing) throw new Error("Multiclassing is disabled in Character Builder settings.");
    if (state.nativeComplete) throw new Error("Ask the GM to reset the pending Level Up before changing the advanced Class.");
    const option = this.registry.findOption(uuid);
    if (!option || option.type !== "class") throw new Error("The selected multiclass is unavailable from the enabled sources.");
    if (this.draft.items.some(item => item.type === "class" && item.system?.identifier === option.identifier)) {
      throw new Error(`${option.name} already exists on this Actor. Advance its existing Class row instead.`);
    }
    const prerequisite = LevelUpService.multiclassPrerequisite(this.draft, option);
    if (!prerequisite.qualified) throw new Error(prerequisite.message);
    const identity = this.multiclassPreview?.uuid === uuid ? this.multiclassPreview.identity : "standard";
    const variant = classVariants(option, this.registry).find(row => row.id === identity);
    if (identity !== "standard" && !variant) throw new Error("The selected Warcraft identity is no longer available.");
    const lockedResult = HitPointAdvancementService.assertClassSelectionAllowed(this.actor, {
      selectedClassIdentifier: option.identifier,
      targetClassLevel: 1
    }, { allowRetarget: Boolean(state.restartClassSelection) });
    await LevelUpDraftManager.setState(this.draft, {
      step: "hp",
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
      pendingAdvancements: [],
      featuresApplied: false,
      nativeComplete: false,
      subclassReviewRequired: false,
      subclassReviewComplete: false,
      subclassReviewItemId: null,
      itemGrantIntegrity: { items: [], repairedItemIds: [] },
      itemGrantReconciliation: { items: [], repairedItemIds: [] },
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false
    });
    this.render({ force: true });
  }

  async #resolveHitPoints(method) {
    this.busy = true;
    this.render({ force: true });
    await HitPointAdvancementService.resolve(this.draft, this.registry, method);
    this.busy = false;
    this.render({ force: true });
  }

  async #confirmHitPoints() {
    const state = LevelUpDraftManager.getState(this.draft);
    if (!state.hpResult) throw new Error("Roll the Hit Die or choose an available fixed Hit Point value first.");
    await LevelUpDraftManager.setState(this.draft, { step: "advancements" });
    this.render({ force: true });
  }

  async #runNativeAdvancements() {
    const current = LevelUpDraftManager.getState(this.draft);
    const identity = current.multiclass ? current.selectedWarcraftIdentity : this.element.querySelector('[name="warcraftIdentity"]:checked')?.value;
    this.busy = true;
    this.render({ force: true });
    const reading = await this.choiceReader.progression(this.draft, this.registry, current, this.#identity(current)).catch(() => null);
    if (reading) assertAnswered(reading);
    const result = await LevelUpAdvancementService.apply(this.draft, this.registry, identity);
    if (result.completed) {
      const state = LevelUpDraftManager.getState(this.draft);
      if (!state.subclassReviewRequired) await this.#enterChoices();
      ui.notifications.info(state.subclassReviewRequired
        ? "Subclass selected. Review its progression before continuing."
        : "Class Progression completed on the Level Up draft.");
    }
    this.busy = false;
    this.render({ force: true });
  }

  /** Skip what asks nothing: an Advancement without an open question, and an empty Spells & Features. */
  async #enterChoices() {
    const state = LevelUpDraftManager.getState(this.draft);
    if (state.pendingAdvancements?.length) {
      const { questions } = await this.choiceReader.features(this.draft, this.registry, state);
      if (questions.length) return;
      await LevelUpAdvancementService.applyFeatures(this.draft, this.registry);
    }
    await LevelUpRulesService.autoCompleteIfEmpty(this.actor, this.draft, this.registry);
  }

  async #saveFeatures() {
    this.busy = true;
    this.render({ force: true });
    const state = LevelUpDraftManager.getState(this.draft);
    assertAnswered(await this.choiceReader.features(this.draft, this.registry, state));
    const result = await LevelUpAdvancementService.applyFeatures(this.draft, this.registry);
    if (result.completed && !(await LevelUpRulesService.buildContext(this.actor, this.draft, this.registry)).hasChoices) {
      // Nothing else to choose: the same checks run, and Review comes next.
      await LevelUpRulesService.apply(this.actor, this.draft, this.registry, { get: () => null, getAll: () => [] });
    }
    this.busy = false;
    this.render({ force: true });
  }

  async #reopen(stage) {
    this.busy = true;
    this.render({ force: true });
    await LevelUpAdvancementService.reopen(this.draft, stage);
    this.choiceReader.clear();
    this.busy = false;
    this.render({ force: true });
  }

  async #continueSubclassReview() {
    const state = LevelUpDraftManager.getState(this.draft);
    if (!state.nativeComplete || !state.subclassReviewRequired) return;
    await LevelUpDraftManager.setState(this.draft, {
      subclassReviewRequired: false,
      subclassReviewComplete: true,
      step: "choices"
    });
    await this.#enterChoices();
    this.render({ force: true });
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
    notice.querySelector("[data-open-places-text]").textContent = `You can still prepare ${count} more spell${count === 1 ? "" : "s"}. An empty place can also be filled after a Long Rest.`;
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

  async #saveAdditionalRules() {
    const formData = new FormData(this.element);
    this.busy = true;
    await LevelUpRulesService.apply(this.actor, this.draft, this.registry, formData);
    this.busy = false;
    ui.notifications.info("Level Up spell and feature choices saved on the draft.");
    this.render({ force: true });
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
        context: "Level Up"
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
      title: "Commit Level Up",
      targetLevel: state.targetCharacterLevel,
      actorName: this.actor.name,
      percent: 0,
      stage: "Ready to Commit",
      detail: "The live Actor has not been changed yet."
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
      title: "Applying Level Up",
      percent: 1,
      stage: "Starting",
      detail: "Preparing the protected Level Up transaction."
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
        title: "Level Up Complete",
        percent: 100,
        stage: "Complete",
        detail: `${this.actor.name} reached character level ${result.history.targetCharacterLevel}.`
      };
      // The Milestone grant is intentionally consumed by the completed commit.
      // Do not force a full ApplicationV2 render here: _prepareContext would
      // correctly reject the now-consumed grant and turn a successful commit
      // into a false post-commit eligibility error. Update only the already
      // rendered protected-transaction dialog, then close normally.
      this.#renderCommitSuccessState();
      ui.notifications.info(`${this.actor.name} reached level ${result.history.targetCharacterLevel}.`);
      await new Promise(resolve => setTimeout(resolve, 700));
      this.draft = null;
      this.commitInProgress = false;
      this.busy = false;
      this.commitTransactionToken = null;
      this.commitDialog = null;
      this.#releaseCommitDialog();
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
        title: critical ? "Critical Rollback Failure" : "Level Up Not Applied",
        percent: 100,
        stage: critical ? "GM Intervention Required" : "Actor Restored",
        detail: critical
          ? "The Actor could not be verified after rollback. Character Builder changes are locked for this Actor until a GM restores or inspects it."
          : "The Level Up failed and the original Actor was restored. Restart and redo this Level Up.",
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
      label: "Level Up Commit",
      message: "Complete or cancel the Level Up transaction before using another window."
    });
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
    const confirmed = skipConfirmation || await this.#confirm({
      title: "Restart Class Selection",
      content: lock
        ? `<p>Discard the current Class, multiclass, and all later draft choices?</p><p><strong>The locked Hit Die result (${foundry.utils.escapeHTML(String(lock.result?.raw ?? "—"))} on ${foundry.utils.escapeHTML(lock.result?.denomination ?? lock.denomination ?? "Hit Die")}) will be preserved.</strong> You may reuse that number when it fits the newly selected Class Hit Die, or choose Average.</p>`
        : "<p>Discard the current Class, multiclass, and all later draft choices and return to Class selection?</p>",
      yes: "Restart Class Selection"
    });
    if (!confirmed) return;
    this.busy = true;
    this.render({ force: true });
    this.draft = await LevelUpDraftManager.restartClassSelection(this.actor);
    this.multiclassPreview = null;
    this.warcraftPicks.clear();
    this.busy = false;
    ui.notifications.info(lock
      ? "Class selection restarted. The locked Hit Die result was preserved."
      : "Class selection restarted.");
    this.render({ force: true });
  }

  async close(options = {}) {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      ui.notifications.warn("The Level Up commit is in progress and cannot be closed.");
      return this;
    }
    this.#releaseCommitDialog();
    return super.close(options);
  }

  async #subclassReviewContext(state) {
    const subclass = this.draft.items.get(state.subclassReviewItemId)
      ?? this.draft.items.find(item => item.type === "subclass"
        && (!item.system?.classIdentifier || item.system.classIdentifier === state.selectedClassIdentifier));
    if (!subclass) return null;

    const rawDescription = String(subclass.system?.description?.value ?? subclass.system?.description?.chat ?? "").trim();
    let description = rawDescription;
    try {
      description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(rawDescription, {
        async: true,
        relativeTo: subclass,
        secrets: Boolean(game.user?.isGM)
      }) ?? rawDescription;
    } catch (_error) {
      description = rawDescription;
    }

    const advancementData = Object.values(
      subclass.toObject?.().system?.advancement
      ?? subclass._source?.system?.advancement
      ?? subclass.system?.advancement
      ?? {}
    );
    const byLevel = new Map();
    for (const advancement of advancementData) {
      const level = Number(advancement?.level ?? 0);
      if (!Number.isFinite(level) || level <= 0) continue;
      const row = byLevel.get(level) ?? { level, entries: [] };
      const configuredItems = Object.values(advancement?.configuration?.items ?? {});
      const items = [];
      for (const configured of configuredItems) {
        const uuid = String((typeof configured === "string" ? configured : configured?.uuid) ?? "").trim();
        if (!uuid) continue;
        let document = null;
        try { document = await SourceResolver.linkedDocument(uuid, subclass); }
        catch (_error) { document = null; }
        items.push({
          uuid: document?.uuid ?? uuid,
          name: document?.name ?? "Unavailable Item",
          img: document?.img ?? "icons/svg/book.svg"
        });
      }
      row.entries.push({
        type: String(advancement?.type ?? "Advancement"),
        title: advancementName(advancement, advancement?.type ?? "Subclass Advancement"),
        items
      });
      byLevel.set(level, row);
    }

    const progression = [...byLevel.values()]
      .sort((a, b) => a.level - b.level)
      .map(row => ({
        ...row,
        current: row.level === Number(state.targetClassLevel),
        past: row.level < Number(state.targetClassLevel),
        future: row.level > Number(state.targetClassLevel)
      }));

    const grantedNowIds = new Set();
    for (const advancement of advancementData) {
      if (Number(advancement?.level ?? 0) !== Number(state.targetClassLevel)) continue;
      for (const id of Object.keys(advancement?.value?.added ?? {})) grantedNowIds.add(id);
    }
    const grantedNow = [...grantedNowIds]
      .map(id => this.draft.items.get(id))
      .filter(Boolean)
      .map(item => ({
        id: item.id,
        name: item.name,
        img: item.img,
        type: item.type
      }));

    return {
      id: subclass.id,
      uuid: subclass.uuid,
      name: subclass.name,
      img: subclass.img,
      identifier: subclass.system?.identifier ?? null,
      classIdentifier: subclass.system?.classIdentifier ?? state.selectedClassIdentifier,
      source: subclass.system?.source?.book ?? subclass.system?.source?.rules ?? "",
      description,
      progression,
      grantedNow,
      grantedNowCount: grantedNow.length,
      targetClassLevel: Number(state.targetClassLevel ?? 0)
    };
  }

  #reviewContext(state) {
    const sourceIds = new Set(this.actor.items.map(item => item.id));
    const draftIds = new Set(this.draft.items.map(item => item.id));
    const added = this.draft.items
      .filter(item => !sourceIds.has(item.id))
      .map(item => ({
        id: item.id,
        name: item.name,
        img: item.img,
        type: item.type
      }));
    const removed = this.actor.items
      .filter(item => !draftIds.has(item.id))
      .map(item => ({ id: item.id, name: item.name, img: item.img, type: item.type }));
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
        badges: AdvancementChoiceAnnotationService.getBadges(selectedClass)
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
      if (removedForward) details.push(`${removedForward} free-cast ${removedForward === 1 ? "Activity" : "Activities"} retired`);
      if (oldMax !== newMax || oldRecovery !== newRecovery) details.push("grant-specific uses/recovery removed or adjusted");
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
        change: "No target",
        name: item.name,
        img: item.img,
        invocation: "it improves no cantrip now",
        detail: "Go back to choose one, or choose it when you gain another Warlock level."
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
        change: "Changed",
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
        change: "Added",
        name: row.cantripName,
        img: row.cantripImg,
        invocation: row.invocationName,
        detail: `${row.invocationName} added to ${row.cantripName}`
      });
    }
    for (const [pairKey, row] of source) {
      if (draft.has(pairKey) || handledSource.has(pairKey) || withoutTarget.has(row.invocationKey)) continue;
      changes.push({
        change: "Removed",
        name: row.cantripName,
        img: row.cantripImg,
        invocation: row.invocationName,
        detail: `${row.invocationName} removed from ${row.cantripName}`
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
          invocationName: augment.name ?? augment.identifier ?? "Eldritch Invocation"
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
      const target = replacement.querySelector('[name="levelUp.replaceInvocation.target"]');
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
      const target = slot.querySelector("[data-invocation-target-row] select");
      const requiresTarget = changedInput.selectedOptions?.[0]?.dataset?.targetCantrip === "true";
      if (!changedInput.value || !requiresTarget) {
        if (target) target.value = "";
      }
    }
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
        const reason = minimumLevel > targetClassLevel ? `Requires Warlock Level ${minimumLevel}`
          : !meetsItemPrerequisites(prerequisites, projected) ? `Requires ${option.dataset.prerequisiteLabels}`
          : option.dataset.alreadyKnown === "true" ? "Already known"
          : duplicate ? "Already selected" : "";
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
    const targetRow = container.querySelector("[data-invocation-target-row]");
    if (targetRow) {
      targetRow.hidden = !requiresTarget;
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
    if (meta) meta.textContent = selectedOption.dataset.detailMeta ?? "Eldritch Invocation";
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
      if (duplicateSelection) reason = "Already selected as a new cantrip during this Level Up.";
      else if (!projectedAvailable) {
        reason = option.dataset.disabledReason
          || (projectableOwnership
            ? "Already known through an acquisition that survives this Level Up."
            : "This cantrip is not eligible for replacement.");
      }
      option.disabled = !eligible;
      option.textContent = reason ? `${baseLabel} — ${reason}` : baseLabel;
      if (identifier === current && eligible) currentValid = true;
    }
    if (current && !currentValid) addSelect.value = "";
  }

  #refreshInvocationTargetEligibility() {
    const root = this.element;
    const checkedPendingCantrips = new Set(
      [...root.querySelectorAll('input[name="levelUp.cantrips"][data-spell-identifier]:checked')]
        .map(input => input.dataset.spellIdentifier)
        .filter(Boolean)
    );
    const replacementCantrip = String(root.querySelector('[name="levelUp.replaceCantrip.add"]')?.value ?? "");
    if (replacementCantrip) checkedPendingCantrips.add(replacementCantrip);
    for (const identifier of this.#chosenTomeCantrips()) checkedPendingCantrips.add(identifier);
    const removeInvocationId = String(root.querySelector('[name="levelUp.replaceInvocation.remove"]')?.value ?? "");
    const removeCantripId = String(root.querySelector('[name="levelUp.replaceCantrip.remove"]')?.value ?? "");

    for (const select of root.querySelectorAll("[data-invocation-target-select]")) {
      const current = select.value;
      const invocation = select.closest("[data-invocation-slot],.cb-replacement-row")?.querySelector('[data-invocation-select],[name="levelUp.replaceInvocation.add"]')?.selectedOptions[0]?.dataset.identifier;
      const used = new Set([...root.querySelectorAll("[data-existing-target]")].filter(o=>o.value!==removeInvocationId && o.dataset.identifier===invocation)
        .map(o => this.#projectedTarget(o.value) ?? o.dataset.existingTarget));
      for (const option of [...select.options].slice(1)) {
        const identifier = option.dataset.cantripIdentifier ?? option.value;
        const pendingSelectable = option.dataset.pendingSelectable === "true";
        const pendingSelected = checkedPendingCantrips.has(identifier);
        const hasExisting = option.dataset.hasExistingAcquisition === "true";
        const acquisitions = WarlockProjectedCantripService.parseAcquisitions(option.dataset.acquisitionBindings ?? "");
        const existingSurvives = hasExisting && WarlockProjectedCantripService.hasSurvivingAcquisition(acquisitions, {
          removeInvocationId,
          removeCantripId
        });
        const allowed = !["agonizing-blast","repelling-blast","eldritch-spear"].includes(invocation)
          || (option.dataset.targetRules ?? "").split("|").includes(invocation);
        const visible = allowed && !used.has(identifier) && (existingSurvives || pendingSelectable || pendingSelected);
        const eligible = visible && (existingSurvives || pendingSelected);
        const baseLabel = option.dataset.baseLabel ?? option.textContent;
        option.hidden = !visible;
        option.style.display = visible ? "" : "none";
        option.disabled = !eligible;
        option.textContent = (pendingSelectable || pendingSelected) && !existingSurvives
          ? `${baseLabel} — ${pendingSelected ? "selected during this Level Up" : "choose this cantrip above first"}`
          : baseLabel;
      }
      const selected = [...select.options].find(option => option.value === current);
      if (current && (selected?.disabled || selected?.hidden)) select.value = "";
    }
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
   * below the swap that takes the cantrip away: its own, or the one of the Invocation that brought it.
   */
  #refreshInvocationRetargets() {
    const root = this.element;
    const value = name => String(root.querySelector(`[name="${name}"]`)?.value ?? "");
    const removals = { removeInvocationId: value("levelUp.replaceInvocation.remove"), removeCantripId: value("levelUp.replaceCantrip.remove") };
    const pending = new Set([...root.querySelectorAll('input[name="levelUp.cantrips"][data-spell-identifier]:checked')]
      .map(input => input.dataset.spellIdentifier).concat(value("levelUp.replaceCantrip.add"), this.#chosenTomeCantrips()).filter(Boolean));
    const rows = [...root.querySelectorAll("[data-invocation-retarget]")];
    let complete = true;
    for (const row of rows) {
      const { invocationRetarget: id, identifier } = row.dataset;
      const stale = row.dataset.stale === "true";
      const select = row.querySelector("select");
      const [current] = WarlockProjectedCantripService.parseAcquisitions(row.dataset.currentAcquisition);
      const leaves = change => !stale && !WarlockProjectedCantripService.acquisitionSurvives(current, change);
      const withInvocation = leaves({ removeInvocationId: removals.removeInvocationId });
      row.hidden = id === removals.removeInvocationId || !stale && !leaves(removals);
      const place = root.querySelector(`[data-invocation-retarget-place="${withInvocation ? "invocation" : "cantrip"}"]`);
      if (place && row.parentElement !== place) place.append(row);
      select.disabled = row.hidden;
      if (row.hidden) { select.value = ""; continue; }
      const taken = new Set(rows.filter(other => other !== row && other.dataset.identifier === identifier
        && other.dataset.invocationRetarget !== removals.removeInvocationId).map(other => this.#projectedTarget(other.dataset.invocationRetarget)));
      const open = [];
      for (const option of [...select.options].slice(1)) {
        const survives = option.dataset.hasExistingAcquisition === "true" && WarlockProjectedCantripService.hasSurvivingAcquisition(
          WarlockProjectedCantripService.parseAcquisitions(option.dataset.acquisitionBindings ?? ""), removals);
        const known = survives || pending.has(option.value);
        const reason = !known ? "choose this cantrip above first" : taken.has(option.value) ? "already improved by the same Invocation" : "";
        option.hidden = !known && (option.dataset.pendingSelectable !== "true" || option.value === row.dataset.currentIdentifier);
        option.disabled = Boolean(reason);
        option.textContent = `${option.dataset.baseLabel}${reason ? ` — ${reason}` : ""}`;
        if (!reason) open.push(option);
      }
      if (select.selectedOptions[0]?.disabled) select.value = "";
      if (!stale && open.length === 1) select.value = open[0].value;
      // While the other side of the swap is blank, the incoming cantrip may still be an eligible one.
      const waiting = !stale && !withInvocation && !value("levelUp.replaceCantrip.add");
      row.querySelector("[data-invocation-retarget-notice]").hidden = open.length > 0 || waiting;
      complete &&= stale || Boolean(select.value) || !open.length;
      row.classList.toggle("invalid", !stale && !select.value && open.length > 0);
    }
    return complete;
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
    for (const input of section.querySelectorAll('input[type="checkbox"]')) {
      if (!visible) input.checked = false;
      input.disabled = !visible || input.dataset.baseDisabled === "true";
    }
  }

  #refreshSpellSelectionState() {
    const root = this.element;
    const selectionRoot = root.querySelector("[data-spell-selection-root]");
    if (!selectionRoot) return;

    this.#hideOpenPlaces();
    this.#refreshCantripReplacementProjection();
    this.#refreshInvocationSelectionState();
    this.#refreshPactOfTheTomeVisibility();
    const retargetsComplete = this.#refreshInvocationRetargets();
    this.#refreshInvocationTargetEligibility();
    const metamagicComplete = this.#refreshMetamagicSelectionState(selectionRoot);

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
      if (card && duplicateDisabled) {
        card.title = selectedAsReplacement
          ? "Already selected as the replacement spell."
          : "Already selected through another spell choice.";
      } else if (card && !baseDisabled) card.removeAttribute("title");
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

    let everySectionComplete = true;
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
      const complete = selected === expected;
      const open = section.matches("[data-open-places-allowed]") ? Math.max(0, expected - selected) : 0;
      if (section.matches("[data-open-places-allowed]")) section.dataset.openPlaces = open;
      openSpells += open;
      section.classList.toggle("complete", complete);
      section.classList.toggle("invalid", selected > expected);
      everySectionComplete &&= complete || open > 0;
    }

    const pendingSpellIdentifiers = new Set(selectedControls.map(control => control.dataset.spellIdentifier).filter(Boolean));
    for (const control of selectionRoot.querySelectorAll('[data-managed-target-identifier][data-pending="true"]')) {
      const eligible = pendingSpellIdentifiers.has(control.dataset.managedTargetIdentifier);
      control.disabled = !eligible;
      if (!eligible) control.checked = false;
      const card = control.closest("[data-spell-option]");
      card?.classList.toggle("duplicate-disabled", !eligible);
      if (card) card.title = eligible ? "Selected during this Level Up." : "Select this spell in the Wizard spellbook choices above first.";
    }

    const preparationComplete = this.#refreshPreparation(selectionRoot, pendingSpellIdentifiers, bonusOwner);

    let managedSectionsComplete = true;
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
      const complete = hidden || selected === expected;
      section.classList.toggle("complete", !hidden && complete);
      section.classList.toggle("invalid", !hidden && selected > expected);
      managedSectionsComplete &&= complete;
    }

    let managedSelectsComplete = true;
    for (const select of selectionRoot.querySelectorAll("[data-managed-required-select]")) {
      managedSelectsComplete &&= Boolean(select.value);
      select.closest("[data-managed-select-section]")?.classList.toggle("invalid", !select.value);
    }

    let optionalPairsComplete = true;
    for (const section of selectionRoot.querySelectorAll("[data-optional-pair]")) {
      const remove = section.querySelector("[data-optional-pair-remove]");
      const add = section.querySelector("[data-optional-pair-add]");
      const complete = Boolean(remove?.value) === Boolean(add?.value);
      optionalPairsComplete &&= complete;
      section.classList.toggle("invalid", !complete);
    }

    let featureReplacementsComplete = true;
    for (const section of selectionRoot.querySelectorAll("[data-feature-replacement]")) {
      const remove = section.querySelector("[data-feature-replace-remove]");
      const add = section.querySelector("[data-feature-replace-add]");
      const selectedLevel = Number(remove?.selectedOptions?.[0]?.dataset.spellLevel ?? 0);
      const sameLevel = section.dataset.sameLevel === "true";
      if (sameLevel && add) {
        const current = add.value;
        for (const option of [...add.options].slice(1)) {
          const eligible = !selectedLevel || Number(option.dataset.spellLevel ?? 0) === selectedLevel;
          const picked = add.matches("[data-native-choice-swap]") && selectedByIdentifier.has(option.dataset.spellIdentifier);
          const reason = !eligible ? `requires level ${selectedLevel}` : picked ? "already selected" : option.dataset.disabledReason ?? "";
          option.disabled = Boolean(reason);
          option.textContent = `${option.dataset.baseLabel ?? option.textContent}${reason ? ` — ${reason}` : ""}`;
        }
        if (current && add.selectedOptions?.[0]?.disabled) add.value = "";
      }
      const complete = Boolean(remove?.value) === Boolean(add?.value);
      featureReplacementsComplete &&= complete;
      section.classList.toggle("invalid", !complete);
      this.#refreshSwapDetails(section, remove, add);
    }

    const expectedTotal = Number(selectionRoot.dataset.required ?? 0) + conditionalSpells - openSpells;
    const selectedTotal = selectedControls.length;
    const spellReplacementComplete = !replacement && !replacementRemove
      || Boolean(replacement?.value) === Boolean(replacementRemove?.value);

    let invocationComplete = true;
    const invocationSection = selectionRoot.querySelector("[data-invocation-selection-section]");
    if (invocationSection) {
      const slots = [...invocationSection.querySelectorAll("[data-invocation-slot]")];
      let selected = 0;
      for (const slot of slots) {
        const select = slot.querySelector('select[data-invocation-select]');
        const option = select?.selectedOptions?.[0];
        const requiresTarget = option?.dataset?.targetCantrip === "true";
        const target = slot.querySelector("[data-invocation-target-row] select");
        const valid = Boolean(select?.value) && !option?.disabled && (!requiresTarget || Boolean(target?.value));
        if (valid) selected++;
      }
      const expected = Number(invocationSection.dataset.required ?? slots.length);
      invocationComplete = selected === expected;
      invocationSection.querySelectorAll("[data-invocation-count]").forEach(node => {
        node.textContent = `${selected} / ${expected}`;
      });
      invocationSection.classList.toggle("complete", invocationComplete);
      invocationSection.classList.toggle("invalid", !invocationComplete && selected > 0);
    }

    const invocationReplacement = selectionRoot.querySelector("[data-invocation-replacement]");
    let invocationReplacementComplete = true;
    if (invocationReplacement) {
      const remove = invocationReplacement.querySelector('[name="levelUp.replaceInvocation.remove"]');
      const add = invocationReplacement.querySelector('[name="levelUp.replaceInvocation.add"]');
      const option = add?.selectedOptions?.[0];
      const requiresTarget = option?.dataset?.targetCantrip === "true";
      const target = invocationReplacement.querySelector("[data-invocation-target-row] select");
      invocationReplacementComplete = Boolean(remove?.value) === Boolean(add?.value)
        && (!add?.value || (!option?.disabled && (!requiresTarget || Boolean(target?.value))));
      invocationReplacement.classList.toggle("invalid", !invocationReplacementComplete);
    }

    const complete = refreshSourceFeatChoices(selectionRoot)
      && everySectionComplete
      && preparationComplete
      && managedSectionsComplete
      && managedSelectsComplete
      && optionalPairsComplete
      && featureReplacementsComplete
      && selectedTotal === expectedTotal
      && !conflict
      && spellReplacementComplete
      && invocationComplete
      && invocationReplacementComplete
      && metamagicComplete
      && retargetsComplete;
    selectionRoot.classList.toggle("complete", complete);
    selectionRoot.classList.toggle("invalid", !complete && (conflict || selectedTotal > expectedTotal || !spellReplacementComplete));

    const unfinishedSwap = this.#refreshSwapReasons(selectionRoot);
    const applyButton = selectionRoot.querySelector('[data-action="save-additional"]');
    if (applyButton && applyButton.dataset.busy !== "true") {
      applyButton.disabled = !complete;
      applyButton.title = unfinishedSwap;
    }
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
  #refreshSwapReasons(selectionRoot) {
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
      first ||= reason;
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
      if (control.dataset.alreadyKnown === "true") return "Already known";
      const minimumLevel = Number(control.dataset.minimumLevel ?? 0);
      if (minimumLevel > targetLevel) return `Requires Sorcerer Level ${minimumLevel}`;
      return "";
    };
    const prerequisiteReason = (control, available) => meetsItemPrerequisites(
      splitKeys(control.dataset.prerequisites), available
    ) ? "" : `Requires ${control.dataset.prerequisiteLabels}`;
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
          || (identifier === removeIdentifier ? "Cannot replace itself" : "")
          || (selectedIdentifiers.has(identifier) ? "Selected as a new option" : "")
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
        || (selectedAsReplacement ? "Already selected as the Metamagic replacement" : "")
        || prerequisiteReason(control, projected(choices));
      control.disabled = Boolean(reason) && !control.checked;
      const card = control.closest("[data-metamagic-option]");
      card?.classList.toggle("duplicate-disabled", Boolean(reason));
      if (card) {
        if (reason) card.title = reason;
        else card.removeAttribute("title");
      }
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
    const choice = foundry.utils.escapeHTML(error.choiceName ?? "The selected option");
    const reason = foundry.utils.escapeHTML(error.reason ?? error.message ?? "The native Advancement result is inconsistent.");
    const returnToChoices = error.returnStep === "choices";
    const returnLabel = error.actionLabel ?? (returnToChoices ? "Return to Spells & Features" : "Return to Class Progression");
    const content = error.concise
      ? `<div class="cb-structural-error"><p>${reason}</p></div>`
      : `<div class="cb-structural-error">
        <p><strong>${choice} cannot be applied safely.</strong></p>
        <p>${reason}</p>
        <p>The invalid choice was reverted to the pre-choice Draft snapshot. Return to the appropriate Character Builder step and choose a valid option.</p>
        <p><strong>Your live character has not been changed.</strong> The selected Class and locked Hit Die result are preserved.</p>
      </div>`;
    const DialogV2 = foundry.applications.api.DialogV2;
    if (DialogV2?.wait) {
      await DialogV2.wait({
        window: { title: error.title ?? "Native Choice Must Be Reopened", modal: true },
        content,
        buttons: [{ action: "return", label: returnLabel, icon: "fa-solid fa-rotate-left", default: true }],
        close: () => "return"
      });
    } else {
      await new Promise(resolve => {
        new Dialog({
          title: error.title ?? "Native Choice Must Be Reopened",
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
      additionalChoices: {},
      additionalComplete: false,
      commitReady: false,
      step: returnToChoices ? "choices" : "advancements"
    });
    if (!error.concise) {
      ui.notifications.warn(returnToChoices
        ? "The invalid choice was reverted. Return to Spells & Features and choose again."
        : "The invalid native choice was reverted. Reopen Class Progression and choose again.", { permanent: true });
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
        no: { label: "Cancel", icon: "fa-solid fa-xmark" }
      },
      fallback: () => new Promise(resolve => {
        new Dialog({
          title,
          content,
          buttons: {
            yes: { label: yes, callback: () => resolve(true) },
            no: { label: "Cancel", callback: () => resolve(false) }
          },
          default: "no",
          close: () => resolve(false)
        }).render(true);
      })
    });
  }
}
