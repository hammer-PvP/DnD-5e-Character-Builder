import { CreationChoiceService } from "./creation-choice-service.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { InvocationChoiceService } from "./invocation-choice-service.mjs";
import { isSpellQuestion, LevelUpStageService } from "./level-up-stage-service.mjs";
import { DECISIONS, LevelUpAdvancementService, PROGRESSION_TYPES } from "./level-up-advancement-service.mjs";
import { LevelUpFeatureService } from "./level-up-feature-service.mjs";
import { LevelUpDraftManager } from "./level-up-draft-manager.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { hunterDecision, legacyKnight } from "./warcraft-progression-service.mjs";
import { t } from "../utils/i18n.mjs";

const FEAT_SETTINGS = Object.freeze(["enableFeats", "enableAbilityScoreImprovement", "enableEpicBoons"]);

/** A decision of CB itself, in the shape of the questions that D&D5e asks. */
function decision({ key, title, hint, options, answers, item, level }) {
  const rows = options.map(option => ({ group: "", reason: "", uuid: null, ...option }));
  const selected = (answers.get(key) ?? []).filter(value => rows.some(row => row.value === value)).slice(0, 1);
  return { base: key, key, kind: "decision", level, count: 1, optional: false, options: rows, selected, title, hint, error: "",
    advancementId: null, complete: selected.length === 1,
    owners: [{ id: item.id, type: item.type, name: item.name, img: item.img, uuid: null, via: null }] };
}

/**
 * Reads the questions of a level on an actor in memory, for the two screens that
 * show them. One reader per open window; a reading is reused until an answer changes.
 */
export class LevelUpChoiceReader {
  #cache = new Map();

  async #read(name, key, read) {
    const text = JSON.stringify(key);
    const cached = this.#cache.get(name);
    if (cached?.text === text) return cached.result;
    const result = read();
    this.#cache.set(name, { text, result });
    result.catch(() => { if (this.#cache.get(name)?.result === result) this.#cache.delete(name); });
    return result;
  }

  clear() {
    this.#cache.clear();
  }

  /** Subclass, feat or ability scores, and what else Class Progression decides. */
  async progression(draft, registry, state, identity) {
    if (state.nativeComplete) return null;
    // The Hit Points are on the same screen, and may still be open.
    const known = { ...state, hpResult: state.hpResult ?? { method: "average" } };
    const settings = NativeFeatChoiceGuard.settings();
    const key = [draft.id, state.transactionId, state.selectedClassId, state.selectedClassSourceUuid, state.targetClassLevel, identity ?? null,
      state.choiceAnswers ?? [], FEAT_SETTINGS.map(name => settings[name])];
    return this.#read("progression", key, async () => {
      const { manager, classIdentifier, hero } = await LevelUpAdvancementService.createManager(draft, registry, known, identity);
      const owned = new Set(draft.items.map(item => item.id));
      const session = LevelUpAdvancementService.createSession(manager, registry, state, { dry: true, only: PROGRESSION_TYPES, hero });
      try {
        if (manager.steps.length) await CreationChoiceService.drain(manager, session, classIdentifier, "levelUp");
      } finally {
        hero?.dispose();
      }
      const answers = CreationPlanService.answers(state);
      const questions = [...session.questions.values()];
      const cls = state.multiclass ? null : draft.items.get(state.selectedClassId);
      if (cls) questions.push(...await this.#decisions(draft, cls, registry, state, answers, hero, questions));
      // Roving is not a gift of the level while the player still decides between it and Pet Specialization.
      const deciding = questions.some(question => question.key === DECISIONS.hunter);
      const items = CreationChoiceService.granted(manager.clone, session).filter(row => !owned.has(row.id)
        && !(deciding && manager.clone.items.get(row.id)?.system?.identifier === "roving"));
      const later = session.deferred.map(({ itemId, advancementId }) => manager.clone.items.get(itemId)?.advancement?.byId?.[advancementId]?._source)
        .filter(row => row && row.type !== "Subclass")
        .concat(session.managed.filter(row => Number(row.configuration?.choices?.[state.targetClassLevel]?.count) > 0))
        .map(row => ({ spell: row.type === "ItemGrant" || row.configuration?.type === "spell" }));
      const advanced = manager.clone.items.find(item => item.type === "class" && (cls ? item.id === cls.id : item.system?.identifier === classIdentifier));
      return { questions, items, traits: session.traits,
        screens: LevelUpStageService.upcoming(manager.clone, advanced, Number(state.targetClassLevel),
          [...later, ...items.filter(row => row.type === "spell").map(() => ({ spell: true }))], owned) };
    });
  }

  async #decisions(draft, cls, registry, state, answers, hero, questions) {
    const rows = [];
    const level = Number(state.targetClassLevel);
    const [subclass] = questions.find(question => question.itemType === "subclass")?.selected ?? [];
    const shared = subclass ? hero?.shared(subclass) : null;
    if (shared) {
      rows.push(decision({ key: DECISIONS.hero, title: t("CB.Common.ClassIdentity"), answers, item: cls, level,
        hint: t("CB.LevelUpChoice.BothTheBaseClassAndThis"),
        options: [{ value: "standard", label: cls.name }, { value: shared.identifier, label: game.i18n.localize(shared.name), img: shared.img }] }));
    }
    const hunter = hunterDecision(draft, cls, level, registry);
    if (hunter) {
      const pet = await fromUuid(hunter.petUuid);
      rows.push(decision({ key: DECISIONS.hunter, title: t("CB.LevelUpChoice.BeastMasterRangerLevel6"), answers, item: cls, level,
        hint: t("CB.LevelUpChoice.WorldOfWarcraftLetsABeast"),
        options: [{ value: "keep", label: hunter.owned ? t("CB.LevelUpChoice.KeepRoving") : t("CB.LevelUpChoice.GainRoving") },
          { value: "pet", label: hunter.owned ? t("CB.LevelUpChoice.ReplaceRovingWith", { petName: pet?.name }) : t("CB.LevelUpChoice.Gain", { petName: pet?.name }), uuid: hunter.petUuid, img: pet?.img }] }));
    }
    const legacy = legacyKnight(draft, cls, level, registry);
    if (legacy) {
      rows.push(decision({ key: DECISIONS.legacy, title: t("CB.LevelUpChoice.OathOfTheEbonBladeProgression"), answers, item: cls, level,
        hint: t("CB.LevelUpChoice.ThisCharacterTookTheOathBefore"),
        options: [{ value: "standard", label: t("CB.LevelUpChoice.KeepCurrentClassFeatures") },
          { value: legacy.identifier, label: t("CB.LevelUpChoice.ApplyProgression", { legacyName: game.i18n.localize(legacy.name) }), img: legacy.img }] }));
    }
    return rows;
  }

