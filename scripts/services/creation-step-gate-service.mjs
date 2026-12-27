import { CreationEditService } from "./creation-edit-service.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";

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
    abilitiesBackground: "Ability Scores & Background",
    species: "Species",
    originFeatures: "Origin Features",
    class: "Class",
    classFeatures: "Class Features",
    spells: "Spell Selection",
    equipment: "Starting Equipment",
    review: "Review"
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
        statusLabel: status === "complete" ? "Complete" : status === "current" ? "Current" : "Browse Only",
        active: id === activeStep,
        missingLabels: this.missingPrerequisites(draft, state, id).map(required => this.LABELS[required] ?? required)
      };
    });
  }

  static blockMessage(draft, state, step) {
    const missing = this.missingPrerequisites(draft, state, step);
    if (!missing.length) return "";
    const labels = missing.map(required => this.LABELS[required] ?? required);
    return `Complete ${this.#join(labels)} before making selections in ${this.LABELS[this.normalize(step)] ?? "this step"}. You can still browse and inspect its options.`;
  }

  static normalize(step) {
    if (["origins", "abilities"].includes(step)) return "abilitiesBackground";
    return this.ORDER.includes(step) ? step : "abilitiesBackground";
  }

  static #join(values) {
    if (values.length < 2) return values[0] ?? "the required previous step";
    if (values.length === 2) return `${values[0]} and ${values[1]}`;
    return `${values.slice(0, -1).join(", ")}, and ${values.at(-1)}`;
  }
}
