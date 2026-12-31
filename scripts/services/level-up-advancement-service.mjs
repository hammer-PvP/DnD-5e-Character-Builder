import { advancementError, isChoiceProblem } from "../utils/errors.mjs";
import { isWarcraftRune, retireReplacedRunes } from "./warcraft-runeforging-service.mjs";
import { validateHunterChoice, prepareHunterChoice, hunterGrant, selectWarcraftClass, nativeHeroChoice, resolveHeroProgression, invalidListGrant } from "./warcraft-progression-service.mjs";
import { aheadOfClass, CreationChoiceService, CreationChoiceSession } from "./creation-choice-service.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { MODULE_ID } from "../constants.mjs";
import { LevelUpDraftManager } from "./level-up-draft-manager.mjs";
import { HitPointAdvancementService } from "./hit-point-advancement-service.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { AdvancementService } from "./advancement-service.mjs";
import { ItemGrantIntegrityService } from "./item-grant-integrity-service.mjs";
import { AdvancementChoiceAnnotationService } from "./advancement-choice-annotation-service.mjs";
import { NativeAdvancementSupportService, StructuralLevelUpError } from "./native-advancement-support-service.mjs";
import { FeatureSpellOwnershipService } from "./feature-spell-ownership-service.mjs";
import { ManagedAdvancementRegistry } from "./managed-advancement-registry.mjs";
import { ManagedFeatureAdvancementBridge } from "./managed-feature-advancement-bridge.mjs";
import { ItemChoiceReplacementIntegrityService } from "./item-choice-replacement-integrity-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { RulesCompatibilityService } from "./rules-compatibility-service.mjs";
import { normalizedAdvancementName, repairAdvancementRecords } from "../utils/advancement-utils.mjs";
import { AdvancementCompletionGateService } from "./advancement-completion-gate-service.mjs";
import { interrupted, workMark } from "../utils/pending-state.mjs";
import { t } from "../utils/i18n.mjs";

/** Decisions of CB itself, stored with the answers. */
export const DECISIONS = Object.freeze({ hero: "decision/identity", hunter: "decision/ranger-6", legacy: "decision/ebon-blade" });
/** Class Progression asks these. The rest of the level's questions belong to Class Features and Spells. */
export const PROGRESSION_TYPES = Object.freeze(["Subclass", "AbilityScoreImprovement", "ItemGrant"]);
/** Records on the draft: before Class Progression, before the feature choices and before the spells. */
const BASE = "levelUpBase";
const FEATURES = "levelUpFeatures";
const SPELLS = "levelUpSpells";
/** Always spread into a new object: Foundry writes into the options that it receives. */
const ROLLBACK = Object.freeze({ characterBuilderLevelUpRollback: true });
const clone = value => foundry.utils.deepClone(value);

/**
 * Level Up in two passes over D&D5e's own Advancements. Class Progression applies
 * the level with the answers to its questions, and leaves the other questions out.
 * Class Features and Spells then run exactly those Advancements. D&D5e applies every
 * answer, so the Items, the values and the history are the native ones.
 */
