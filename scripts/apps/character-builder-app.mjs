import { classVariants, warcraftClassPreview } from "../services/warcraft-class-preview.mjs";
import {
  MODULE_ID, ABILITIES, STANDARD_ARRAY, CUSTOM_ARRAY_SLOT_COUNT, MANUAL_ABILITY_MAXIMUM, POINT_BUY_COSTS, POINT_BUY_BUDGET, defaultSettings
} from "../constants.mjs";
import { SourceRegistry } from "../services/source-registry.mjs";
import { DraftManager } from "../services/draft-manager.mjs";
import { AdvancementService } from "../services/advancement-service.mjs";
import { EquipmentService } from "../services/equipment-service.mjs";
import { ShopService } from "../services/shop-service.mjs";
import { EquipmentShopApp } from "./equipment-shop-app.mjs";
import { SpellAccessService } from "../services/spell-access-service.mjs";
import { ValidationService } from "../services/validation-service.mjs";
import { SourceResolver } from "../services/source-resolver.mjs";
import { CustomBackgroundService, CUSTOM_BACKGROUND_UUID } from "../services/custom-background-service.mjs";
import { ItemGrantIntegrityService } from "../services/item-grant-integrity-service.mjs";
import { FeatureSpellOwnershipService } from "../services/feature-spell-ownership-service.mjs";
import { AlwaysPreparedSpellReconciliationService } from "../services/always-prepared-spell-reconciliation-service.mjs";
import { AdvancementChoiceAnnotationService } from "../services/advancement-choice-annotation-service.mjs";
import { firstValue } from "../utils/safe-collections.mjs";
import { CreationEditService } from "../services/creation-edit-service.mjs";
import { ProtectedTransactionDialogService } from "../services/protected-transaction-dialog-service.mjs";
import { NativeAdvancementBusyError, NativeAdvancementModalGuard } from "../services/native-advancement-modal-guard.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { AdvancementCompletionGateService } from "../services/advancement-completion-gate-service.mjs";
import { SourceFeatChoiceService } from "../services/source-feat-choice-service.mjs";
import { bindSourceFeatChoices, sourceFeatFormData } from "../utils/source-feat-choice-view.mjs";
import { CreationStepGateService } from "../services/creation-step-gate-service.mjs";
import { CreationPlanService } from "../services/creation-plan-service.mjs";
import { CreationBuildService, CreationReader } from "../services/creation-build-service.mjs";
import { CreationChoiceService } from "../services/creation-choice-service.mjs";
import { backgroundTiles, choiceColumn } from "../utils/creation-choice-view.mjs";
import { needsReload, StepProgress } from "../utils/step-progress.mjs";
import { ScreenHold } from "../utils/screen-hold.mjs";
import { connected, offline, workMark } from "../utils/pending-state.mjs";
import { bindIconPickers, focusField, refreshIconPickers } from "../utils/icon-picker.mjs";
import { StageWindow } from "../utils/stage-window.mjs";
import { setBlockReason } from "../utils/block-reason.mjs";
import { DetailsPanel } from "../utils/details-panel.mjs";
import { documentDetails } from "../utils/document-details.mjs";
import { t, tn } from "../utils/i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const ARRAY_METHODS = Object.freeze(["standardArray", "customArray", "roll"]);
const TextEditorImplementation = foundry.applications.ux.TextEditor.implementation;
const DETAILS = Object.freeze({
  source: `modules/${MODULE_ID}/templates/partials/source-preview.hbs`,
  document: `modules/${MODULE_ID}/templates/partials/stage-details.hbs`
});
const HEADINGS = Object.freeze({
  abilitiesBackground: ["CB.Common.AbilityScoresBackground", "CB.CharacterBuilder.SetTheBaseScoresChooseThe"],
  species: ["CB.CharacterBuilder.SelectSpecies", "CB.CharacterBuilder.ChooseOneSpeciesAndReviewIts"],
  originFeatures: ["CB.Common.OriginFeatures", "CB.CharacterBuilder.EverythingYourBackgroundAndYourSpecies"],
  class: ["CB.CharacterBuilder.SelectClass", "CB.CharacterBuilder.ChooseOneClassAndReviewIts"],
  classFeatures: ["CB.Common.ClassFeatures", "CB.CharacterBuilder.EverythingYourClassAsksYouTo"],
  spells: ["CB.Common.SpellSelection", "CB.CharacterBuilder.ChooseTheSpellsThatComeFrom"],
  equipment: ["CB.Common.StartingEquipment", "CB.CharacterBuilder.ChooseClassAndBackgroundEquipmentThen"],
  review: ["CB.CharacterBuilder.ReviewCharacter", "CB.CharacterBuilder.TheOriginalActorRemainsUnchangedUntil"]
});

