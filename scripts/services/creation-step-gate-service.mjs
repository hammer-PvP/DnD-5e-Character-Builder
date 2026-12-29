import { CreationEditService } from "./creation-edit-service.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Character Creation navigation is deliberately split into two concerns:
 * browsing is always allowed, while mutations follow one deterministic commit
 * order. This service is the single policy source for those gates.
 */
export class CreationStepGateService {
  static ORDER = Object.freeze([
    "abilitiesBackground",
    "species",
    "originFeatures",
    "class",
    "classFeatures",
    "spells",
    "equipment",
    "review"
  ]);

  static LABELS = Object.freeze({
    get abilitiesBackground() { return t("CB.Common.AbilityScoresBackground"); },
    get species() { return t("CB.CreationStepGate.Species"); },
    get originFeatures() { return t("CB.Common.OriginFeatures"); },
    get class() { return t("CB.Common.Class"); },
    get classFeatures() { return t("CB.Common.ClassFeatures"); },
    get spells() { return t("CB.Common.SpellSelection"); },
    get equipment() { return t("CB.Common.StartingEquipment"); },
    get review() { return t("CB.Common.Review"); }
  });

  /** Stages that belong to the one above them. */
  static NESTED = Object.freeze(new Set(["originFeatures", "classFeatures"]));

  static completion(draft, state = {}) {
    const editing = CreationEditService.editingStages(state);
    const classFeatures = CreationPlanService.classApplied(draft, state);
    const complete = {
      abilitiesBackground: Boolean(state.abilitiesSaved && CreationPlanService.uuid(state, "background")),
      species: Boolean(state.speciesSaved && CreationPlanService.uuid(state, "species")),
      originFeatures: CreationPlanService.originApplied(draft, state),
      class: Boolean(state.classSaved && CreationPlanService.uuid(state, "class")),
      classFeatures,
      // Both work on what the class put on the draft, so they wait for it.
      spells: Boolean(classFeatures && state.spellAccessSaved && !editing.spells),
      equipment: Boolean(classFeatures && state.equipmentSaved && !editing.equipment)
    };
    // Review is the final actionable stage, not a completed choice of its own.
    // It becomes Current once every preceding required stage is complete.
    complete.review = false;
    return complete;
  }

  static prerequisites(step) {
    const normalized = this.normalize(step);
    const index = this.ORDER.indexOf(normalized);
    if (index <= 0) return [];
    return this.ORDER.slice(0, Math.min(index, this.ORDER.length - 1));
  }

  static missingPrerequisites(draft, state, step) {
    const complete = this.completion(draft, state);
    return this.prerequisites(step).filter(required => !complete[required]);
  }

  static canCommit(draft, state, step) {
    return this.missingPrerequisites(draft, state, step).length === 0;
  }

  static status(draft, state, step) {
    const normalized = this.normalize(step);
    const complete = this.completion(draft, state);
    if (complete[normalized]) return "complete";
    return this.canCommit(draft, state, normalized) ? "current" : "browseOnly";
  }

  static decorateSteps(draft, state, activeStep) {
    const complete = this.completion(draft, state);
    return this.ORDER.map(id => {
      const status = complete[id] ? "complete" : (this.canCommit(draft, state, id) ? "current" : "browseOnly");
      return {
        id,
        label: this.LABELS[id] ?? id,
        nested: this.NESTED.has(id),
        complete: status === "complete",
        current: status === "current",
        browseOnly: status === "browseOnly",
        status,
        statusLabel: status === "complete" ? t("CB.Common.Complete") : status === "current" ? t("CB.Common.Current") : t("CB.Common.BrowseOnly"),
        active: id === activeStep,
        missingLabels: this.missingPrerequisites(draft, state, id).map(required => this.LABELS[required] ?? required)
      };
    });
  }

  static blockMessage(draft, state, step) {
    const missing = this.missingPrerequisites(draft, state, step);
    if (!missing.length) return "";
    const labels = missing.map(required => this.LABELS[required] ?? required);
    return t("CB.CreationStepGate.CompleteBeforeMakingSelectionsInYou", { value: this.#join(labels), LABELS: this.LABELS[this.normalize(step)] ?? t("CB.CreationStepGate.ThisStep") });
  }

  static normalize(step) {
    if (["origins", "abilities"].includes(step)) return "abilitiesBackground";
    return this.ORDER.includes(step) ? step : "abilitiesBackground";
  }

  static #join(values) {
    if (values.length < 2) return values[0] ?? t("CB.CreationStepGate.TheRequiredPreviousStep");
    if (values.length === 2) return values.join(t("CB.Common.ListAnd"));
    return t("CB.CreationStepGate.And", { values: values.slice(0, -1).join(", "), values2: values.at(-1) });
  }
}