export class LevelUpAdvancementService {
  /**
   * The manager for the level that is being gained, without the Advancements that
   * CB resolves elsewhere. The same one reads the questions and applies the answers.
   */
  static async createManager(draft, registry, state, identity) {
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const options = { automaticApplication: true, showVisualizer: false };
    const hpValue = HitPointAdvancementService.advancementValue(state.hpResult);
    let classIdentifier = state.selectedClassIdentifier;
    let manager;
    let hero = null;

    if (state.multiclass) {
      const document = await fromUuid(state.selectedClassSourceUuid);
      if (!document) throw new Error(t("CB.LevelUpAdvancement.TheSelectedMulticlassSourceDocumentCould"));
      let data = await selectWarcraftClass(document.toObject(), registry, identity);
      data = SourceResolver.filterAdvancementPools(data, registry);
      data = RulesCompatibilityService.prepareClassData(data, { sourceUuid: document.uuid ?? state.selectedClassSourceUuid });
      delete data._id;
      data.system ??= {};
      data.system.levels = 1;
      this.#setHitPointValue(data, 1, hpValue);
      manager = Manager.forNewItem(draft, data, options);
      classIdentifier = data.system.identifier;
    } else {
      const classItem = draft.items.get(state.selectedClassId);
      if (!classItem) throw new Error(t("CB.LevelUpAdvancement.TheSelectedClassNoLongerExists"));
      await RulesCompatibilityService.ensureClassItemPolicy(classItem);
      manager = Manager.forLevelChange(draft, classItem.id, 1, options);
      hero = nativeHeroChoice(manager, classItem, state.targetClassLevel, registry);
      const cloneClass = manager.clone.items.get(classItem.id);
      if (!cloneClass) throw advancementError(t("CB.LevelUpAdvancement.TheNativeAdvancementCloneDidNot"));
      const source = cloneClass.toObject();
      this.#setHitPointValue(source, state.targetClassLevel, hpValue);
      cloneClass.updateSource({ "system.advancement": source.system.advancement });
    }

    // Reconcile any stale native ItemChoice replacement records on the
    // manager clone before D&D5e instantiates or renders its flow.
    await ItemChoiceReplacementIntegrityService.reconcile(manager.clone);

    // HP is resolved by the module so it can enforce the configured lock and
    // minimum-average policy. Warlock invocation choices are handled after
    // the native flow so repeatable, cantrip-targeted instances remain distinct.
    manager.steps = manager.steps.filter(step => !this.#isManagedStep(step, classIdentifier));
    return { manager, classIdentifier, hero };
  }

  /** The questions of one pass, for a manager in memory (`dry`) or on the draft. */
  static createSession(manager, registry, state, { dry = false, only = null, hero = null } = {}) {
    const answers = new Map(state.choiceAnswers ?? []);
    const decision = key => answers.get(key)?.[0] ?? null;
    return new CreationChoiceSession(manager, { kind: null, registry, answers, dry, only,
      settings: NativeFeatChoiceGuard.settings(), level: Number(state.targetCharacterLevel),
      onSubclass: hero ? uuid => hero.answer(uuid, decision(DECISIONS.hero)) : null,
      onGrant: dry ? null : uuids => hunterGrant(uuids, decision(DECISIONS.hunter)) });
  }

  /** The manager for the Advancements that Class Progression left out. */
  static createFeatureManager(draft, state) {
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const manager = new Manager(draft, { automaticApplication: true, showVisualizer: false });
    for (const { itemId, advancementId, level } of state.pendingAdvancements ?? []) {
      const item = manager.clone.items.get(itemId);
      // Left by a draft of an older version.
      if (aheadOfClass(item, level)) continue;
      const flow = Manager.flowsForLevel(item, level).find(row => row.advancement?.id === advancementId);
      if (!flow) throw new Error(t("CB.Common.DD5eDidNotPrepareA"));
      manager.steps.push({ type: "forward", flow, level: Number(state.targetCharacterLevel) });
    }
    return manager;
  }

  static async #run(manager, registry, state, { only = null, hero = null, deferred = [], classIdentifier = null, draft = null } = {}) {
    const session = this.createSession(manager, registry, state, { only, hero }).attach();
    const managed = classIdentifier === null ? null
      : ManagedFeatureAdvancementBridge.begin(manager, { workflow: "levelUp", classIdentifier });
    try {
      const result = await NativeAdvancementModalGuard.run(manager);
      if (result.completed && managed) await ManagedFeatureAdvancementBridge.restore(draft, managed);
      deferred.push(...session.deferred);
      return result;
    } finally {
      session.detach();
      hero?.dispose();
      ManagedFeatureAdvancementBridge.end(managed);
    }
  }

