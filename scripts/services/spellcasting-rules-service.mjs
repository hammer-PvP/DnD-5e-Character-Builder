import { MODULE_ID, SPELL_ACCESS_MODELS, SPELL_PREPARATION_CADENCE_BY_CLASS, SPELL_PREPARATION_CADENCES } from "../constants.mjs";
import { AdditionalNativeSpellProgressionService } from "./additional-native-spell-progression-service.mjs";
import { t } from "../utils/i18n.mjs";

const { longRest, longRestReplaceOne, levelUp } = SPELL_PREPARATION_CADENCES;

/** What the GM can choose for a class, in the words of the settings window. */
export const SPELLCASTING_RULES = Object.freeze([
  { id: levelUp, access: "limited", get label() { return t("CB.SpellcastingRules.OnlyTheChosenSpellsOneSwap"); } },
  { id: longRestReplaceOne, access: "fullList", get label() { return t("CB.SpellcastingRules.TheWholeClassListOneSwap"); } },
  { id: longRest, access: "fullList", get label() { return t("CB.SpellcastingRules.TheWholeClassListAnySwap"); } }
]);

/**
 * LIMITATION (D&D5e 6.1): when a class changes its prepared spells, whether it receives its
 * whole list and whether it can swap a cantrip exist only as text of its spellcasting feature.
 * The 2024 books always use these sentences.
 */
const SENTENCES = Object.freeze({
  [longRest]: /finish a long rest,? you can change your list of prepared spells/i,
  [longRestReplaceOne]: /finish a long rest,? you can replace one (?:spell|of the spells) on your list/i,
  [levelUp]: /gain an? [^.,]*\blevel,? you can replace one (?:spell|of the spells) on your list/i
});
const CANTRIP_SENTENCE = /gain an? [^.,]*\blevel,? you can replace one of your cantrips/i;
const SPELLBOOK = /\bspellbook\b/i;

const plain = html => String(html ?? "").replace(/&amp;/g, "&").replace(/[@&]\w+\[([^\]]*)\](?:\{([^}]*)\})?/g, (_, id, label) => label ?? id)
  .replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const identifierOf = cls => String((typeof cls === "string" ? cls : cls?.system?.identifier) ?? "").trim().toLowerCase();

/**
 * How a spellcasting class receives and changes its spells. The GM's choice comes first, then the
 * text of the class, then the table of the Player's Handbook classes. A class with ordinary spell
 * slots that none of them describes works like a Bard, and the player reads a notice.
 */
export class SpellcastingRulesService {
  /** `{cadence, access, source}`, or `null` for a class with its own rules or without spells. */
  static forClass(cls) {
    const identifier = identifierOf(cls);
    if (!identifier) return null;
    if (SPELL_ACCESS_MODELS.spellbook.has(identifier)) {
      return { cadence: SPELL_PREPARATION_CADENCE_BY_CLASS[identifier], access: "spellbook", source: "table" };
    }
    const chosen = this.#rule(globalThis.game?.settings?.get?.(MODULE_ID, "settings")?.spellcastingRules?.[identifier]);
    if (chosen && !this.#native(cls)) return { ...chosen, source: "gm" };
    const text = this.#text(cls);
    const cadence = SPELLBOOK.test(text) ? null : Object.keys(SENTENCES).find(key => SENTENCES[key].test(text));
    // A class with its own progression and a prepared list receives the whole list, like a Cleric. Its book may
    // be in another language, so without a sentence that says otherwise it also changes them like a Cleric.
    if (this.#native(cls)) return { cadence: cadence === longRestReplaceOne ? cadence : longRest, access: "fullList", source: "registered" };
    if (cadence) return { ...this.#rule(cadence), source: "book" };
    if (SPELL_PREPARATION_CADENCE_BY_CLASS[identifier]) {
      return { ...this.#rule(SPELL_PREPARATION_CADENCE_BY_CLASS[identifier]), source: "table" };
    }
    return typeof cls !== "string" && this.isOrdinaryCaster(cls) ? { ...this.#rule(levelUp), source: "default" } : null;
  }

  /** The class text lets the player change one cantrip on each new level. */
  static swapsCantrip(cls) {
    return CANTRIP_SENTENCE.test(this.#text(cls));
  }

  static isOrdinaryCaster(cls) {
    const progression = String(cls?.system?.spellcasting?.progression ?? "none");
    return progression !== "none" && !AdditionalNativeSpellProgressionService.isAdditionalRegistered(progression);
  }

  static notice(cls) {
    return this.forClass(cls)?.source === "default"
      ? t("CB.SpellcastingRules.CharacterBuilderCouldNotReadWhen", { clsName: cls.name })
      : "";
  }

  /** The rows of the settings window: every ordinary caster of the enabled sources. */
  static settingRows(classes, stored = {}) {
    const rows = new Map();
    for (const cls of classes) {
      const identifier = identifierOf(cls);
      if (rows.has(identifier) || SPELL_ACCESS_MODELS.spellbook.has(identifier) || !this.isOrdinaryCaster(cls)) continue;
      rows.set(identifier, { identifier, name: cls.name, img: cls.img,
        options: SPELLCASTING_RULES.map(rule => ({ ...rule, selected: stored?.[identifier] === rule.id })) });
    }
    return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, globalThis.game?.i18n?.lang));
  }

  static #rule(id) {
    const rule = SPELLCASTING_RULES.find(row => row.id === id);
    return rule ? { cadence: rule.id, access: rule.access } : null;
  }

  /** A class with its own registered progression keeps the rules of its module. */
  static #native(cls) {
    return typeof cls !== "string" && AdditionalNativeSpellProgressionService.hasPreparedClassList(cls);
  }

  /** The class text and the features that the class itself granted to its Actor. */
  static #text(cls) {
    if (!cls || typeof cls === "string") return "";
    const granted = [...cls.actor?.items ?? []].filter(item => item.type === "feat"
      && [item.flags?.dnd5e?.advancementOrigin, item.flags?.dnd5e?.advancementRoot].some(origin => String(origin ?? "").split(".")[0] === cls.id));
    return granted.map(item => plain(item.system?.description?.value)).join(" ");
  }
}