  /** What Class Progression left out: skills, tools, masteries, styles, spells of a feat, and so on. */
  async features(draft, registry, state, name = "features") {
    if (!state.nativeComplete || !state.pendingAdvancements?.length) return null;
    const key = [draft.id, state.transactionId, state.pendingAdvancements, state.choiceAnswers ?? []];
    return this.#read(name, key, async () => {
      const manager = LevelUpAdvancementService.createFeatureManager(draft, state);
      const session = LevelUpAdvancementService.createSession(manager, registry, state, { dry: true });
      await CreationChoiceService.drain(manager, session, state.selectedClassIdentifier, "levelUp");
      const owned = new Set(draft.items.map(item => item.id));
      return { questions: [...session.questions.values(), ...await LevelUpFeatureService.cantripQuestions(manager.clone, session, owned, registry, state)],
        traits: session.traits };
    });
  }

  /** The questions of the Eldritch Invocations that are selected on the screen. */
  async invocations(draft, registry, state, picks) {
    if (!picks.length) return [];
    const key = [draft.id, state.transactionId, picks, state.choiceAnswers ?? []];
    return this.#read("invocations", key, () => InvocationChoiceService.read(draft, registry, state, picks));
  }

  /** The Advancements that wait for Spells, because one of their questions belongs there. */
  async later(draft, registry, state) {
    const rows = state.pendingAdvancements ?? [];
    const readings = [];
    for (const row of rows) readings.push(await this.features(draft, registry, { ...state, pendingAdvancements: [row] }, `one:${row.itemId}.${row.advancementId}`));
    return rows.filter((row, index) => readings[index]?.questions.some(isSpellQuestion));
  }
}

export const unanswered = reading => (reading?.questions ?? []).filter(question => !question.complete);

export function assertAnswered(reading) {
  const [open] = unanswered(reading);
  if (open) throw new Error(open.error || t("CB.Common.CompleteThisChoice", { name: open.owners.at(-1).name, title: open.title }));
}

/** Keep one answer of the screen until Continue. An empty selection clears it. */
export function storeAnswer(draft, key, lists, options = {}) {
  return LevelUpDraftManager.stageState(draft, CreationPlanService.answerChanges(LevelUpDraftManager.getState(draft), key, lists, options));
}
