import { ABILITIES, MODULE_ID } from "../constants.mjs";

const tail = uuid => String(uuid ?? "").split(".").at(-1);
const ROOTS = Object.freeze({ background: "selectedBackgroundUuid", species: "selectedSpeciesUuid", class: "selectedClassUuid" });

/**
 * What the player chose, kept apart from what is already on the draft. The
 * choices stay valid when an earlier stage changes, and comparing both sides
 * tells which stage needs to be confirmed again.
 *
 * Answers are stored as [key, [values]] rows: Foundry would split keys with dots.
 */
export class CreationPlanService {
  static uuid(state, kind) {
    return state?.[ROOTS[kind]] ?? null;
  }

  static sourceId(state, kind) {
    return tail(this.uuid(state, kind));
  }

  static sources(state) {
    return Object.fromEntries(Object.keys(ROOTS).map(kind => [kind, this.sourceId(state, kind)]));
  }

  static answers(state) {
    return new Map(Array.isArray(state?.choiceAnswers) ? state.choiceAnswers : []);
  }

  static withAnswer(state, key, selected) {
    const answers = this.answers(state);
    if (selected.length) answers.set(key, [...selected]);
    else answers.delete(key);
    return [...answers];
  }

  /**
   * What the lists of one question show, from left to right, as changes of the state. The answer has no gaps, because
   * the rules only ask what was chosen. `choicePlaces` remembers in which list each value is while one is still open.
   */
  static answerChanges(state, key, lists, { repeat = false } = {}) {
    const places = lists.map((value, index) => repeat || lists.indexOf(value) === index ? value : "");
    const selected = places.filter(Boolean);
    const open = new Map(Array.isArray(state?.choicePlaces) ? state.choicePlaces : []);
    if (selected.length && selected.length < places.length) open.set(key, places);
    else open.delete(key);
    return { choiceAnswers: this.withAnswer(state, key, selected), choicePlaces: [...open] };
  }

  /** Tell each question in which list its values go, so that a choice stays where the player made it. */
  static place(state, questions) {
    const open = new Map(Array.isArray(state?.choicePlaces) ? state.choicePlaces : []);
    const answers = this.answers(state);
    for (const question of questions) question.places = open.get(question.key) ?? answers.get(question.key) ?? null;
    return questions;
  }

  /** The spells that a feature of the class lets the player choose, such as the ones of Pact of the Tome. */
  static featureSpellKey(state, featureUuid, kind) {
    return `class:${this.sourceId(state, "class")}/spells:${tail(featureUuid)}/${kind}`;
  }

  static featureSpells(state, featureUuid, kind) {
    return this.answers(state).get(this.featureSpellKey(state, featureUuid, kind)) ?? [];
  }

  /** Answers that belong to the selected background, species or class. */
  static segment(state, kind) {
    const root = `${kind}:${this.sourceId(state, kind)}/`;
    return [...this.answers(state)].filter(([key]) => key.startsWith(root)).sort(([left], [right]) => left < right ? -1 : 1);
  }

  static baseAbilities(state) {
    return ABILITIES.map(({ key }) => Number(state?.baseAbilities?.[key] ?? 0));
  }

  static originSignature(state) {
    return JSON.stringify([this.baseAbilities(state), this.uuid(state, "background"), this.uuid(state, "species"),
      this.segment(state, "background"), this.segment(state, "species"), state?.sourceFeatAnswers ?? []]);
  }

  static classSignature(state) {
    return JSON.stringify([this.originSignature(state), this.uuid(state, "class"), state?.selectedClassIdentity ?? "standard",
      this.segment(state, "class")]);
  }

  static originApplied(draft, state) {
    return Boolean(state?.appliedOrigin) && state.appliedOrigin === this.originSignature(state)
      && ["background", "race"].every(type => draft?.items?.some?.(item => item.type === type));
  }

  static classApplied(draft, state) {
    return this.originApplied(draft, state) && Boolean(state.appliedClass) && state.appliedClass === this.classSignature(state)
      && Boolean(draft.items.some(item => item.type === "class"));
  }

  /** Large records are stored as text, so that Foundry never merges two of them. */
  static record(draft, name) {
    const text = draft.getFlag(MODULE_ID, name);
    return text ? JSON.parse(text) : null;
  }

  static async setRecord(draft, name, value) {
    await draft.setFlag(MODULE_ID, name, value ? JSON.stringify(value) : "");
  }
}