export class CharacterBuilderApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instances = new Map();

  static open(actor, options = {}) {
    const key = actor?.uuid ?? actor?.id;
    const existing = key ? this.#instances.get(key) : null;
    if (existing) {
      // Its first draw is still on the way: a second click has nothing more to do.
      if (!existing.element) return existing;
      existing.stage.show();
      existing.render({ force: true });
      existing.bringToFront?.();
      existing.bringToTop?.();
      existing.stage.raise();
      return existing;
    }
    const app = new this(actor, options);
    if (key) this.#instances.set(key, app);
    app.render({ force: true });
    return app;
  }

  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    this.draft = null;
    this.registry = new SourceRegistry();
    this.previewUuid = null;
    this.previewKind = null;
    this.pendingClassIdentity = "standard";
    this.classSearch = "";
    this.reader = new CreationReader();
    this.closedGroups = new Set();
    this.pendingFocus = null;
    this.pendingPrimaryUuid = { species: null, class: null };
    this.pendingCharacterName = null;
    this.primarySelectionBusy = false;
    this.primaryListScroll = { species: 0, class: 0 };
    this.renderedStep = null;
    this.pendingStepScroll = null;
    this.busy = false;
    this.commitDialog = null;
    this.commitInProgress = false;
    this.commitTransactionToken = null;
    this.commitModalToken = null;
    this.rollBusy = false;
    this.abilityBackgroundBusy = false;
    this.spellAccessBusy = false;
    this.equipmentBusy = false;
    this.editConfirmationBusy = false;
    this.progress = new StepProgress(this);
    this.hold = new ScreenHold(this);
    this.recovered = false;
    this.stage = new StageWindow(this);
    this.details = new DetailsPanel(key => this.#details(key), panel => {
      for (const button of panel.querySelectorAll("[data-action]")) button.addEventListener("click", event => this.#act(event));
    });
    this.spellFilter = { search: "", school: "" };
  }

  static DEFAULT_OPTIONS = {
    id: "dnd5e-character-builder",
    classes: ["dnd5e-character-builder", "character-builder", "standard-form"],
    tag: "form",
    position: { width: 1240, height: 840 },
    window: { title: "CB.Common.CharacterBuilder", resizable: true }
  };

  static PARTS = {
    main: {
      template: `modules/${MODULE_ID}/templates/character-builder.hbs`,
      // Foundry keeps the place of these lists when the window draws again.
      scrollable: ["#cb-background-options", "#cb-spell-lists", ".cb-compact-abilities > .cb-stage-scroll", ".cb-stage-steps"]
    }
  };

  get id() {
    return `dnd5e-character-builder-${this.actor.id}`;
  }

  /** While a stage changes, the window draws once, when the next one is ready. */
  render(options = {}) {
    if (this.progress.holdsRender || needsReload()) return Promise.resolve(this);
    return this.hold.draw(() => this.#draw(options), { now: this.progress.active || Boolean(this.commitDialog) });
  }

  #draw(options) {
    const visibleStep = this.renderedStep;
    const targetStep = this.draft ? DraftManager.getBuildState(this.draft).step ?? "abilitiesBackground" : visibleStep;
    const content = this.element?.querySelector?.(".cb-step-content");
    if (visibleStep && targetStep === visibleStep && content) {
      this.pendingStepScroll = { step: visibleStep, top: content.scrollTop };
      if (["species", "class"].includes(visibleStep)) this.#rememberPrimaryListScroll(visibleStep);
    } else {
      this.pendingStepScroll = null;
    }
    return super.render(options);
  }

  async _prepareContext() {
    // Progress renders can outlive the draft that commit consumes.
    if (this.commitInProgress && this.lastCreationContext) {
      return { ...this.lastCreationContext, busy: true, commitInProgress: true, commitDialog: this.commitDialog };
    }
    this.draft ??= await DraftManager.getOrCreate(this.actor);
    await this.registry.load();
    this.draft = await CreationBuildService.prepare(this.actor, this.draft, this.registry);

    if (!this.recovered) await CreationBuildService.recover(this.draft);
    this.recovered = true;

    let state = DraftManager.getBuildState(this.draft);
    const migratedStep = this.#normalizeStep(state.step);
    const migratedCharacterName = String(state.characterName ?? this.actor.name ?? "").trim() || t("CB.CharacterBuilder.PlayerCharacter");
    if (migratedStep !== state.step || !state.characterName) {
      await DraftManager.setBuildState(this.draft, {
        step: migratedStep,
        characterName: migratedCharacterName
      });
      state = DraftManager.getBuildState(this.draft);
    }

    const settings = this.#settings();
    // The budget comes from the class and the background, so it waits for both.
    if (CreationPlanService.classApplied(this.draft, state)) {
      await EquipmentService.synchronizeDraftBudget(this.draft, this.registry, settings);
    }
    await this.#dropDisabledSelections();
    state = DraftManager.getBuildState(this.draft);
    const step = state.step ?? "abilitiesBackground";
    const background = this.draft.items.find(item => item.type === "background") ?? null;
    const characterClass = this.draft.items.find(item => item.type === "class") ?? null;

    const selectedBackgroundUuid = state.selectedBackgroundUuid ?? null;

    let preview = null;
    const primaryStep = ["species", "class"].includes(step) ? step : null;
    if (!primaryStep || this.previewKind !== primaryStep) {
      this.previewUuid = null;
      this.previewKind = null;
    }
    if (this.previewUuid && !this.registry.isUuidAllowed(this.previewUuid)) {
      this.previewUuid = null;
      this.previewKind = null;
    }
    if (this.previewUuid) preview = await this.registry.enrichDocument(this.previewUuid);
    if (!preview && primaryStep) {
      const fallbackUuid = CreationPlanService.uuid(state, primaryStep);
      if (fallbackUuid) preview = await this.registry.enrichDocument(fallbackUuid);
    }

    const enabledMethods = Object.entries(settings.abilityMethods ?? {})
      .filter(([, enabled]) => enabled)
      .map(([id]) => ({ id, label: this.#abilityMethodLabel(id) }));
    const effectiveMethod = this.#abilityMethod(state, settings);
    // The questions of the background count on the scores that the screen shows.
    if (!state.abilitiesSaved) state = this.#abilityState(state, settings);

    const backgroundSource = selectedBackgroundUuid
      ? await this.#resolveBackgroundDocument(selectedBackgroundUuid)
      : null;
    const usesArrayMethod = ARRAY_METHODS.includes(effectiveMethod);
    const abilitySlotDefinitions = this.#abilitySlots(effectiveMethod, settings, state);
    const methodArraySlots = usesArrayMethod
      ? CreationEditService.normalizeAbilityArraySlots(
        abilitySlotDefinitions,
        state.abilityArraySlots?.[effectiveMethod] ?? [],
        state.abilitySlotAssignments?.[effectiveMethod] ?? {}
      )
      : [];
    const methodAssignments = CreationEditService.assignmentsFromArraySlots(methodArraySlots);

    // One-way migration and repair for pre-v0.9.8i Drafts. The live source of
    // truth is now slot -> assignedAbility. The old ability -> slot object is
    // kept only as a derived compatibility mirror.
    if (usesArrayMethod) {
      const rawMethodSlots = foundry.utils.deepClone(state.abilityArraySlots?.[effectiveMethod] ?? []);
      const rawMethodAssignments = foundry.utils.deepClone(state.abilitySlotAssignments?.[effectiveMethod] ?? {});
      if (JSON.stringify(methodArraySlots) !== JSON.stringify(rawMethodSlots)
          || JSON.stringify(methodAssignments) !== JSON.stringify(rawMethodAssignments)) {
        const allArraySlots = foundry.utils.deepClone(state.abilityArraySlots ?? {});
        const allAssignments = foundry.utils.deepClone(state.abilitySlotAssignments ?? {});
        allArraySlots[effectiveMethod] = methodArraySlots;
        allAssignments[effectiveMethod] = methodAssignments;
        state = DraftManager.stageBuildState(this.draft, {
          abilityArraySlots: allArraySlots,
          abilitySlotAssignments: allAssignments,
          baseAbilities: CreationEditService.baseAbilitiesFromArraySlots(methodArraySlots)
        });
      }
    }

    const baseAbilities = usesArrayMethod
      ? CreationEditService.baseAbilitiesFromArraySlots(methodArraySlots)
      : this.#methodBaseAbilities(effectiveMethod, state);
    const pointBuy = this.#pointBuySummary(baseAbilities);
    const choices = await this.#choiceContext(step, state);
    const bonusQuestion = choices.background?.questions.find(question => question.kind === "asi" && question.owners.length === 1) ?? null;
    const bonusPoints = bonusQuestion ? bonusQuestion.count - bonusQuestion.selected.length : 0;
    this.abilityScreen = { method: effectiveMethod, bonusQuestion, fixed: choices.background?.fixedAbilities };

    const abilities = this.#abilityRows({ method: effectiveMethod, baseAbilities, slots: methodArraySlots, bonusQuestion,
      fixed: choices.background?.fixedAbilities });

    const backgroundGroups = [
      { id: "custom", label: "CUSTOM", items: [CustomBackgroundService.option(this.registry)] },
      ...this.registry.optionsByType("background")
    ].map(group => ({
      ...group,
      items: group.items.map(item => ({ ...item, selected: item.uuid === selectedBackgroundUuid }))
    }));
    const selectedBackgroundOption = backgroundGroups
      .flatMap(group => group.items)
      .find(item => item.uuid === selectedBackgroundUuid) ?? null;

    let backgroundSelection = null;
    if (backgroundSource) {
      const description = await TextEditorImplementation.enrichHTML(backgroundSource.system?.description?.value ?? "", {
        async: true,
        relativeTo: backgroundSource,
        secrets: true
      });
      backgroundSelection = {
        uuid: selectedBackgroundUuid,
        name: backgroundSource.name,
        img: backgroundSource.img,
        description,
        tiles: backgroundTiles(choices.background),
        sourceLabel: CustomBackgroundService.isCustom(selectedBackgroundUuid)
          ? "CUSTOM"
          : this.registry.findOption(selectedBackgroundUuid)?.sourceLabel ?? t("CB.Common.EnabledSource")
      };
    }

    const editingStages = CreationEditService.editingStages(state);
    const equipmentState = state.equipment ?? {};
    const equipmentPanels = [characterClass, background].filter(Boolean).map(item =>
      EquipmentService.buildPanel(item, this.registry, this.draft, equipmentState[item.id] ?? {})
    );
    if (step === "equipment") await EquipmentService.resolvePanelItems(equipmentPanels, this.registry);
    const shoppingCart = await ShopService.context(this.draft, this.registry, { view: "committed" });
    const spellAccess = await SpellAccessService.buildContext(this.draft, this.registry);

    const steps = CreationStepGateService.decorateSteps(this.draft, state, step);
    if (spellAccess.noSpellcasting && CreationPlanService.classApplied(this.draft, state)) {
      steps.find(entry => entry.id === "spells").statusLabel = t("CB.CharacterBuilder.NotNeeded");
    }
    const complete = CreationStepGateService.completion(this.draft, state);
    const canCommit = stage => CreationStepGateService.canCommit(this.draft, state, stage);
    const activeStepGate = steps.find(entry => entry.id === step) ?? steps[0];

    const selectedSpeciesUuid = CreationPlanService.uuid(state, "species");
    const selectedClassUuid = CreationPlanService.uuid(state, "class");
    const pendingSpeciesUuid = this.pendingPrimaryUuid.species;
    const pendingClassUuid = this.pendingPrimaryUuid.class;
    const effectiveSpeciesUuid = pendingSpeciesUuid ?? selectedSpeciesUuid;
    const effectiveClassUuid = pendingClassUuid ?? selectedClassUuid;
    const decoratePrimaryGroups = (groups, committedUuid, pendingUuid, effectiveUuid) => groups.map(group => ({
      ...group,
      items: group.items.map(item => ({
        ...item,
        committed: item.uuid === committedUuid,
        pending: Boolean(pendingUuid && item.uuid === pendingUuid && item.uuid !== committedUuid),
        checked: item.uuid === effectiveUuid
      }))
    }));

    const committedIdentity = state.selectedClassIdentity ?? "standard";
    const identity = pendingClassUuid ? this.pendingClassIdentity : committedIdentity;
    const classGroups = decoratePrimaryGroups(this.registry.optionsByType("class"), selectedClassUuid, pendingClassUuid, effectiveClassUuid);
    if (step === "class") {
      for (const group of classGroups) {
        for (const row of group.items) {
          const children = classVariants(row, this.registry);
          row.expanded = row.checked;
          row.hasVariants = Boolean(children.length);
          row.variants = children.map(child => ({ ...child, uuid: row.uuid, expanded: row.expanded,
            checked: row.expanded && child.id === identity,
            search: (row.name + " " + child.name + ` ${t("CB.CharacterBuilder.Warcraft")}`).toLowerCase() }));
          if (children.length) {
            row.search += " " + children.map(child => child.name.toLowerCase()).join(" ");
            row.checked &&= identity === "standard";
          }
        }
      }
      if (preview?.uuid === effectiveClassUuid) preview = await warcraftClassPreview(preview, identity, this.registry);
    }

    const nextStep = (save, saved, blocked, open = "", kind = null) => ({ save, kind, action: saved ? "continue" : save,
      disabled: saved ? !canCommit(step) : blocked, ready: saved || !blocked && !open,
      label: CreationStepGateService.LABELS[CreationStepGateService.ORDER[CreationStepGateService.ORDER.indexOf(step) + 1]] ?? t("CB.Common.Review"),
      note: saved ? t("CB.CharacterBuilder.ThisStageIsComplete") : open || (!canCommit(step) ? t("CB.CharacterBuilder.CompleteThePreviousStagesFirst") : t("CB.Common.EverythingIsChosen")) });
    const featuresNote = choices.left ? tn("CB.Common.ChoicesLeft", choices.left, { left: choices.left }) : choices.error ? t("CB.Common.AChoiceIsNotValid") : choices.complete ? "" : t("CB.CharacterBuilder.SomethingIsStillOpen");
    const speciesDone = complete.species && !pendingSpeciesUuid;
    const classDone = complete.class && !pendingClassUuid;
    const spellsDone = Boolean(state.spellAccessSaved && !editingStages.spells);
    const next = {
      abilitiesBackground: () => nextStep("save-abilities-background", complete.abilitiesBackground, this.abilityBackgroundBusy
        || !selectedBackgroundUuid || Boolean(choices.background && bonusPoints),
      !selectedBackgroundUuid ? t("CB.CharacterBuilder.ChooseABackground2") : choices.background && bonusPoints ? tn("CB.CharacterBuilder.BonusPointsLeft", bonusPoints, { bonusPoints }) : ""),
      species: () => nextStep("confirm-primary", speciesDone, this.primarySelectionBusy || !effectiveSpeciesUuid || !canCommit("species"),
        effectiveSpeciesUuid ? "" : t("CB.CharacterBuilder.ChooseASpecies"), "species"),
      originFeatures: () => nextStep("save-origin-features", complete.originFeatures,
        this.primarySelectionBusy || !canCommit("originFeatures") || choices.left > 0 || !choices.complete, featuresNote),
      class: () => nextStep("confirm-primary", classDone, this.primarySelectionBusy || !effectiveClassUuid || !canCommit("class"),
        effectiveClassUuid ? "" : t("CB.CharacterBuilder.ChooseAClass"), "class"),
      classFeatures: () => nextStep("save-class-features", complete.classFeatures,
        this.primarySelectionBusy || !canCommit("classFeatures") || choices.left > 0 || !choices.complete, featuresNote),
      spells: () => nextStep("save-spell-access", spellsDone, this.spellAccessBusy || !characterClass || !canCommit("spells")),
      equipment: () => {
        const checkout = Boolean(shoppingCart.overspent || shoppingCart.checkoutRequired);
        const button = nextStep("save-equipment", Boolean(state.equipmentSaved && !editingStages.equipment), this.equipmentBusy,
          checkout ? t("CB.CharacterBuilder.ReturnToTheShopAndComplete") : "");
        return { ...button, disabled: this.equipmentBusy || checkout || !canCommit("equipment"), ready: button.ready && !checkout };
      }
    }[step]?.() ?? null;

    return this.lastCreationContext = {
      next,
      heading: { title: t(HEADINGS[step][0]), intro: t(HEADINGS[step][1]) },
      detailsKey: this.#detailsKey(step, { selectedBackgroundUuid, preview, identity }),
      spellFilter: this.spellFilter,
      choices, bonusPoints,
      bonusTotal: bonusQuestion?.count ?? 0,
      sourceFeats: choices.sourceFeats ?? { active: false },
      originFeaturesConfirmed: complete.originFeatures,
      classFeaturesConfirmed: complete.classFeatures,
      actor: this.actor,
      draft: this.draft,
      state,
      characterName: this.pendingCharacterName ?? state.characterName ?? this.actor.name,
      step,
      steps,
      stepStatus: activeStepGate?.status ?? "current",
      stepBrowseOnly: activeStepGate?.browseOnly === true,
      stepCurrent: activeStepGate?.current === true,
      stepMissingPrerequisites: activeStepGate?.missingLabels ?? [],
      build: this.#buildNames(state),
      characterClass,
      preview,
      previewKind: this.previewKind ?? ({ race: "species", class: "class" }[preview?.type] ?? null),
      speciesGroups: decoratePrimaryGroups(
        this.registry.optionsByType("race"), selectedSpeciesUuid, pendingSpeciesUuid, effectiveSpeciesUuid
      ),
      backgroundGroups,
      selectedBackgroundUuid,
      selectedBackgroundOption,
      backgroundSelection,
      classGroups,
      classSearch: this.classSearch,
      abilities,
      abilityMethod: effectiveMethod,
      editingStages,
      enabledMethods,
      rollSets: (state.rollSets ?? []).map((values, index) => ({
        index,
        label: t("CB.CharacterBuilder.Set", { index: index + 1 }),
        valuesText: values.join(", "),
        selected: state.selectedRollSet != null && Number(state.selectedRollSet) === index
      })),
      selectedRollSet: state.selectedRollSet,
      rollLimit: this.#rollConfiguration(settings).limit,
      rollStatus: this.#rollStatus(settings, state.rollSets ?? []),
      canRollMore: !this.rollBusy && this.#canRollMore(settings, state.rollSets ?? []),
      pointBuy,
      spellAccess: { ...spellAccess, ...this.#spellLists(spellAccess) },
      equipmentPanels,
      shoppingCart,
      review: this.#reviewContext(),
      canFinalize: CreationStepGateService.canCommit(this.draft, state, "review"),
      busy: this.busy,
      commitDialog: this.commitDialog,
      commitInProgress: this.commitInProgress
    };
  }

  /** One row per ability. The screen is drawn from it, and a click on + or − shows its numbers at once. */
  #abilityRows({ method, baseAbilities, slots = [], bonusQuestion, fixed }) {
    const pointBuy = this.#pointBuySummary(baseAbilities);
    const bonusPoints = bonusQuestion ? bonusQuestion.count - bonusQuestion.selected.length : 0;
    return ABILITIES.map(ability => {
      const selectedSlot = slots.find(slot => slot.assignedAbility === ability.key) ?? null;
      const selectedSlotId = selectedSlot?.id ?? null;
      const rawBase = Number(baseAbilities[ability.key] ?? 8);
      const base = selectedSlot ? selectedSlot.value : rawBase;
      const hasAssignedSlot = Boolean(selectedSlot);
      const nextCost = base < 15 ? POINT_BUY_COSTS[base + 1] - POINT_BUY_COSTS[base] : Infinity;
      const chosenBonus = bonusQuestion?.selected.filter(value => value === ability.key).length ?? 0;
      const bonus = chosenBonus + Number(bonusQuestion?.fixed?.[ability.key] ?? fixed?.[ability.key] ?? 0);
      const offered = bonusQuestion?.options.some(option => option.value === ability.key && !option.reason) ?? false;
      const final = base + bonus;
      const usesSelect = ARRAY_METHODS.includes(method);
      return {
        ...ability,
        base: usesSelect && !hasAssignedSlot ? null : base,
        bonus, offered,
        canRemoveBonus: chosenBonus > 0,
        canAddBonus: offered && bonusPoints > 0 && chosenBonus < bonusQuestion.cap && final < bonusQuestion.maximum[ability.key],
        final: usesSelect && !hasAssignedSlot ? null : final,
        pointBuy: method === "pointBuy",
        icon: CONFIG.DND5E.abilities?.[ability.key]?.icon ?? "",
        usesSelect,
        unassigned: usesSelect && !hasAssignedSlot,
        usesInput: method === "manual",
        canDecrease: base > 8,
        canIncrease: base < 15 && pointBuy.remaining >= nextCost,
        options: slots.map(slot => ({
          id: slot.id,
          value: slot.value,
          label: CreationEditService.optionLabel(slot, slots, ability.key),
          selected: slot.id === selectedSlotId
        }))
      };
    });
  }

  /** What the visible stage asks, read from the selected sources. */
  async #choiceContext(step, state) {
    const read = async kind => {
      const reading = await this.reader[kind](this.draft, state, this.registry);
      CreationPlanService.place(state, [...reading?.questions ?? [], ...reading?.firstLevel?.questions ?? []]);
      return reading;
    };
    const result = { left: 0, complete: false, columns: [], error: "" };
    try {
      if (step === "abilitiesBackground") {
        result.background = await read("background");
      } else if (step === "originFeatures") {
        const [background, species] = [await read("background"), await read("species")];
        const sourceFeats = species ? await SourceFeatChoiceService.buildContext(species.actor, this.registry) : { active: false };
        const names = this.#buildNames(state);
        result.columns = [
          { column: await choiceColumn(background, { extra: species?.firstLevel, name: names.background }), empty: t("CB.CharacterBuilder.ChooseABackgroundFirst") },
          { column: await choiceColumn(species, { name: names.species }), empty: t("CB.CharacterBuilder.ChooseASpeciesFirst") }
        ];
        result.sourceFeats = sourceFeats;
        result.nothing = !sourceFeats.active && result.columns.every(row => row.column && !row.column.groups.length);
      } else if (step === "classFeatures") {
        const reading = await read("class");
        const names = this.#buildNames(state);
        result.column = await choiceColumn(reading, { name: names.class, img: names.classImg });
        result.columns = [{ column: result.column }];
        result.nothing = Boolean(result.column && !result.column.groups.length);
      }
      const columns = result.columns.map(row => row.column);
      for (const group of columns.flatMap(column => column?.groups ?? [])) group.closed = this.closedGroups.has(group.id);
      result.left = columns.reduce((sum, column) => sum + (column?.left ?? 0), 0);
      result.complete = columns.length > 0 && columns.every(column => column?.complete);
    } catch (error) {
      CreationChoiceService.warn(error);
      result.error = error.message;
    }
    return result;
  }

  /** A source that the GM disabled after it was selected cannot stay selected. */
  async #dropDisabledSelections() {
    const state = DraftManager.getBuildState(this.draft);
    const changes = {};
    for (const [kind, field, saved] of [["background", "selectedBackgroundUuid", "abilitiesSaved"],
      ["species", "selectedSpeciesUuid", "speciesSaved"], ["class", "selectedClassUuid", "classSaved"]]) {
      const uuid = CreationPlanService.uuid(state, kind);
      if (!uuid || CustomBackgroundService.isCustom(uuid) || uuid.startsWith("Actor.") || this.registry.isUuidAllowed(uuid)) continue;
      Object.assign(changes, { [field]: null, [saved]: false });
    }
    if (Object.keys(changes).length) DraftManager.stageBuildState(this.draft, changes);
  }

  #buildNames(state) {
    const name = kind => {
      const uuid = CreationPlanService.uuid(state, kind);
      if (!uuid) return "";
      if (CustomBackgroundService.isCustom(uuid)) return t("CB.Common.CustomBackground");
      return this.registry.findOption(uuid)?.name ?? fromUuidSync(uuid)?.name ?? "";
    };
    const option = this.registry.findOption(CreationPlanService.uuid(state, "class"));
    const variant = option && state.selectedClassIdentity !== "standard"
      ? classVariants(option, this.registry).find(row => row.id === state.selectedClassIdentity) : null;
    return { background: name("background"), species: name("species"), class: variant?.name ?? name("class"), classImg: variant?.img ?? null };
  }

  /** What the column of details shows before the player points at another option. */
  #detailsKey(step, { selectedBackgroundUuid, preview, identity }) {
    if (step === "abilitiesBackground") return selectedBackgroundUuid ?? "";
    if (!preview) return "";
    return step === "class" && identity !== "standard" ? `${preview.uuid}|${identity}` : preview.uuid;
  }

  /** The text of an option that the player points at. It changes nothing in the draft. */
  async #details(key) {
    const { renderTemplate } = foundry.applications.handlebars;
    const { step } = this.lastCreationContext;
    const [uuid, identity] = key.split("|");
    if (["species", "class"].includes(step)) {
      let preview = await this.registry.enrichDocument(uuid);
      if (preview && step === "class") preview = await warcraftClassPreview(preview, identity ?? "standard", this.registry);
      return preview ? renderTemplate(DETAILS.source, { preview }) : "";
    }
    const document = step === "abilitiesBackground" ? await this.#resolveBackgroundDocument(uuid) : await fromUuid(uuid);
    if (!document) return "";
    const kind = document.type === "background"
      ? CustomBackgroundService.isCustom(uuid) ? t("CB.Common.CustomBackground") : this.registry.findOption(uuid)?.sourceLabel ?? "" : null;
    return renderTemplate(DETAILS.document, { details: await documentDetails(document, { kind }) });
  }

  /** The lists of the Spells screen, for its counters and its filter. */
  #spellLists(access) {
    const book = access.model === "spellbook";
    const lists = [access.needsCantripChoice && ["CB.Stage.Cantrips", access.cantripGroups],
      access.needsSpellChoice && [book ? "CB.Stage.Spellbook" : "CB.Stage.Spells", access.spellGroups],
      access.needsPreparedChoice && ["CB.Stage.Prepared", access.preparedGroups]].filter(Boolean);
    const ids = new Set(lists.flatMap(([, groups]) => groups ?? []).flatMap(group => group.items).map(item => item.system?.school).filter(Boolean));
    const schools = [...ids].map(id => ({ id, icon: CONFIG.DND5E.spellSchools?.[id]?.icon ?? "", label: CONFIG.DND5E.spellSchools?.[id]?.label ?? id })).sort((left, right) => left.label.localeCompare(right.label));
    return { lists: lists.map(([key]) => ({ label: t(key) })), schools, asksNothing: !lists.length };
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

  _onRender() {
    const root = this.element;
    this.stage.bind();
    this.hold.bind(root);
    bindIconPickers(root);
    this.#bindChoices(root);

    const characterNameInput = root.querySelector('[name="characterName"]');
    characterNameInput?.addEventListener("input", event => {
      this.pendingCharacterName = event.currentTarget.value;
    });
    characterNameInput?.addEventListener("change", event => {
      this.#storeCharacterName(event.currentTarget.value);
    });

    root.querySelectorAll("[data-action]").forEach(element => {
      element.addEventListener("click", event => this.#act(event));
    });

    root.querySelectorAll("[data-filter-target]").forEach(input => {
      input.addEventListener("input", () => this.#filterOptions(input.dataset.filterTarget));
    });
    root.querySelectorAll("[data-filter-school]").forEach(select => {
      select.addEventListener("change", () => this.#filterOptions(select.dataset.filterSchool));
    });

    root.querySelectorAll('[name="abilityMethod"]').forEach(input => {
      input.addEventListener("change", async event => {
        if (this.abilityBackgroundBusy || NativeAdvancementModalGuard.busy) {
          NativeAdvancementModalGuard.focusActive();
          return this.render({ force: true });
        }
        this.#changeAbilityMethod(event.currentTarget);
      });
    });

    root.querySelectorAll('[name^="abilities."]').forEach(input => {
      input.addEventListener("change", async event => {
        if (this.abilityBackgroundBusy || NativeAdvancementModalGuard.busy) {
          NativeAdvancementModalGuard.focusActive();
          return this.render({ force: true });
        }

        const control = event.currentTarget;
        const ability = control.name.replace(/^abilities\./, "");
        if (control.tagName === "SELECT") this.#storeAbilitySlotAssignment(ability, control.value);
        else this.#storeManualAbility(ability, control);
      });
    });

    const scores = [...root.querySelectorAll('.cb-ability-table [name^="abilities."]')];
    scores.forEach((field, index) => field.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const next = scores[index + 1];
      if (!next) return field.blur();
      next.focus();
      next.select?.();
    }));

    root.querySelectorAll('input[name="pendingSpecies"], input[name="pendingClass"]').forEach(input => {
      input.addEventListener("click", async event => {
        event.preventDefault();
        await this.#handlePrimarySelectionAttempt(event.currentTarget);
      });
    });

    root.querySelectorAll('input[name^="spellAccess."][type="checkbox"]').forEach(input => {
      input.addEventListener("change", async () => {
        if (this.spellAccessBusy) return this.render({ force: true });
        const allowed = await this.#authorizeConfirmedStageChange("spells", {
          choiceLabel: t("CB.Common.SpellSelection")
        });
        if (!allowed) return this.render({ force: true });
        this.hold.choice(t("CB.CharacterBuilder.SpellChoice"));
        this.#storeVisibleSpellSelections();
        // The prepared spells of a spellbook are picked among the ones in the book.
        if (input.name === "spellAccess.spells" && this.lastCreationContext?.spellAccess?.model === "spellbook") return this.render({ force: true });
        this.#updateSpellCounters();
        this.hold.settled();
      });
    });
    this.#updateSpellCounters();
    this.#bindSpellCardDetails(root);
    root.querySelectorAll('[name^="equipment."]').forEach(input => {
      input.addEventListener("change", async () => {
        if (this.equipmentBusy) return this.render({ force: true });
        const allowed = await this.#authorizeConfirmedStageChange("equipment", {
          choiceLabel: t("CB.Common.StartingEquipment")
        });
        if (!allowed) return this.render({ force: true });
        this.hold.choice(t("CB.CharacterBuilder.EquipmentChoice"));
        this.#refreshEquipmentVisibility();
        await this.#captureEquipmentSelection();
        this.render({ force: true });
      });
    });
    this.#refreshEquipmentVisibility();
    for (const list of ["#cb-class-options", "#cb-spell-lists"]) this.#filterOptions(list);
    refreshIconPickers(root);
    this.#restorePrimaryListScroll();
    this.#restoreStepScroll();
    this.details.bind(root, this.lastCreationContext.step);
  }

  #bindChoices(root) {
    for (const select of root.querySelectorAll("select[data-choice-key]")) {
      select.addEventListener("change", () => this.#storeChoice(select));
    }
    for (const box of root.querySelectorAll("input[data-choice-key]")) {
      box.addEventListener("change", () => this.#storeChoice(box));
    }
    for (const group of root.querySelectorAll("details[data-choice-group]")) {
      group.addEventListener("toggle", () => this.closedGroups[group.open ? "delete" : "add"](group.dataset.choiceGroup));
    }
    if (this.pendingFocus) {
      const { key, index } = this.pendingFocus;
      this.pendingFocus = null;
      const field = [...root.querySelectorAll("select[data-choice-key]")].find(row => row.dataset.choiceKey === key && row.dataset.index === index);
      if (field) focusField(field);
    }

    // A feat whose module asks for its choices in a window of its own: CB shows the same choices here.
    if (!root.querySelector("[data-source-feat-section]")) return;
    const saved = new Map(DraftManager.getBuildState(this.draft).sourceFeatAnswers ?? []);
    for (const select of root.querySelectorAll('select[name^="sourceFeat."]')) {
      const value = saved.get(select.name);
      if (value && [...select.options].some(option => option.value === value && !option.disabled)) select.value = value;
      select.disabled ||= Boolean(root.querySelector(".cb-browse-only-notice"));
    }
    const confirm = root.querySelector('[data-action="save-origin-features"]');
    let ready = false;
    bindSourceFeatChoices(root, complete => {
      if (confirm) confirm.disabled ||= !complete;
      if (!ready) return;
      DraftManager.stageBuildState(this.draft, { sourceFeatAnswers: this.#sourceFeatAnswers() });
      this.render({ force: true });
    });
    ready = true;
  }

  #sourceFeatAnswers() {
    return [...sourceFeatFormData(this.element)].filter(([, value]) => value);
  }

  /** One dropdown changed. The screen follows at once, and the answer is saved with the others on Continue. */
  #storeChoice(control) {
    const { choiceKey: key, index } = control.dataset;
    const stage = DraftManager.getBuildState(this.draft).step;
    if (this.primarySelectionBusy || !this.#allowStageCommit(stage)) return this.render({ force: true });
    this.hold.choice(control.getAttribute("aria-label") || t("CB.Common.Choice"));
    const lists = [...this.element.querySelectorAll("[data-choice-key]")]
      .filter(row => row.dataset.choiceKey === key && (row.type !== "checkbox" || row.checked)).map(row => row.value);
    DraftManager.stageBuildState(this.draft, CreationPlanService.answerChanges(DraftManager.getBuildState(this.draft), key, lists));
    if (control.tagName === "SELECT") this.pendingFocus = { key, index };
    this.render({ force: true });
  }

  /** + and − of the Background bonus. Every click counts from what the previous one left, not from what is drawn. */
  #adjustBonus(ability, delta) {
    const question = this.abilityScreen?.bonusQuestion;
    if (!question) return;
    const state = this.#abilityState(DraftManager.getBuildState(this.draft));
    const base = this.#methodBaseAbilities(state.abilityMethod, state);
    const selected = [];
    const add = value => {
      const option = question.options.find(row => row.value === value);
      const added = selected.filter(row => row === value).length;
      if (!option || option.notOffered || selected.length >= question.count || added >= question.cap
        || Number(base[value] ?? 8) + Number(question.fixed?.[value] ?? 0) + added >= question.maximum[value]) return false;
      return selected.push(value) > 0;
    };
    for (const value of CreationPlanService.answers(state).get(question.key) ?? question.selected) add(value);
    if (delta > 0 ? !add(ability) : !selected.includes(ability)) return;
    if (delta < 0) selected.splice(selected.lastIndexOf(ability), 1);
    this.hold.choice(t("CB.CharacterBuilder.BackgroundBonus"));
    DraftManager.stageBuildState(this.draft, { ...this.#abilityChanges(state),
      ...CreationPlanService.answerChanges(state, question.key, selected, { repeat: true }) });
    // Reading the origin again takes long. It waits for the last point, or for a point that opens the question again.
    const done = question.selected.length === question.count || selected.length === question.count;
    question.selected = selected;
    this.#paintAbilities();
    if (done) this.hold.soon();
    else this.hold.settled();
  }

  /** Show the numbers of a click before the questions are read again. */
  #paintAbilities() {
    const table = this.element.querySelector(".cb-ability-table");
    if (!table || !this.abilityScreen) return;
    const state = this.#abilityState(DraftManager.getBuildState(this.draft));
    const { method, bonusQuestion } = this.abilityScreen;
    if (ARRAY_METHODS.includes(method)) return this.#paintBonus(table, this.#abilityRows({ ...this.abilityScreen,
      baseAbilities: state.baseAbilities ?? {}, slots: this.#arraySlotsForMethod(method, this.#settings(), state) }));
    const baseAbilities = this.#methodBaseAbilities(method, state);
    const rows = this.#abilityRows({ ...this.abilityScreen, baseAbilities });
    for (const row of rows) {
      const line = table.querySelector(`[data-ability-row="${row.key}"]`);
      const output = line?.querySelector("[data-base-score]");
      if (!output) continue;
      output.textContent = row.base;
      line.querySelector('[data-action="ability-adjust"][data-delta="-1"]').disabled = !row.canDecrease;
      line.querySelector('[data-action="ability-adjust"][data-delta="1"]').disabled = !row.canIncrease;
    }
    const points = this.element.querySelector("[data-points-left]");
    if (points) points.textContent = this.#pointBuySummary(baseAbilities).remaining;
    this.#paintBonus(table, rows, bonusQuestion);
  }

  #paintBonus(table, rows, question = this.abilityScreen.bonusQuestion) {
    for (const row of rows) {
      const line = table.querySelector(`[data-ability-row="${row.key}"]`);
      if (!line) continue;
      line.querySelector(".cb-final-score").textContent = row.final ?? "";
      const output = line.querySelector("[data-bonus-score]");
      if (!output) continue;
      output.textContent = row.bonus ? `+${row.bonus}` : "0";
      line.querySelector('[data-action="bonus-adjust"][data-delta="-1"]').disabled = !row.canRemoveBonus;
      line.querySelector('[data-action="bonus-adjust"][data-delta="1"]').disabled = !row.canAddBonus;
    }
    const left = this.element.querySelector("[data-bonus-left]");
    const points = question ? question.count - question.selected.length : 0;
    if (left) left.textContent = points ? t("CB.CharacterBuilder.BackgroundBonusLeft2", { points }) : t("CB.CharacterBuilder.BackgroundBonusAssigned");
    // Continue closes at once. It opens again with the next draw, after the origin was read.
    const button = points ? this.element.querySelector(".cb-stage-next") : null;
    if (!button) return;
    button.disabled = true;
    const note = button.querySelector("small");
    if (note) note.textContent = tn("CB.CharacterBuilder.BonusPointsLeft", points, { bonusPoints: points });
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

  /** An action that the server refuses tells the player, and the screen stays where it is. */
  async #act(event) {
    try {
      await this.#onAction(event);
    } catch (error) {
      console.error(`${MODULE_ID} | The change could not be saved.`, error);
      ui.notifications.error(t("CB.CharacterBuilder.CharacterBuilderCouldNotSaveThis", { message: error.message }));
      this.render({ force: true });
    }
  }

  /**
   * Behind the notice, one stage goes to the draft. The first write sends every choice of the screen together, and
   * marks the stage as unfinished: after a lost connection, `CreationBuildService.recover` clears what was half done.
   */
  #save(label, stage, work) {
    return this.progress.run(label, async () => {
      await DraftManager.setBuildState(this.draft, { working: workMark(stage) });
      try {
        return await work();
      } finally {
        if (DraftManager.getBuildState(this.draft).working) await DraftManager.setBuildState(this.draft, { working: null });
      }
    });
  }

  async #onAction(event) {
    event.preventDefault();
    const target = event.currentTarget;
    const action = target.dataset.action;
    if (this.progress.active) return;

    if ((this.abilityBackgroundBusy || this.primarySelectionBusy || this.spellAccessBusy || this.equipmentBusy || this.editConfirmationBusy) && ![
      "open-preview", "open-document"
    ].includes(action)) {
      NativeAdvancementModalGuard.focusActive();
      return;
    }

    switch (action) {
      case "step":
        await this.progress.run(t("CB.CharacterBuilder.OpeningTheStage"), () => this.#navigateToStep(target.dataset.step));
        break;
      case "pick-class-identity":
        await this.#pickClassIdentity(target.dataset.uuid, target.dataset.identity);
        break;
      case "preview":
        this.#rememberPrimaryListScroll(target.dataset.kind);
        this.previewUuid = target.dataset.uuid;
        this.previewKind = target.dataset.kind;
        this.render({ force: true });
        break;
      case "open-preview": {
        const document = await fromUuid(target.dataset.uuid || this.previewUuid);
        if (document?.sheet) ModalStackService.renderChild(this, document.sheet, true, {
          label: t("CB.Common.Details", { documentName: document.name ?? t("CB.Common.Document") })
        });
        break;
      }
      case "configure-preview":
      case "configure-option":
        target.disabled = true;
        await this.#configurePreview(target.dataset.uuid, target.dataset.kind);
        break;
      case "confirm-primary": {
        const kind = target.dataset.kind;
        this.#rememberPrimaryListScroll(kind);
        const uuid = this.pendingPrimaryUuid[kind] ?? CreationPlanService.uuid(DraftManager.getBuildState(this.draft), kind);
        target.disabled = true;
        await this.#save(kind === "class" ? t("CB.CharacterBuilder.SavingTheClass") : t("CB.CharacterBuilder.SavingTheSpecies"), kind === "class" ? "class" : "origin",
          async () => { if (await this.#configurePreview(uuid, kind)) await this.#continue(); });
        break;
      }
      case "select-background":
        this.#selectBackground(target.dataset.uuid || null);
        break;
      case "continue":
        await this.progress.run(t("CB.CharacterBuilder.OpeningTheNextStage"), () => this.#continue());
        break;
      case "back":
        await this.progress.run(t("CB.Common.GoingBack"), () => this.#back());
        break;
      case "roll-set":
        await this.#rollSet();
        break;
      case "select-roll-set":
        this.#selectRollSet(Number(target.dataset.index));
        break;
      case "ability-adjust":
        this.#adjustAbility(target.dataset.ability, Number(target.dataset.delta));
        break;
      case "save-abilities-background":
        await this.#save(t("CB.CharacterBuilder.SavingAbilityScoresAndBackground"), "origin",
          async () => { if (await this.#saveAbilitiesAndBackground()) await this.#continue(); });
        break;
      case "bonus-adjust":
        this.#adjustBonus(target.dataset.ability, Number(target.dataset.delta));
        break;
      case "save-origin-features":
        DraftManager.stageBuildState(this.draft, { sourceFeatAnswers: this.#sourceFeatAnswers() });
        await this.#save(t("CB.CharacterBuilder.SavingOriginFeatures"), "origin", async () => {
          if (await this.#applyFeatures(t("CB.Common.OriginFeatures"), () => CreationBuildService.applyOrigin(this.draft, this.registry, this.reader, { onStep: this.#onStep }))) await this.#continue();
        });
        break;
      case "save-class-features":
        await this.#save(t("CB.Common.SavingClassFeatures"), "class", async () => {
          if (await this.#applyFeatures(t("CB.Common.ClassFeatures"), () => CreationBuildService.applyClass(this.draft, this.registry, this.reader, { onStep: this.#onStep }))) await this.#continue();
        });
        break;
      case "save-spell-access":
        await this.#save(t("CB.Common.SavingSpells"), "spells", async () => { if (await this.#saveSpellAccess()) await this.#continue(); });
        break;
      case "open-shop":
        await this.#openShop();
        break;
      case "remove-cart-item":
        await this.#removeCartItem(target.dataset.uuid);
        break;
      case "save-equipment":
        await this.#save(t("CB.CharacterBuilder.SavingEquipment"), "equipment", () => this.#saveEquipment({ advance: true }));
        break;
      case "finalize":
        await this.#finalize();
        break;
      case "confirm-creation-commit":
        await this.#executeCreationCommit();
        break;
      case "cancel-creation-commit":
      case "return-to-review-after-failed-creation":
        if (!this.commitInProgress) {
          this.commitDialog = null;
          this.#releaseCommitDialog();
          this.render({ force: true });
        }
        break;
      case "close-critical-creation-commit":
        if (!this.commitInProgress) {
          this.#releaseCommitDialog();
          this.#end();
          await super.close();
        }
        break;
      case "discard":
        await this.#discard();
        break;
      case "open-document": {
        const document = await fromUuid(target.dataset.uuid);
        if (document?.sheet) ModalStackService.renderChild(this, document.sheet, true, {
          label: t("CB.Common.Details", { documentName: document.name ?? t("CB.Common.Document") })
        });
        break;
      }
    }
  }

  /** The method on the screen. One that the GM turned off, also the one that a new draft starts with, gives way to another. */
  #abilityMethod(state, settings = this.#settings()) {
    const enabled = Object.keys(settings.abilityMethods ?? {}).filter(id => settings.abilityMethods[id]);
    const chosen = state.abilityMethod ?? "pointBuy";
    return enabled.includes(chosen) ? chosen : enabled[0] ?? "pointBuy";
  }

  /** The state with the method and the scores that the screen shows. */
  #abilityState(state, settings = this.#settings()) {
    const method = this.#abilityMethod(state, settings);
    return method === state.abilityMethod ? state : this.#withAbilityMethod(method, state, settings);
  }

  /** What a changed score writes: with it goes the method, which may not be the one on the draft. */
  #abilityChanges({ abilityMethod, baseAbilities, abilityMethodValues, abilityArraySlots, abilitySlotAssignments }) {
    return { abilityMethod, baseAbilities, abilityMethodValues: abilityMethodValues ?? {}, abilityArraySlots: abilityArraySlots ?? {},
      abilitySlotAssignments: abilitySlotAssignments ?? {}, abilitiesSaved: false };
  }

  #withAbilityMethod(method, state, settings) {
    const next = { ...state, abilityMethod: method };
    if (!ARRAY_METHODS.includes(method)) return { ...next, baseAbilities: this.#methodBaseAbilities(method, state) };
    const slots = this.#arraySlotsForMethod(method, settings, state);
    return { ...next, baseAbilities: CreationEditService.baseAbilitiesFromArraySlots(slots),
      abilityArraySlots: { ...state.abilityArraySlots, [method]: slots },
      abilitySlotAssignments: { ...state.abilitySlotAssignments, [method]: CreationEditService.assignmentsFromArraySlots(slots) } };
  }

  #changeAbilityMethod(input) {
    const method = String(input?.value ?? "pointBuy");
    const settings = this.#settings();
    const state = this.#abilityState(DraftManager.getBuildState(this.draft), settings);
    if (method === state.abilityMethod) return;
    this.hold.choice(t("CB.CharacterBuilder.AbilityScoreMethod"));
    DraftManager.stageBuildState(this.draft, this.#abilityChanges(this.#withAbilityMethod(method, state, settings)));
    this.render({ force: true });
  }

  #selectBackground(uuid) {
    const state = DraftManager.getBuildState(this.draft);
    const current = String(state.selectedBackgroundUuid ?? "");
    const requested = String(uuid ?? "");
    if (requested === current) return;

    this.hold.choice(t("CB.CharacterBuilder.Background2"));
    DraftManager.stageBuildState(this.draft, {
      selectedBackgroundUuid: requested || null,
      abilitiesSaved: false
    });
    this.render({ force: true });
  }

  #selectRollSet(index) {
    const state = this.#abilityState(DraftManager.getBuildState(this.draft));
    if (state.selectedRollSet != null && Number(state.selectedRollSet) === Number(index)) return;

    const nextState = { ...state, selectedRollSet: Number(index) };
    const definitions = this.#abilitySlots("roll", this.#settings(), nextState);
    const rollSlots = CreationEditService.normalizeAbilityArraySlots(definitions);
    const allArraySlots = foundry.utils.deepClone(state.abilityArraySlots ?? {});
    const allAssignments = foundry.utils.deepClone(state.abilitySlotAssignments ?? {});
    allArraySlots.roll = rollSlots;
    allAssignments.roll = {};
    DraftManager.stageBuildState(this.draft, {
      ...this.#abilityChanges(state),
      selectedRollSet: Number(index),
      abilityArraySlots: allArraySlots,
      abilitySlotAssignments: allAssignments,
      ...(String(state.abilityMethod ?? "") === "roll" ? { baseAbilities: {} } : {}),
      abilitiesSaved: false
    });
    this.render({ force: true });
  }

  async #pickClassIdentity(uuid, requested = "standard") {
    if (!this.#allowStageCommit("class")) return;
    const option = this.registry.findOption(uuid);
    if (!option || option.type !== "class") return;
    const variants = classVariants(option, this.registry);
    if (requested !== "standard" && !variants.some(row => row.id === requested)) return;
    const state = DraftManager.getBuildState(this.draft);
    const baseUuid = CreationPlanService.uuid(state, "class");
    const currentIdentity = state.selectedClassIdentity ?? "standard";
    const picked = this.pendingPrimaryUuid.class ? this.pendingClassIdentity : currentIdentity;
    const selected = this.pendingPrimaryUuid.class ?? baseUuid;
    const identity = requested !== "standard" && selected === uuid && picked === requested ? "standard" : requested;
    // A repeated click on the still-unconfirmed base row deselects it. The
    // variant path used to retain the pending class indefinitely, unlike Bard
    // and the other ordinary class rows.
    if (this.pendingPrimaryUuid.class === uuid && requested === "standard"
      && this.pendingClassIdentity === "standard") {
      this.#rememberPrimaryListScroll("class");
      this.pendingPrimaryUuid.class = null;
      this.pendingClassIdentity = currentIdentity;
      this.previewUuid = baseUuid;
      this.previewKind = baseUuid ? "class" : null;
      this.render({ force: true });
      return;
    }
    const unchanged = baseUuid === uuid && identity === currentIdentity;
    this.#rememberPrimaryListScroll("class");
    this.pendingPrimaryUuid.class = unchanged ? null : uuid;
    this.pendingClassIdentity = identity;
    this.previewUuid = uuid;
    this.previewKind = "class";
    this.render({ force: true });
  }

  async #handlePrimarySelectionAttempt(input) {
    const kind = String(input?.dataset?.kind ?? "");
    if (!Object.hasOwn(this.pendingPrimaryUuid, kind)) return;
    const uuid = String(input?.value ?? "");
    if (!uuid) return;
    if (!this.#allowStageCommit(kind)) return this.render({ force: true });

    this.#rememberPrimaryListScroll(kind);
    const committedUuid = CreationPlanService.uuid(DraftManager.getBuildState(this.draft), kind);
    const pendingUuid = this.pendingPrimaryUuid[kind];

    if (pendingUuid === uuid) {
      this.pendingPrimaryUuid[kind] = null;
      this.previewUuid = committedUuid;
      this.previewKind = committedUuid ? kind : null;
      this.render({ force: true });
      return;
    }

    if (uuid === committedUuid) {
      this.pendingPrimaryUuid[kind] = null;
      this.previewUuid = uuid;
      this.previewKind = kind;
      this.render({ force: true });
      return;
    }

    if (kind === "class") this.pendingClassIdentity = "standard";
    this.pendingPrimaryUuid[kind] = uuid;
    this.previewUuid = uuid;
    this.previewKind = kind;
    this.render({ force: true });
  }

  /**
   * Public bridge used by child creation applications, such as the Shop, to
   * request the same confirmed-stage edit protection as the main Builder.
   */
  async requestCreationStageEdit(stage, options = {}) {
    return this.#authorizeConfirmedStageChange(stage, options);
  }

  async #authorizeConfirmedStageChange(stage, { choiceLabel = t("CB.CharacterBuilder.PlainChoice") } = {}) {
    if (!this.#allowStageCommit(stage)) return false;
    if (this.abilityBackgroundBusy || this.primarySelectionBusy || this.spellAccessBusy || this.equipmentBusy || this.rollBusy) {
      NativeAdvancementModalGuard.focusActive();
      return false;
    }
    if (NativeAdvancementModalGuard.busy) {
      NativeAdvancementModalGuard.focusActive();
      return false;
    }
    const state = DraftManager.getBuildState(this.draft);
    if (CreationEditService.isEditing(state, stage)) return true;
    if (!this.#stageConfirmed(stage, state)) return true;

    if (this.editConfirmationBusy) return false;
    this.editConfirmationBusy = true;
    try {
      const stageLabel = {
        spells: t("CB.Common.SpellSelection"),
        equipment: t("CB.Common.StartingEquipment")
      }[stage] ?? t("CB.Common.CharacterCreation");
      const escapedStage = foundry.utils.escapeHTML(stageLabel);
      const escapedChoice = foundry.utils.escapeHTML(choiceLabel);
      const content = `
        <section class="cb-stage-edit-confirmation">
          <p>${t("CB.CharacterBuilder.HasAlreadyBeenConfirmed", { escapedStage })}</p>
          <p>${t("CB.CharacterBuilder.DoYouWantToChangeThe", { escapedChoice })}</p>
        </section>`;
      const confirmed = await ProtectedTransactionDialogService.confirm({
        key: `creation-stage-edit:${this.actor.id}:${stage}`,
        matchClass: "cb-creation-stage-edit-dialog",
        dialogOptions: {
          classes: [
            "dnd5e-character-builder",
            "character-builder",
            "cb-protected-transaction-dialog",
            "cb-creation-stage-edit-dialog"
          ],
          window: { title: t("CB.CharacterBuilder.ChangeConfirmedChoice"), modal: true },
          content,
          yes: { label: t("CB.CharacterBuilder.ChangeIt"), icon: "fa-solid fa-rotate-left" },
          no: { label: t("CB.CharacterBuilder.KeepConfirmedChoice"), icon: "fa-solid fa-xmark" }
        },
        fallback: () => Dialog.confirm({
          title: t("CB.CharacterBuilder.ChangeConfirmedChoice"),
          content,
          defaultYes: false
        })
      });
      if (!confirmed) return false;
      this.#setStageEditing(stage, true);
      return true;
    } finally {
      this.editConfirmationBusy = false;
    }
  }

  #allowStageCommit(stage, { notify = true } = {}) {
    const state = DraftManager.getBuildState(this.draft);
    if (CreationStepGateService.canCommit(this.draft, state, stage)) return true;
    if (notify) ui.notifications.warn(CreationStepGateService.blockMessage(this.draft, state, stage));
    return false;
  }

  /**
   * A changed background, species or class says what stays and what goes before
   * anything is removed. Returns true when nothing would be lost.
   */
  async #confirmSourceChange(kind, nextName) {
    const type = { background: "background", species: "race", class: "class" }[kind];
    const current = this.draft.items.find(item => item.type === type);
    if (!current) return true;
    const state = DraftManager.getBuildState(this.draft);
    const cls = this.draft.items.find(item => item.type === "class");
    const lose = [t("CB.CharacterBuilder.TheChoicesOfAndWhatIt", { currentName: current.name })];
    const keep = [];
    if (kind !== "class") {
      keep.push(t("CB.CharacterBuilder.YourAbilityScores"), kind === "background" ? t("CB.CharacterBuilder.TheSpeciesAndItsChoices") : t("CB.CharacterBuilder.TheBackgroundItsBonusAndIts"));
      if (cls) keep.push((state.spellAccessSaved ? t("CB.CharacterBuilder.ItsChoicesAndItsSpells", { clsName: cls.name }) : t("CB.CharacterBuilder.ItsChoices", { clsName: cls.name })));
    } else {
      keep.push(t("CB.CharacterBuilder.AbilityScoresBackgroundSpeciesAndTheir"));
      if (state.spellAccessSaved) lose.push(t("CB.CharacterBuilder.TheSpellsYouSelected"));
    }
    if (cls && kind !== "species" && state.equipmentSaved) lose.push(t("CB.CharacterBuilder.StartingEquipmentAndShopPurchases"));
    else if (cls && state.equipmentSaved) keep.push(t("CB.CharacterBuilder.StartingEquipmentAndShopPurchases"));
    const escape = foundry.utils.escapeHTML;
    const list = rows => `<ul>${rows.map(row => `<li>${escape(row)}</li>`).join("")}</ul>`;
    const content = `<section class="cb-change-impact">
      <p>${t("CB.CharacterBuilder.WillBeReplacedBy", { currentName: escape(current.name), nextName: escape(nextName) })}</p>
      <div><article class="keep"><h3><i class="fa-solid fa-circle-check"></i> ${t("CB.CharacterBuilder.YouKeep")}</h3>${list(keep)}</article>
      <article class="lose"><h3><i class="fa-solid fa-circle-xmark"></i> ${t("CB.CharacterBuilder.YouLose")}</h3>${list(lose)}</article></div>
      <p>${t("CB.CharacterBuilder.AKeptChoiceThatIsNo")}</p></section>`;
    const title = t("CB.CharacterBuilder.ChangeConfirmedChoice");
    return ProtectedTransactionDialogService.confirm({
      key: `creation-source-change:${this.actor.id}:${kind}`,
      matchClass: "cb-creation-stage-edit-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-creation-stage-edit-dialog"],
        position: { width: 620 },
        window: { title, modal: true },
        content,
        yes: { label: t("CB.CharacterBuilder.ChangeIt"), icon: "fa-solid fa-check" },
        no: { label: t("CB.CharacterBuilder.GoBack"), icon: "fa-solid fa-xmark" }
      },
      fallback: () => Dialog.confirm({ title, content, defaultYes: false })
    });
  }

  /** A service tells how far the work is. */
  #onStep = (percent, detail) => this.progress.step(percent, detail);

  /** Apply the choices of a Features stage: everything is saved, or the draft stays as it was. */
  /** True when the step is confirmed and nothing before it needs another look: the next step opens. */
  async #applyFeatures(label, apply) {
    if (this.primarySelectionBusy) return;
    this.primarySelectionBusy = true;
    const confirm = this.element.querySelector(".cb-primary-confirm");
    if (confirm) confirm.disabled = true;
    try {
      const { review } = await apply();
      if (review) {
        const stage = CreationStepGateService.LABELS[review];
        ui.notifications.warn(t("CB.CharacterBuilder.ConfirmedNeedsAnotherLookAPrevious", { label, stage }));
      } else ui.notifications.info(t("CB.CharacterBuilder.StageConfirmed", { stage: label }));
      return !review;
    } catch (error) {
      if (NativeAdvancementBusyError.is(error)) NativeAdvancementModalGuard.focusActive();
      console.error(`${MODULE_ID} | ${label} could not be applied.`, error);
      ui.notifications.error(error.message);
    } finally {
      this.primarySelectionBusy = false;
      this.render({ force: true });
    }
  }

  #stageConfirmed(stage, state = DraftManager.getBuildState(this.draft)) {
    if (stage === "spells") return Boolean(state.spellAccessSaved);
    if (stage === "equipment") return Boolean(state.equipmentSaved);
    return false;
  }

  #setStageEditing(stage, editing) {
    const state = DraftManager.getBuildState(this.draft);
    if (CreationEditService.isEditing(state, stage) === Boolean(editing)) return;
    DraftManager.stageBuildState(this.draft, { editingStages: CreationEditService.withEditing(state, stage, editing) });
  }

  #storeCharacterName(value) {
    const characterName = String(value ?? "").trim();
    if (!characterName) return;
    this.pendingCharacterName = characterName;
    DraftManager.stageBuildState(this.draft, { characterName });
  }

  async #configurePreview(uuid = this.previewUuid, kind = this.previewKind) {
    if (!uuid || !kind || this.primarySelectionBusy) return;
    if (!this.#allowStageCommit(kind)) return;
    if (!this.registry.isUuidAllowed(uuid)) {
      return ui.notifications.error(t("CB.CharacterBuilder.ThatDocumentBelongsToADisabled"));
    }

    this.primarySelectionBusy = true;
    try {
      this.previewUuid = uuid;
      this.previewKind = kind;
      const document = await fromUuid(uuid);
      if (!document) return ui.notifications.error(t("CB.CharacterBuilder.TheSelectedSourceDocumentCouldNot"));

      const state = DraftManager.getBuildState(this.draft);
      const identity = this.pendingPrimaryUuid.class ? this.pendingClassIdentity : state.selectedClassIdentity ?? "standard";
      const applied = this.draft.items.find(item => item.type === { species: "race", class: "class" }[kind]);
      const appliedIdentity = applied?.flags?.["dnd-world-warcraft"]?.heroClass ?? "standard";
      const changed = Boolean(applied) && (this.#primarySourceUuid(applied) !== uuid || (kind === "class" && appliedIdentity !== identity));
      const variant = kind === "class" && identity !== "standard"
        ? classVariants(this.registry.findOption(uuid), this.registry).find(row => row.id === identity) : null;
      if (changed && !await this.progress.pause(() => this.#confirmSourceChange(kind, variant?.name ?? document.name))) return;
      if (changed) await CreationBuildService[kind === "class" ? "clearClass" : "clearOrigin"](this.draft);
      await DraftManager.setBuildState(this.draft, kind === "class"
        ? { selectedClassUuid: uuid, selectedClassIdentity: identity, classSaved: true }
        : { selectedSpeciesUuid: uuid, speciesSaved: true });
      this.pendingPrimaryUuid[kind] = null;
      return true;
    } catch (error) {
      if (NativeAdvancementBusyError.is(error)) {
        NativeAdvancementModalGuard.focusActive();
        ui.notifications.warn(error.message);
        return;
      }
      console.error(`${MODULE_ID} | ${kind} selection failed.`, error);
      ui.notifications.error(t("CB.CharacterBuilder.CharacterBuilderCouldNotSelectThat", { kind, message: error.message }));
    } finally {
      this.primarySelectionBusy = false;
      this.render({ force: true });
    }
  }

  #rememberPrimaryListScroll(kind) {
    if (!kind || !Object.hasOwn(this.primaryListScroll, kind)) return;
    const selector = kind === "species" ? "#cb-species-options" : "#cb-class-options";
    const list = this.element?.querySelector?.(selector);
    if (list) this.primaryListScroll[kind] = list.scrollTop;
  }

  #restorePrimaryListScroll() {
    const step = DraftManager.getBuildState(this.draft).step;
    if (!["species", "class"].includes(step)) return;
    const selector = step === "species" ? "#cb-species-options" : "#cb-class-options";
    const list = this.element?.querySelector?.(selector);
    if (!list) return;
    const scrollTop = Number(this.primaryListScroll[step] ?? 0);
    requestAnimationFrame(() => {
      const currentList = this.element?.querySelector?.(selector);
      if (currentList) currentList.scrollTop = scrollTop;
    });
  }

  #restoreStepScroll() {
    const step = DraftManager.getBuildState(this.draft).step ?? "abilitiesBackground";
    const pending = this.pendingStepScroll?.step === step ? this.pendingStepScroll : null;
    this.renderedStep = step;
    this.pendingStepScroll = null;
    requestAnimationFrame(() => {
      const content = this.element?.querySelector?.(".cb-step-content");
      if (content) content.scrollTop = pending ? Number(pending.top ?? 0) : 0;
    });
  }

  async #continue() {
    const state = DraftManager.getBuildState(this.draft);
    const step = state.step ?? "abilitiesBackground";
    if (!this.#allowStageCommit(step)) return;

    if (step === "equipment") {
      this.#clearTransientPrimaryState();
      if (state.equipmentSaved && !CreationEditService.isEditing(state, "equipment")) {
        return this.#navigateToStep("review");
      }
      return this.#saveEquipment({ advance: true });
    }

    const order = CreationStepGateService.ORDER;
    const current = order.indexOf(step);
    const error = this.#stepValidation(step);
    if (error) return ui.notifications.warn(error);
    await this.#navigateToStep(order[Math.min(current + 1, order.length - 1)]);
  }

  async #back() {
    const state = DraftManager.getBuildState(this.draft);
    const order = CreationStepGateService.ORDER;
    const current = order.indexOf(state.step ?? "abilitiesBackground");
    await this.#navigateToStep(order[Math.max(current - 1, 0)]);
  }

  async #navigateToStep(step) {
    const normalized = this.#normalizeStep(step);
    this.#clearTransientPrimaryState();
    if (["species", "class"].includes(normalized)) this.primaryListScroll[normalized] = 0;
    this.pendingStepScroll = null;
    this.spellFilter = { search: "", school: "" };
    await DraftManager.setBuildState(this.draft, { step: normalized, working: null });
    this.render({ force: true });
  }

  #clearTransientPrimaryState() {
    this.previewUuid = null;
    this.previewKind = null;
    this.pendingPrimaryUuid.species = null;
    this.pendingPrimaryUuid.class = null;
  }

  #stepValidation(step) {
    if (CreationStepGateService.completion(this.draft, DraftManager.getBuildState(this.draft))[step]) return null;
    return {
      abilitiesBackground: t("CB.CharacterBuilder.ConfirmTheAbilityScoresTheBackground"),
      species: t("CB.CharacterBuilder.ConfirmTheSpeciesBeforeContinuing"),
      originFeatures: t("CB.CharacterBuilder.ConfirmOriginFeaturesBeforeContinuing"),
      class: t("CB.CharacterBuilder.ConfirmTheClassBeforeContinuing"),
      classFeatures: t("CB.CharacterBuilder.ConfirmClassFeaturesBeforeContinuing"),
      spells: t("CB.CharacterBuilder.CompleteAndConfirmTheClassSpell"),
      equipment: t("CB.CharacterBuilder.SaveAndConfirmStartingEquipmentBefore")
    }[step] ?? null;
  }

  async #rollSet() {
    if (this.rollBusy) return;
    if (!connected()) return ui.notifications.warn(offline());
    const settings = this.#settings();
    const state = this.#abilityState(DraftManager.getBuildState(this.draft), settings);
    const rollSets = foundry.utils.deepClone(state.rollSets ?? []);
    if (!this.#canRollMore(settings, rollSets)) {
      return ui.notifications.warn(t("CB.CharacterBuilder.TheConfiguredRollSetLimitHas"));
    }

    this.rollBusy = true;
    try {
      const results = [];
      for (let index = 0; index < 6; index++) {
        const roll = await new Roll("4d6dl1").evaluate();
        results.push(Number(roll.total));
      }
      rollSets.push(results);
      const selectedRollSet = rollSets.length - 1;
      const nextState = { ...state, rollSets, selectedRollSet };
      const definitions = this.#abilitySlots("roll", settings, nextState);
      const rollSlots = CreationEditService.normalizeAbilityArraySlots(definitions);
      const allArraySlots = foundry.utils.deepClone(state.abilityArraySlots ?? {});
      const allAssignments = foundry.utils.deepClone(state.abilitySlotAssignments ?? {});
      allArraySlots.roll = rollSlots;
      allAssignments.roll = {};
      // Written at once, not on Continue: leaving the game must not give another roll.
      await DraftManager.setBuildState(this.draft, {
        ...this.#abilityChanges(state),
        rollSets,
        selectedRollSet,
        abilityArraySlots: allArraySlots,
        abilitySlotAssignments: allAssignments,
        ...(String(state.abilityMethod ?? "") === "roll" ? { baseAbilities: {} } : {}),
        abilitiesSaved: false
      });
    } finally {
      this.rollBusy = false;
    }
    this.render({ force: true });
  }

  #adjustAbility(key, delta) {
    if (!ABILITIES.some(ability => ability.key === key) || ![-1, 1].includes(delta)) return;
    const state = this.#abilityState(DraftManager.getBuildState(this.draft));
    if (state.abilityMethod !== "pointBuy") return;

    const base = { ...this.#methodBaseAbilities("pointBuy", state) };
    const next = Number(base[key] ?? 8) + delta;
    if (next < 8 || next > 15) return;
    base[key] = next;
    if (this.#pointBuySummary(base).remaining < 0) return;
    this.hold.choice(t("CB.Common.AbilityScore"));
    this.#storeBaseAbilities(state, base);
    this.#paintAbilities();
    this.hold.soon();
  }

  #storeBaseAbilities(state, base) {
    DraftManager.stageBuildState(this.draft, this.#abilityChanges({ ...state, baseAbilities: base,
      abilityMethodValues: { ...state.abilityMethodValues, [state.abilityMethod]: base } }));
  }

  /** One score of Manual. A value that is not allowed goes back to the previous one, and the other scores stay. */
  #storeManualAbility(key, input) {
    const state = this.#abilityState(DraftManager.getBuildState(this.draft));
    if (state.abilityMethod !== "manual") return this.render({ force: true });
    const base = { ...this.#methodBaseAbilities("manual", state) };
    const value = input.value.trim() === "" ? NaN : Number(input.value);
    if (!Number.isInteger(value) || value < 1 || value > MANUAL_ABILITY_MAXIMUM) {
      const label = ABILITIES.find(ability => ability.key === key)?.label ?? t("CB.CharacterBuilder.AnAbilityScore");
      ui.notifications.warn(t("CB.CharacterBuilder.MustBeAWholeNumberFrom", { label, MANUALABILITYMAXIMUM: MANUAL_ABILITY_MAXIMUM, base: base[key] }));
      input.value = base[key];
      return;
    }
    base[key] = value;
    this.hold.choice(t("CB.Common.AbilityScore"));
    this.#storeBaseAbilities(state, base);
    this.#paintAbilities();
    // The browser tells about the change before the next score has the focus, which holds the screen.
    setTimeout(() => this.render({ force: true }), 0);
  }

  #storeAbilitySlotAssignment(abilityKey, selectedId) {
    if (!ABILITIES.some(ability => ability.key === abilityKey)) return;
    const settings = this.#settings();
    const state = this.#abilityState(DraftManager.getBuildState(this.draft), settings);
    const method = state.abilityMethod;
    if (!ARRAY_METHODS.includes(method)) return this.render({ force: true });
    this.hold.choice(t("CB.Common.AbilityScore"));
    const slots = CreationEditService.assignArraySlot(this.#arraySlotsForMethod(method, settings, state), abilityKey, String(selectedId ?? ""));
    DraftManager.stageBuildState(this.draft, this.#abilityChanges({ ...state,
      baseAbilities: CreationEditService.baseAbilitiesFromArraySlots(slots),
      abilityArraySlots: { ...state.abilityArraySlots, [method]: slots },
      abilitySlotAssignments: { ...state.abilitySlotAssignments, [method]: CreationEditService.assignmentsFromArraySlots(slots) } }));
    this.render({ force: true });
  }

  async #saveAbilitiesAndBackground() {
    if (this.abilityBackgroundBusy) {
      NativeAdvancementModalGuard.focusActive();
      return;
    }
    if (NativeAdvancementModalGuard.busy) {
      NativeAdvancementModalGuard.focusActive();
      return ui.notifications.warn(t("CB.CharacterBuilder.CompleteOrCloseTheActiveD"));
    }

    this.abilityBackgroundBusy = true;
    try {
      const form = new FormData(this.element);
      const method = String(form.get("abilityMethod") ?? "pointBuy");
      const state = DraftManager.getBuildState(this.draft);
      const settings = this.#settings();
      const selectMethod = ["standardArray", "customArray", "roll"].includes(method);
      const slots = selectMethod ? this.#arraySlotsForMethod(method, settings, state) : [];
      const assignments = CreationEditService.assignmentsFromArraySlots(slots);
      const base = selectMethod
        ? CreationEditService.baseAbilitiesFromArraySlots(slots)
        : {};

      if (!selectMethod) {
        for (const ability of ABILITIES) {
          base[ability.key] = method === "pointBuy"
            ? Number(this.#methodBaseAbilities("pointBuy", state)?.[ability.key] ?? 8)
            : Number(form.get(`abilities.${ability.key}`) ?? this.#methodBaseAbilities("manual", state)?.[ability.key]);
        }
      }
      const baseError = this.#validateBaseAbilities(method, base, state, settings, assignments);
      if (baseError) return ui.notifications.error(baseError);

      const backgroundUuid = String(form.get("selectedBackgroundUuid") ?? state.selectedBackgroundUuid ?? "");
      if (!backgroundUuid) return ui.notifications.error(t("CB.CharacterBuilder.SelectABackground"));
      if (!CustomBackgroundService.isCustom(backgroundUuid) && !this.registry.isUuidAllowed(backgroundUuid)) {
        return ui.notifications.error(t("CB.CharacterBuilder.TheSelectedBackgroundBelongsToA"));
      }

      const source = await this.#resolveBackgroundDocument(backgroundUuid);
      if (!source) return ui.notifications.error(t("CB.Common.TheSelectedBackgroundCouldNotBe"));

      const reading = await this.reader.background(this.draft, { ...state, baseAbilities: base, selectedBackgroundUuid: backgroundUuid }, this.registry);
      const bonus = reading.questions.find(question => question.kind === "asi" && question.owners.length === 1);
      if (bonus && !bonus.complete) return ui.notifications.error(t("CB.CharacterBuilder.AssignTheBackgroundBonusPoints", { count: bonus.count }));

      const applied = this.draft.items.find(item => item.type === "background");
      const changed = Boolean(applied) && this.#primarySourceUuid(applied) !== backgroundUuid;
      if (changed) {
        if (!await this.progress.pause(() => this.#confirmSourceChange("background", source.name))) return;
        await CreationBuildService.clearOrigin(this.draft);
      }
      const abilityMethodValues = foundry.utils.deepClone(state.abilityMethodValues ?? {});
      if (["pointBuy", "manual"].includes(method)) abilityMethodValues[method] = foundry.utils.deepClone(base);
      const abilityArraySlots = foundry.utils.deepClone(state.abilityArraySlots ?? {});
      const abilitySlotAssignments = foundry.utils.deepClone(state.abilitySlotAssignments ?? {});
      if (selectMethod) {
        abilityArraySlots[method] = foundry.utils.deepClone(slots);
        abilitySlotAssignments[method] = foundry.utils.deepClone(assignments);
      }
      await DraftManager.setBuildState(this.draft, {
        abilityMethod: method,
        baseAbilities: base,
        abilityMethodValues,
        abilityArraySlots,
        abilitySlotAssignments,
        selectedBackgroundUuid: backgroundUuid,
        abilitiesSaved: true
      });
      // Only the scores changed: what was already configured follows the new values.
      const next = DraftManager.getBuildState(this.draft);
      let settled = true;
      if (next.appliedOrigin && next.speciesSaved && !CreationPlanService.originApplied(this.draft, next)) {
        const { review } = await CreationBuildService.applyOrigin(this.draft, this.registry, this.reader, { onStep: this.#onStep });
        if (review) ui.notifications.warn(t("CB.CharacterBuilder.NeedsAnotherLookAPreviousChoice", { LABELS: CreationStepGateService.LABELS[review] }));
        settled = !review;
      }
      ui.notifications.info(t("CB.CharacterBuilder.AbilityScoresAndBackgroundConfirmed"));
      return settled;
    } catch (error) {
      if (NativeAdvancementBusyError.is(error)) {
        NativeAdvancementModalGuard.focusActive();
        ui.notifications.warn(error.message);
        return;
      }
      console.error(`${MODULE_ID} | Ability Scores and Background failure`, error);
      ui.notifications.error(error.message);
    } finally {
      this.abilityBackgroundBusy = false;
      this.render({ force: true });
    }
  }

  #validateBaseAbilities(method, base, state, settings, assignments = {}) {
    if (Object.values(base).length !== ABILITIES.length || Object.values(base).some(value => !Number.isFinite(value))) {
      return t("CB.CharacterBuilder.EveryAbilityScoreRequiresAValue");
    }
    if (method === "pointBuy") {
      if (Object.values(base).some(value => value < 8 || value > 15 || !Number.isInteger(value))) {
        return t("CB.CharacterBuilder.PointBuyValuesMustBeWhole");
      }
      const cost = Object.values(base).reduce((total, value) => total + POINT_BUY_COSTS[value], 0);
      if (cost > POINT_BUY_BUDGET) return t("CB.CharacterBuilder.PointBuyExceedsThePointBudget", { POINTBUYBUDGET: POINT_BUY_BUDGET, cost });
    }
    if (["standardArray", "customArray", "roll"].includes(method)) {
      const slots = this.#abilitySlots(method, settings, state);
      if (slots.length !== ABILITIES.length) {
        return method === "roll"
          ? t("CB.CharacterBuilder.RollAndSelectACompleteAbility")
          : t("CB.CharacterBuilder.TheConfiguredAbilityScoreArrayIs");
      }
      const assignedIds = ABILITIES.map(ability => assignments[ability.key]).filter(Boolean);
      const validIds = new Set(slots.map(slot => slot.id));
      if (assignedIds.length !== ABILITIES.length || new Set(assignedIds).size !== ABILITIES.length ||
          assignedIds.some(id => !validIds.has(id))) {
        const label = method === "standardArray" ? t("CB.Common.StandardArray")
          : method === "customArray" ? t("CB.Common.CustomArray") : t("CB.CharacterBuilder.SelectedRollSet");
        return t("CB.CharacterBuilder.AssignEverySlotFromTheExactly", { label });
      }
    }
    if (method === "manual" && Object.values(base).some(value => !Number.isInteger(value) || value < 1 || value > MANUAL_ABILITY_MAXIMUM)) {
      return t("CB.CharacterBuilder.ManualAbilityScoresMustBeWhole", { MANUALABILITYMAXIMUM: MANUAL_ABILITY_MAXIMUM });
    }
    return null;
  }

  async #saveSpellAccess() {
    if (this.spellAccessBusy) return;
    if (!this.#allowStageCommit("spells")) return;
    this.spellAccessBusy = true;
    try {
      const form = new FormData(this.element);
      const result = await SpellAccessService.save(this.draft, this.registry, form);
      this.#setStageEditing("spells", false);
      ui.notifications.info(t("CB.CharacterBuilder.ClassSpellAccessSavedSpellItems", { created: result.created }));
      return true;
    } catch (error) {
      console.error(`${MODULE_ID} | Spell access failure`, error);
      ui.notifications.error(error.message);
    } finally {
      this.spellAccessBusy = false;
      this.render({ force: true });
    }
  }

  /** One at a time, each with what the screen shows then: the last choice wins. */
  #captureEquipmentSelection() {
    return this.equipmentCapture = Promise.resolve(this.equipmentCapture).then(() => this.#readEquipmentSelection());
  }

  async #readEquipmentSelection() {
    if (!this.element?.querySelector?.(".equipment-step")) return null;
    try {
      const formData = Object.fromEntries(new FormData(this.element).entries());
      const plan = await EquipmentService.captureSelection(this.draft, this.registry, formData);
      const settings = this.#settings();
      const shop = await ShopService.initializeDraft(this.draft, this.registry, plan.budgetBreakdown, settings, {
        equipmentFingerprint: EquipmentService.selectionFingerprint(plan.equipmentState),
        staged: true
      });
      if (shop.resetPurchases) {
        ui.notifications.info(t("CB.CharacterBuilder.ShopPurchasesWereResetBecauseThe"));
      }
      return plan;
    } catch (error) {
      console.error(`${MODULE_ID} | Unable to capture equipment selection.`, error);
      return null;
    }
  }

  async #openShop() {
    if (!this.#allowStageCommit("equipment")) return;
    const plan = await this.#captureEquipmentSelection();
    if (!plan) return ui.notifications.error(t("CB.CharacterBuilder.StartingEquipmentSelectionsCouldNotBe"));
    const shopApp = new EquipmentShopApp(this.draft, this.registry, this);
    ModalStackService.renderChild(this, shopApp, { force: true }, {
      label: t("CB.Common.StartingEquipmentShop"),
      message: t("CB.CharacterBuilder.CompleteOrCloseTheShopTo")
    });
  }

  async #removeCartItem(uuid) {
    if (!uuid) return;
    const allowed = await this.#authorizeConfirmedStageChange("equipment", {
      choiceLabel: t("CB.Common.ShopPurchases")
    });
    if (!allowed) return this.render({ force: true });
    try {
      const context = await ShopService.context(this.draft, this.registry);
      const row = context.cart.find(item => item.uuid === uuid);
      if (!row) return;
      await ShopService.changeQuantity(this.draft, this.registry, uuid, -Number(row.quantity ?? 1));
      this.render({ force: true });
    } catch (error) {
      ui.notifications.warn(error.message);
    }
  }

  async #saveEquipment({ advance = false } = {}) {
    if (this.equipmentBusy) return;
    if (!this.#allowStageCommit("equipment")) return;
    this.equipmentBusy = true;
    try {
      await this.equipmentCapture;
      const formData = Object.fromEntries(new FormData(this.element).entries());
      await EquipmentService.apply(this.draft, this.registry, formData);
      const state = DraftManager.getBuildState(this.draft);
      await DraftManager.setBuildState(this.draft, {
        equipmentSaved: true,
        editingStages: CreationEditService.withEditing(state, "equipment", false),
        ...(advance ? { step: "review" } : {})
      });
      ui.notifications.info(t("CB.CharacterBuilder.StartingEquipmentSavedToTheDraft"));
    } catch (error) {
      console.error(`${MODULE_ID} | Starting Equipment failure`, error);
      ui.notifications.error(error.message);
    } finally {
      this.equipmentBusy = false;
      this.render({ force: true });
    }
  }

  async #finalize() {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      return;
    }
    const error = CreationStepGateService.ORDER.slice(0, -1)
      .map(step => this.#stepValidation(step)).find(Boolean);
    if (error) return ui.notifications.error(error);

    const state = DraftManager.getBuildState(this.draft);
    const characterNameInput = this.element.querySelector('[name="characterName"]');
    const characterName = String(
      characterNameInput?.value ?? this.pendingCharacterName ?? state.characterName ?? this.actor.name ?? ""
    ).trim();
    if (!characterName) return ui.notifications.error(t("CB.CharacterBuilder.EnterACharacterNameBeforeFinishing"));
    await DraftManager.setBuildState(this.draft, { characterName });
    this.pendingCharacterName = characterName;

    const issues = ValidationService.validateDraft(this.draft);
    if (issues.length) return ui.notifications.error(issues.join(" "));

    try {
      await AdvancementCompletionGateService.assertComplete(this.draft, {
        registry: this.registry,
        context: t("CB.Common.CharacterCreation")
      });
    } catch (error) {
      console.warn(`${MODULE_ID} | Character Creation completeness gate blocked finalization.`, error);
      return ui.notifications.error(error.message, { permanent: true });
    }

    this.commitDialog = {
      open: true,
      mode: "confirmation",
      title: t("CB.CharacterBuilder.CreateCharacter"),
      actorName: characterName,
      percent: 0,
      stage: t("CB.CharacterBuilder.ReadyToCreate"),
      detail: t("CB.CharacterBuilder.TheOriginalActorHasNotBeen")
    };
    this.#protectCommitDialog();
    this.render({ force: true });
  }

  async #executeCreationCommit() {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      return;
    }
    this.commitInProgress = true;
    this.busy = true;
    this.#protectCommitDialog();
    this.commitTransactionToken = foundry.utils.randomID?.(32) ?? crypto.randomUUID();
    this.commitDialog = {
      ...(this.commitDialog ?? {}),
      open: true,
      mode: "progress",
      title: t("CB.CharacterBuilder.CreatingCharacter"),
      percent: 1,
      stage: t("CB.Common.Starting"),
      detail: t("CB.CharacterBuilder.PreparingTheProtectedCharacterCreationTransaction")
    };

    try {
      await this.render({ force: true });
      await SourceResolver.enforceAllowedSources(this.draft, this.registry);
      const creationState = DraftManager.getBuildState(this.draft);
      const integrityResult = await ItemGrantIntegrityService.reconcile(this.draft, this.registry, { context: "creation" });
      await FeatureSpellOwnershipService.reconcile(this.draft, integrityResult, {
        ...creationState,
        transactionId: integrityResult.transactionId ?? `creation:${this.draft.id}`,
        targetCharacterLevel: 1,
        targetClassLevel: 1
      });
      await AlwaysPreparedSpellReconciliationService.reconcile(this.draft, {
        context: "creation",
        state: creationState,
        integrityResult
      });
      await AdvancementChoiceAnnotationService.refreshCreation(this.draft);
      await AdvancementService.dedupe(this.draft);
      ItemGrantIntegrityService.validate(this.draft, { context: "creation" });
      AlwaysPreparedSpellReconciliationService.validate(this.draft, { context: "creation", state: creationState });
      await AdvancementCompletionGateService.assertComplete(this.draft, {
        registry: this.registry,
        context: t("CB.Common.CharacterCreation")
      });

      await EquipmentService.verifySaved(this.draft,this.registry);
      const result = await DraftManager.commit(this.actor, this.draft, {
        transactionToken: this.commitTransactionToken,
        onProgress: payload => this.#updateCommitProgress(payload),
        registry: this.registry
      });
      this.commitDialog = {
        ...this.commitDialog,
        mode: "success",
        title: t("CB.CharacterBuilder.CharacterCreated"),
        percent: 100,
        stage: t("CB.Common.Complete"),
        detail: t("CB.CharacterBuilder.WasCompletedSuccessfully", { actorName: this.actor.name })
      };
      this.render({ force: true });
      ui.notifications.info(t("CB.CharacterBuilder.WasCompletedWithCharacterBuilder", { actorName: this.actor.name }));
      await new Promise(resolve => setTimeout(resolve, 700));
      this.draft = null;
      this.commitInProgress = false;
      this.busy = false;
      this.commitTransactionToken = null;
      this.commitDialog = null;
      this.#releaseCommitDialog();
      this.#end();
      await super.close();
      const instanceKey = this.actor?.uuid ?? this.actor?.id;
      if (instanceKey && CharacterBuilderApp.#instances.get(instanceKey) === this) {
        CharacterBuilderApp.#instances.delete(instanceKey);
      }
      this.actor.sheet?.render?.(true);
      return result;
    } catch (commitError) {
      console.error(`${MODULE_ID} | Protected Character Creation commit failed.`, commitError);
      this.commitInProgress = false;
      this.busy = false;
      this.commitTransactionToken = null;
      const critical = Boolean(commitError?.criticalRollback);
      this.commitDialog = {
        ...(this.commitDialog ?? {}),
        open: true,
        mode: critical ? "critical" : "error",
        title: critical ? t("CB.Common.CriticalRollbackFailure") : t("CB.CharacterBuilder.CharacterNotCreated"),
        percent: 100,
        stage: critical ? t("CB.Common.GMInterventionRequired") : (commitError?.actorRestored ? t("CB.Common.ActorRestored") : t("CB.CharacterBuilder.DraftNotApplied")),
        detail: critical
          ? t("CB.Common.TheActorCouldNotBeVerified")
          : commitError?.actorRestored
            ? t("CB.CharacterBuilder.TheCharacterCreationTransactionFailedThe")
            : t("CB.CharacterBuilder.TheCharacterCreationTransactionWasBlocked"),
        error: commitError.message
      };
      this.render({ force: true });
      ui.notifications.error(commitError.message, { permanent: true });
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

  #protectCommitDialog() {
    if (this.commitModalToken) {
      ModalStackService.refresh({ focus: true });
      return this.commitModalToken;
    }
    this.commitModalToken = ModalStackService.beginRoot(this, {
      label: t("CB.CharacterBuilder.CharacterCreationCommit"),
      message: t("CB.CharacterBuilder.CompleteOrCancelTheCharacterCreation")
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

  async _renderHTML(context, options) {
    const parts = await super._renderHTML(context, options);
    await this.hold.ready();
    return parts;
  }

  async close(options = {}) {
    if (this.commitInProgress) {
      this.#focusCommitDialog();
      ui.notifications.warn(t("CB.CharacterBuilder.TheCharacterCreationCommitIsIn"));
      return this;
    }
    this.#releaseCommitDialog();
    await this.#keepChoices();
    this.#end();
    const result = await super.close(options);
    const key = this.actor?.uuid ?? this.actor?.id;
    if (key && CharacterBuilderApp.#instances.get(key) === this) {
      CharacterBuilderApp.#instances.delete(key);
    }
    return result;
  }

  /** Closing the window keeps what is marked. Without a connection, the draft stays at its last confirmed point. */
  async #keepChoices() {
    if (!this.draft || this.progress.active || !connected() || !DraftManager.hasPendingState(this.draft)) return;
    if (!game.actors.get(this.draft.id)) return;
    try {
      await DraftManager.setBuildState(this.draft, {});
    } catch (error) {
      console.error(`${MODULE_ID} | The open choices could not be saved.`, error);
      ui.notifications.warn(t("CB.CharacterBuilder.TheChoicesOfThisScreenCould"));
    }
  }

  /** The connection dropped in the middle of a save. */
  async connectionLost() {
    const key = this.actor?.uuid ?? this.actor?.id;
    if (CharacterBuilderApp.#instances.get(key) === this) CharacterBuilderApp.#instances.delete(key);
    this.#releaseCommitDialog();
    this.#end();
    await super.close();
  }

  /** The window goes away: nothing of it stays on the page. */
  #end() {
    this.hold.end();
    this.details.end();
    this.stage.end();
  }

  async #discard() {
    if (this.commitInProgress) return this.#focusCommitDialog();
    const title = t("CB.CharacterBuilder.DiscardCharacterBuilderDraft");
    const content = `<p>${t("CB.CharacterBuilder.DeleteTheCurrentCharacterBuilderDraft")}</p>`;
    const confirmed = await ProtectedTransactionDialogService.confirm({
      key: `discard-character-builder-draft:${this.actor.id}`,
      matchClass: "cb-discard-character-builder-draft-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-discard-character-builder-draft-dialog"],
        window: { title, modal: true },
        content,
        yes: { label: t("CB.CharacterBuilder.DiscardDraft"), icon: "fa-solid fa-trash" },
        no: { label: t("CB.CharacterBuilder.KeepDraft"), icon: "fa-solid fa-xmark" }
      },
      fallback: () => Dialog.confirm({ title, content, defaultYes: false })
    });
    if (!confirmed) return;
    await DraftManager.discard(this.actor);
    this.close();
  }

  async #resolveBackgroundDocument(uuid) {
    if (CustomBackgroundService.isCustom(uuid)) return CustomBackgroundService.document(this.registry);
    return fromUuid(uuid);
  }

  #settings() {
    const stored = game.settings.get(MODULE_ID, "settings") ?? {};
    const settings = foundry.utils.mergeObject(defaultSettings(), stored, { inplace: false });
    const storedMode = String(stored.rollAbilityScores?.mode ?? "");
    if (!["single", "limited", "unlimited"].includes(storedMode)) {
      const legacyRollSets = Number(stored.rollSets ?? settings.rollSets ?? 2);
      settings.rollAbilityScores = legacyRollSets === 0
        ? { mode: "unlimited", limit: 2 }
        : legacyRollSets === 1
          ? { mode: "single", limit: 1 }
          : { mode: "limited", limit: Math.max(1, Math.trunc(legacyRollSets || 2)) };
    }
    return settings;
  }

  #methodBaseAbilities(method, state) {
    const fallback = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };
    if (!["pointBuy", "manual"].includes(method)) {
      return foundry.utils.deepClone(state.baseAbilities ?? fallback);
    }
    const saved = state.abilityMethodValues?.[method] ?? state.baseAbilities ?? fallback;
    const normalized = Object.fromEntries(ABILITIES.map(ability => [ability.key, Number(saved?.[ability.key])]));
    if (method === "manual") {
      const allowed = value => Number.isInteger(value) && value >= 1 && value <= MANUAL_ABILITY_MAXIMUM;
      return Object.fromEntries(Object.entries(normalized).map(([key, value]) => [key, allowed(value) ? value : fallback[key]]));
    }
    const complete = ABILITIES.every(ability => Number.isInteger(normalized[ability.key]));
    if (!complete) return foundry.utils.deepClone(fallback);
    const inRange = ABILITIES.every(ability => normalized[ability.key] >= 8 && normalized[ability.key] <= 15);
    if (!inRange || !this.#pointBuySummary(normalized).valid) return foundry.utils.deepClone(fallback);
    return normalized;
  }

  #abilitySlots(method, settings, state) {
    let values = [];
    if (method === "standardArray") values = STANDARD_ARRAY;
    else if (method === "customArray") values = Array.from({ length: CUSTOM_ARRAY_SLOT_COUNT }, (_, index) => {
      const value = Number(settings.customArray?.[index]);
      return Number.isInteger(value) ? Math.min(20, Math.max(1, value)) : null;
    }).filter(value => value !== null);
    else if (method === "roll") values = state.rollSets?.[state.selectedRollSet] ?? [];
    const setKey = method === "roll" ? (state.selectedRollSet ?? "none") : "base";
    return values.map((value, index) => ({ id: `${method}:${setKey}:${index}`, value: Number(value), index }));
  }

  #arraySlotsForMethod(method, settings, state) {
    const definitions = this.#abilitySlots(method, settings, state);
    return CreationEditService.normalizeAbilityArraySlots(
      definitions,
      state.abilityArraySlots?.[method] ?? [],
      state.abilitySlotAssignments?.[method] ?? {}
    );
  }

  #rollConfiguration(settings) {
    const legacy = Number(settings.rollSets ?? 2);
    const requestedMode = String(settings.rollAbilityScores?.mode ?? "");
    const mode = ["single", "limited", "unlimited"].includes(requestedMode)
      ? requestedMode
      : legacy === 0 ? "unlimited" : legacy === 1 ? "single" : "limited";
    const requestedLimit = Number(settings.rollAbilityScores?.limit ?? (legacy > 0 ? legacy : 2));
    const limit = mode === "single" ? 1 : Math.max(1, Math.trunc(Number.isFinite(requestedLimit) ? requestedLimit : 2));
    return { mode, limit };
  }

  #canRollMore(settings, rollSets) {
    const configuration = this.#rollConfiguration(settings);
    return configuration.mode === "unlimited" || rollSets.length < configuration.limit;
  }

  #rollStatus(settings, rollSets) {
    const configuration = this.#rollConfiguration(settings);
    const used = rollSets.length;
    if (configuration.mode === "unlimited") return { mode: "unlimited", text: tn("CB.CharacterBuilder.SetsGeneratedUnlimited", used, { used }) };
    const remaining = Math.max(0, configuration.limit - used);
    return {
      mode: configuration.mode,
      used,
      remaining,
      limit: configuration.limit,
      text: t("CB.CharacterBuilder.SetsGeneratedRemaining", { used, limit: configuration.limit, remaining })
    };
  }

  #pointBuySummary(baseAbilities) {
    const spent = Object.values(baseAbilities).reduce((total, value) => total + (POINT_BUY_COSTS[value] ?? 99), 0);
    return { spent, remaining: POINT_BUY_BUDGET - spent, valid: spent <= POINT_BUY_BUDGET };
  }

  #abilityMethodLabel(id) {
    return {
      pointBuy: t("CB.Common.PointBuy"),
      standardArray: t("CB.Common.StandardArray"),
      customArray: t("CB.Common.CustomArray"),
      roll: t("CB.Common.Roll"),
      manual: t("CB.CharacterBuilder.Manual")
    }[id] ?? id;
  }

  #reviewContext() {
    if (!this.draft) return {};
    const species = this.draft.items.find(item => item.type === "race");
    const background = this.draft.items.find(item => item.type === "background");
    const cls = this.draft.items.find(item => item.type === "class");
    const feats = this.draft.items.filter(item => item.type === "feat");
    const alwaysPreparedPlans = AlwaysPreparedSpellReconciliationService.preview(this.draft, {
      context: "creation",
      state: DraftManager.getBuildState(this.draft)
    });
    const projectedDuplicateSpellIds = new Set(alwaysPreparedPlans.map(row => row.grantItemId));
    const projectedAlwaysPreparedBySpell = new Map(alwaysPreparedPlans.map(row => [row.canonicalItemId, row]));
    const spells = this.draft.items.filter(item => item.type === "spell"
      && !item.getFlag(MODULE_ID, "internalCache")
      && !projectedDuplicateSpellIds.has(item.id));
    const equipment = this.draft.items.filter(item =>
      ["weapon", "equipment", "consumable", "tool", "container", "loot"].includes(item.type)
    );
    return {
      species: species?.name ?? t("CB.CharacterBuilder.NotSelected"),
      background: background?.name ?? t("CB.CharacterBuilder.NotSelected"),
      class: cls ? `${cls.name} ${cls.system.levels ?? 1}` : t("CB.CharacterBuilder.NotSelected"),
      hp: this.draft.system.attributes.hp.value ?? 0,
      feats: feats.map(item => ({
        name: item.name,
        img: item.img,
        uuid: item.uuid,
        source: this.#itemSource(item, t("CB.CharacterBuilder.FeatureOrFeat")),
      })),
      spells: spells.map(item => {
        const projected = projectedAlwaysPreparedBySpell.get(item.id);
        return {
          name: item.name,
          img: item.img,
          uuid: item.uuid,
          prepared: projected ? 2 : Number(item.system.prepared ?? 0),
          source: projected
            ? t("CB.CharacterBuilder.AlwaysPrepared", { item: this.#spellSource(item), source: projected.source })
            : this.#spellSource(item)
        };
      }),
      alwaysPreparedChanges: alwaysPreparedPlans.map(row => ({
        name: row.name,
        source: row.source,
        normalSelectionReleased: row.normalSelectionReleased
      })),
      alwaysPreparedChangeCount: alwaysPreparedPlans.length,
      equipment: equipment.map(item => ({
        name: item.name,
        img: item.img,
        uuid: item.uuid,
        quantity: item.system.quantity ?? 1,
        source: this.#itemSource(item, t("CB.Common.StartingEquipment"))
      })),
      currency: this.draft.system.currency,
      abilities: ABILITIES.map(ability => ({ ...ability, value: this.draft.system.abilities[ability.key].value }))
    };
  }

  #spellSource(spell) {
    const source = this.#itemSource(spell, null);
    if (source) return source;
    return t("CB.Common.SpellSelection");
  }

  #itemSource(item, fallback = t("CB.Common.CharacterBuilder")) {
    const equipmentSource = item.getFlag(MODULE_ID, "sourceItemName");
    if (equipmentSource) return equipmentSource;

    const sourceItemId = item.getFlag(MODULE_ID, "sourceItemId");
    if (sourceItemId) {
      const sourceItem = this.draft.items.get(sourceItemId);
      if (sourceItem) return sourceItem.name;
    }

    const classItemId = item.getFlag(MODULE_ID, "classItemId");
    if (classItemId) {
      const classItem = this.draft.items.get(classItemId);
      if (classItem) return classItem.name;
    }

    const systemSourceItem = String(item.system?.sourceItem ?? "");
    if (systemSourceItem.startsWith("class:")) {
      const classIdentifier = systemSourceItem.slice("class:".length);
      const classItem = this.draft.items.find(candidate =>
        candidate.type === "class" && candidate.system.identifier === classIdentifier
      );
      return classItem?.name ?? t("CB.Common.Class");
    }
    if (systemSourceItem) {
      const directSource = this.draft.items.get(systemSourceItem)
        ?? firstValue(this.draft.identifiedItems?.get(systemSourceItem));
      if (directSource) return directSource.name;
    }

    const advancementOrigin = item.getFlag("dnd5e", "advancementOrigin");
    if (advancementOrigin) {
      const [itemId] = advancementOrigin.split(".");
      return this.draft.items.get(itemId)?.name ?? t("CB.CharacterBuilder.GrantedFeature");
    }

    return fallback;
  }

  #filterOptions(list) {
    const target = this.element.querySelector(list);
    if (!target) return;
    const search = this.element.querySelector(`[data-filter-target="${list}"]`)?.value ?? "";
    const school = this.element.querySelector(`[data-filter-school="${list}"]`)?.value ?? "";
    const query = search.trim().toLowerCase();
    if (target.id === "cb-class-options") this.classSearch = search;
    if (target.id === "cb-spell-lists") this.spellFilter = { search, school };
    target.querySelectorAll(".cb-primary-option, .cb-spell-option").forEach(card => {
      const collapsed = card.dataset.expanded === "false";
      card.hidden = collapsed && !query || Boolean(query && !card.dataset.search.includes(query)) || Boolean(school && card.dataset.school !== school);
    });
    const groups = [...target.querySelectorAll(".cb-source-group")];
    for (const group of groups) group.hidden = ![...group.querySelectorAll(".cb-primary-option, .cb-spell-option")].some(card => !card.hidden);
    const nothing = target.querySelector("[data-nothing-found]");
    if (nothing) nothing.hidden = groups.some(group => !group.hidden);
  }

  #updateSpellCounters() {
    const all = [...this.element.querySelectorAll('[data-spell-selection] input[type="checkbox"][data-spell-identifier]')];
    const selectedByIdentifier = new Map();
    for (const input of all.filter(input => input.checked && !input.closest("[data-from-spellbook]"))) {
      const identifier = input.dataset.spellIdentifier;
      const rows = selectedByIdentifier.get(identifier) ?? [];
      rows.push(input);
      selectedByIdentifier.set(identifier, rows);
    }

    let allComplete = true;
    let left = 0;
    const pills = this.element.querySelectorAll("[data-selection-pill]");
    this.element.querySelectorAll("[data-spell-selection]").forEach((section, index) => {
      const maximum = Number(section.dataset.maximum ?? 0);
      const inputs = [...section.querySelectorAll('input[type="checkbox"]')];
      const fromBook = Object.hasOwn(section.dataset, "fromSpellbook");
      const selected = inputs.filter(input => input.checked).length;
      section.querySelector("[data-selection-count]")?.replaceChildren(document.createTextNode(`${selected} / ${maximum}`));
      for (const input of inputs) {
        const baseDisabled = input.dataset.baseDisabled === "true";
        // Preparing a spell from the book is not a second copy of it.
        const duplicate = !fromBook && !input.checked && (selectedByIdentifier.get(input.dataset.spellIdentifier) ?? []).length > 0;
        const atMaximum = !input.checked && selected >= maximum;
        input.disabled = baseDisabled || duplicate || atMaximum;
        const card = input.closest("[data-spell-option], .cb-spell-option");
        card?.classList.toggle("duplicate-disabled", baseDisabled || duplicate);
        if (!baseDisabled) setBlockReason(card, duplicate ? t("CB.Common.AlreadySelectedThroughAnotherSpellChoice") : "");
      }
      const complete = selected === maximum;
      pills[index]?.querySelector("b")?.replaceChildren(document.createTextNode(`${selected} / ${maximum}`));
      pills[index]?.classList.toggle("pending", !complete);
      section.classList.toggle("complete", complete);
      section.classList.toggle("invalid", selected > maximum);
      allComplete &&= complete;
      left += Math.max(0, maximum - selected);
    });
    const confirm = this.element.querySelector('[data-save-action="save-spell-access"]');
    const spellState = DraftManager.getBuildState(this.draft);
    const saved = Boolean(spellState.spellAccessSaved && !CreationEditService.isEditing(spellState, "spells"));
    if (confirm) {
      const allowed = CreationStepGateService.canCommit(this.draft, spellState, "spells") && !this.spellAccessBusy;
      confirm.dataset.action = saved ? "continue" : "save-spell-access";
      confirm.disabled = !allowed || !saved && !allComplete;
      confirm.querySelector("i").className = `fa-solid ${saved || allComplete ? "fa-circle-check" : "fa-circle-half-stroke"}`;
      confirm.querySelector("[data-confirm-note]").textContent = saved ? t("CB.CharacterBuilder.ThisStageIsComplete") : !allowed ? t("CB.CharacterBuilder.CompleteThePreviousStagesFirst")
        : left ? tn("CB.CharacterBuilder.SpellsLeft", left, { left }) : t("CB.Common.EverythingIsChosen");
    }
    return allComplete;
  }


  #storeVisibleSpellSelections() {
    const form = new FormData(this.element);
    const cls = this.draft.items.find(item => item.type === "class");
    if (!cls) return;
    DraftManager.stageBuildState(this.draft, {
      spellAccess: {
        classIdentifier: cls.system.identifier,
        cantrips: [...new Set(form.getAll("spellAccess.cantrips").map(String))],
        spells: [...new Set(form.getAll("spellAccess.spells").map(String))],
        preparedSpells: [...new Set(form.getAll("spellAccess.preparedSpells").map(String))]
      },
      spellAccessSaved: false
    });
  }

  #refreshEquipmentVisibility() {
    this.element.querySelectorAll("[data-equipment-panel]").forEach(panel => {
      const itemId = panel.dataset.equipmentPanel;
      const mode = panel.querySelector(`[name="equipment.${itemId}.mode"]:checked`)?.value ?? "package";
      panel.querySelector("[data-package-options]")?.toggleAttribute("hidden", mode !== "package");
      const packageIndex = panel.querySelector(`[name="equipment.${itemId}.packageIndex"]`)?.value ?? "0";
      panel.querySelectorAll("[data-package-index]").forEach(packageElement => {
        packageElement.toggleAttribute("hidden", packageElement.dataset.packageIndex !== String(packageIndex));
      });
    });
  }

  #primarySourceUuid(item) {
    return item?.getFlag(MODULE_ID, "sourceSnapshot")?.uuid
      ?? item?._stats?.compendiumSource
      ?? item?.getFlag("dnd5e", "sourceId")
      ?? null;
  }

  #normalizeStep(step) {
    if (["origins", "abilities"].includes(step)) return "abilitiesBackground";
    return step ?? "abilitiesBackground";
  }
}