  static async apply(draft, registry, identity, { onStep = () => {} } = {}) {
    const state = LevelUpDraftManager.getState(draft);
    if (state.nativeComplete) return { completed: true, classItem: draft.items.get(state.selectedClassId) };
    if (!state.hpResult) throw new Error(t("CB.LevelUpAdvancement.ResolveHitPointsBeforeConfirmingClass"));

    const rollbackSnapshot = this.#snapshot(draft);
    const beforeItemIds = new Set(draft.items.map(item => item.id));
    const answers = new Map(state.choiceAnswers ?? []);
    const decision = key => answers.get(key)?.[0] ?? null;

    try {
      await CreationPlanService.setRecord(draft, BASE, { ...rollbackSnapshot, flags: undefined, state });
      await repairAdvancementRecords(draft);
      const deferred = [];
      // A feature that a Warcraft identity replaces can bring questions of its own.
      const runManager = manager => this.#run(manager, registry, state, { only: PROGRESSION_TYPES, deferred });
      const previousRunes = draft.items.filter(isWarcraftRune);

      if (!state.multiclass) {
        const classItem = draft.items.get(state.selectedClassId);
        if (!classItem) throw new Error(t("CB.LevelUpAdvancement.TheSelectedClassNoLongerExists"));
        await resolveHeroProgression(draft, classItem, state.targetClassLevel, registry, identity,
          { legacyChoice: decision(DECISIONS.legacy), runManager });
        await prepareHunterChoice(draft, classItem, state.targetClassLevel, registry, decision(DECISIONS.hunter));
      }
      const { manager, classIdentifier, hero } = await this.createManager(draft, registry, state, identity);
      onStep(25, t("CB.LevelUpAdvancement.ApplyingTheLevel"));
      await LevelUpDraftManager.setState(draft, { nativeRunning: true });
      const result = await this.#run(manager, registry, state, { only: PROGRESSION_TYPES, hero, deferred, classIdentifier, draft });
      if (!result.completed) {
        await this.#restore(draft, rollbackSnapshot);
        await LevelUpDraftManager.setState(draft, { nativeRunning: false });
        return result;
      }

      onStep(45, t("CB.LevelUpAdvancement.CheckingWhatTheLevelGave"));
      await hero?.finish(draft, runManager);
      if (!state.multiclass) validateHunterChoice(draft, draft.items.get(state.selectedClassId), state.targetClassLevel);
      await this.#settle(draft, registry, { state, beforeItemIds, previousRunes, deferred, recoveryActor: manager.clone,
        baseline: rollbackSnapshot.items });

      const classItem = state.multiclass
        ? draft.items.find(item => item.type === "class" && item.system?.identifier === classIdentifier)
        : draft.items.get(state.selectedClassId);
      if (!classItem) throw advancementError(t("CB.LevelUpAdvancement.TheAdvancedClassWasNotFound"));

      if (state.multiclass) {
        const source = await fromUuid(state.selectedClassSourceUuid);
        if (source) {
          await classItem.setFlag(MODULE_ID, "sourceSnapshot", {
            uuid: source.uuid,
            name: source.name,
            img: source.img,
            identifier: source.system?.identifier ?? null,
            startingEquipment: [],
            wealth: "",
            multiclass: true
          });
        }
      }

      const resolvedClassIdentifier = classItem.system?.identifier ?? classIdentifier;

      await LevelUpDraftManager.setState(draft, {
        selectedClassId: classItem.id,
        selectedClassIdentifier: resolvedClassIdentifier,
        selectedClassName: classItem.name,
        sourceClassLevel: Number(classItem.system?.levels ?? 1) - 1,
        targetClassLevel: Number(classItem.system?.levels ?? 1),
        nativeRunning: false,
        nativeComplete: true,
        pendingAdvancements: this.#open(draft, deferred),
        featuresApplied: false,
        spellsRecorded: false,
        screen: null,
        step: "choices"
      });
      return { completed: true, classItem };
    } catch (error) {
      await this.#failed(draft, rollbackSnapshot, error, "advancements");
    }
  }

  /**
   * Run what Class Progression left out, with its answers. Class Features runs its own part and names
   * in `later` the Advancements that wait for Spells.
   */
  static async applyFeatures(draft, registry, { later = [], onStep = () => {} } = {}) {
    const current = LevelUpDraftManager.getState(draft);
    const waits = row => later.some(other => other.itemId === row.itemId && other.advancementId === row.advancementId);
    const state = { ...current, pendingAdvancements: (current.pendingAdvancements ?? []).filter(row => !waits(row) && !aheadOfClass(draft.items.get(row.itemId), row.level)) };
    if (!state.nativeComplete || !state.pendingAdvancements.length) return { completed: true };
    const snapshot = this.#snapshot(draft);
    const base = CreationPlanService.record(draft, BASE);
    const baseline = base?.items ?? snapshot.items;

    try {
      if (!current.featuresApplied) await CreationPlanService.setRecord(draft, FEATURES, { ...snapshot, flags: undefined, state: current });
      const previousRunes = draft.items.filter(isWarcraftRune);
      const manager = this.createFeatureManager(draft, state);
      onStep(30, t("CB.LevelUpAdvancement.ApplyingYourChoices"));
      const result = await this.#run(manager, registry, state, { classIdentifier: state.selectedClassIdentifier, draft });
      if (!result.completed) {
        await this.#restore(draft, snapshot);
        return result;
      }
      onStep(50, t("CB.LevelUpAdvancement.CheckingWhatTheChoicesGave"));
      await this.#settle(draft, registry, { state, beforeItemIds: new Set(baseline.map(item => item._id)), previousRunes,
        recoveryActor: manager.clone, baseline });
      await LevelUpDraftManager.setState(draft, { pendingAdvancements: this.#open(draft, later), featuresApplied: true });
      return { completed: true };
    } catch (error) {
      await this.#failed(draft, snapshot, error, "choices");
    }
  }

  /** The draft as it is before Spells changes it, so that the player can come back from Review. */
  static async recordSpells(draft) {
    const state = LevelUpDraftManager.getState(draft);
    await CreationPlanService.setRecord(draft, SPELLS, { ...this.#snapshot(draft), flags: undefined, state });
    await LevelUpDraftManager.setState(draft, { spellsRecorded: true });
  }

  /**
   * A save that the connection or a reload interrupted left its mark. Every record that the save made has the same
   * mark, and the oldest one is the draft before it: the draft goes back there, with the answers of the player.
   */
  static async recover(draft) {
    const { working, choiceAnswers, choicePlaces, choiceForm, menu, hpMethod, hpResult } = LevelUpDraftManager.getState(draft);
    if (!interrupted(working)) return false;
    const record = working.record ? CreationPlanService.record(draft, working.record)
      : [BASE, FEATURES, SPELLS].map(name => CreationPlanService.record(draft, name)).find(row => row?.state?.working?.id === working.id);
    if (record) {
      await this.#replace(draft, record);
      await this.#replaceState(draft, { ...record.state, choiceAnswers: choiceAnswers ?? [], choicePlaces: choicePlaces ?? [],
        choiceForm: choiceForm ?? [], hpMethod, hpResult,
        ...(working.record && working.stage !== "progression" ? { screen: working.stage, menu, spellsRecorded: false } : {}) });
    } else await LevelUpDraftManager.setState(draft, { working: null });
    ui.notifications.info(t("CB.LevelUpAdvancement.TheLastSaveWasInterruptedThis"));
    return true;
  }

  static async #replaceState(draft, state) {
    await draft.update({ [`flags.${MODULE_ID}.levelUpState`]: foundry.data.operators.ForcedReplacement.create({ ...state, working: null }) });
    LevelUpDraftManager.dropPendingState(draft);
  }

  /** Back to Class Progression, Class Features or Spells. The answers, what was marked and the Hit Die stay. */
  static async reopen(draft, stage) {
    const state = LevelUpDraftManager.getState(draft);
    const { choiceAnswers, choicePlaces, choiceForm, menu, hpMethod, hpResult } = state;
    // Nothing of the later screen is on the draft yet.
    if (stage !== "progression" && state.step === "choices" && !state.spellsRecorded && (stage === "spells" || !state.featuresApplied)) {
      await LevelUpDraftManager.setState(draft, { screen: stage });
      return;
    }
    const name = stage === "progression" ? BASE : stage === "features" && state.featuresApplied ? FEATURES : SPELLS;
    const record = CreationPlanService.record(draft, name);
    if (!record) throw new Error(t("CB.LevelUpAdvancement.ThereIsNothingToGoBack"));
    await LevelUpDraftManager.setState(draft, { working: workMark(stage, { record: name }) });
    const before = this.#snapshot(draft);
    try {
      await this.#replace(draft, record);
      await this.#replaceState(draft, {
        ...record.state, choiceAnswers: choiceAnswers ?? [], choicePlaces: choicePlaces ?? [], choiceForm: choiceForm ?? [], hpMethod, hpResult,
        ...(stage === "progression" ? {} : { screen: stage, menu, spellsRecorded: false })
      });
    } catch (error) {
      await this.#restore(draft, before);
      await LevelUpDraftManager.setState(draft, { working: null });
      throw error;
    }
  }

  /** Checks and repairs after each pass, on the draft. */
  static async #settle(draft, registry, { state, beforeItemIds, previousRunes, recoveryActor, baseline, deferred = [] }) {
    await SourceResolver.enforceAllowedSources(draft, registry, { beforeItemIds, context: t("CB.LevelUpAdvancement.CurrentLevelUp") });
    await ItemChoiceReplacementIntegrityService.reconcile(draft);
    await retireReplacedRunes(draft, previousRunes);
    const invalid = draft.items.filter(item => invalidListGrant(draft, item));
    if (invalid.length) await draft.deleteEmbeddedDocuments("Item", invalid.map(item => item.id));
    await AdvancementService.dedupe(draft, { beforeItemIds });
    const integrityResult = await ItemGrantIntegrityService.reconcile(draft, registry, { context: "levelUp", state, recoveryActor });
    await FeatureSpellOwnershipService.reconcile(draft, integrityResult, state);
    await CreationChoiceService.alignSpellAbilities(draft, beforeItemIds);
    await NativeAdvancementSupportService.validate(draft, { state, beforeItemIds, workflow: "Class Progression", deferred });
    AdvancementCompletionGateService.assertItemPrerequisites(draft, baseline);
    await AdvancementChoiceAnnotationService.refresh(draft, { state: LevelUpDraftManager.getState(draft) });
  }

  /** What was left out and is still on the draft after the checks. */
  static #open(draft, deferred) {
    return deferred.filter(({ itemId, advancementId }) => draft.items.get(itemId)?.advancement?.byId?.[advancementId]);
  }

  static async #failed(draft, snapshot, error, returnStep) {
    try {
      await this.#restore(draft, snapshot);
    } catch (rollbackError) {
      console.error(`${MODULE_ID} | Native Level Up rollback failed.`, rollbackError);
    }
    if (error?.structuralLevelUp) {
      error.returnStep = returnStep;
      throw error;
    }
    const message = String(error?.message ?? error ?? "");
    if (isChoiceProblem(error, { advancement: true })) {
      throw new StructuralLevelUpError(t("CB.LevelUpAdvancement.ANativeAdvancementChoiceCouldNot"), {
        reason: message.replace(/^\[[^\]]+\]\s*/, "") || t("CB.LevelUpAdvancement.TheSelectedNativeOptionIsInvalid"),
        diagnostic: message,
        returnStep
      });
    }
    throw error;
  }

  static #setHitPointValue(itemData, targetClassLevel, value) {
    const advancements = itemData.system?.advancement ?? {};
    const hitPoints = Object.values(advancements).find(entry => entry.type === "HitPoints");
    if (!hitPoints) throw advancementError(t("CB.LevelUpAdvancement.TheSelectedClassDoesNotContain"));
    hitPoints.value ??= {};
    hitPoints.value[String(targetClassLevel)] = value;
  }

  static #isManagedStep(step, classIdentifier) {
    const advancement = step?.flow?.advancement ?? step?.flow?.document ?? null;
    const source = advancement?._source ?? advancement ?? {};
    const type = advancement?.constructor?.typeName
      ?? advancement?.constructor?.metadata?.type
      ?? source.type
      ?? "";
    const title = normalizedAdvancementName(advancement);
    if (String(type).toLowerCase().includes("hitpoints") || title === "hit points") return true;
    return ManagedAdvancementRegistry.isManaged(advancement, {
      classIdentifier,
      owner: step?.flow?.item ?? advancement?.item ?? null,
      workflow: "levelUp"
    });
  }

  static #snapshot(draft) {
    return {
      system: clone(draft._source?.system ?? draft.toObject().system ?? {}),
      flags: clone(draft._source?.flags ?? draft.toObject().flags ?? {}),
      items: draft.items.map(item => clone(item._source ?? item.toObject()))
    };
  }

  /** Replace, not merge: a merge would keep fields that the attempt had added. */
  static async #replace(draft, record, extra = {}) {
    await draft.update({ system: clone(record.system), ...extra }, { ...ROLLBACK, diff: false, recursive: false });
    const ids = draft.items.map(item => item.id);
    if (ids.length) await draft.deleteEmbeddedDocuments("Item", ids, { ...ROLLBACK, deleteContents: true });
    if (record.items.length) await draft.createEmbeddedDocuments("Item", clone(record.items), { ...ROLLBACK, keepId: true });
  }

  static async #restore(draft, snapshot) {
    await this.#replace(draft, snapshot, { flags: clone(snapshot.flags) });
  }
}
