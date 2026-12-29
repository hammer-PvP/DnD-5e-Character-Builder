import { MODULE_ID } from "../constants.mjs";
import { readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { spellSourceLabel, isCastCopy } from "../utils/spell-source.mjs";
import { NativeItemChoiceService } from "./native-item-choice-service.mjs";
import { PreparedSpellLimitService } from "./prepared-spell-limit-service.mjs";
import { SpellcastingRulesService } from "./spellcasting-rules-service.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { WildShapeEligibilityService } from "./wild-shape-eligibility-service.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * What the level itself asks about magic is in Spells. Every other choice is in Class Progression or Class Features,
 * and so is all that an option chosen in this level asks: it stays beside that option.
 */
export const isSpellQuestion = question => (question.kind === "ability" || question.itemType === "spell") && !question.beside;

/** Which screens this level needs, and what each one shows. No class, book or feature is named here. */
export class LevelUpStageService {
  static SCREENS = Object.freeze(["features", "spells"]);

  static #native(nativeChoices, spells) {
    return { sections: nativeChoices.sections.filter(row => row.spell === spells), otherSwaps: nativeChoices.otherSwaps.filter(row => row.spell === spells) };
  }

  /** What the Class Features and Spells screens take from the rules of the level. */
  static views(rules) {
    const features = this.#native(rules.nativeChoices, false);
    const spells = this.#native(rules.nativeChoices, true);
    const own = rules.features;
    return {
      native: { features, spells },
      features: Boolean(rules.sourceFeats.active || features.sections.length || features.otherSwaps.length || rules.metamagic.active
        || rules.invocations.count || rules.invocations.replacement.available || rules.invocations.owned?.some(row => row.stale)
        || rules.pactOfTheTome.visible || own.optionSections.length || own.wildShape.count || own.land.required),
      spells: Boolean(rules.spellListIssue || rules.cantripCount || rules.hasSpellSelection || rules.savant.count || rules.preparation.active
        || rules.replacement.available || rules.hasCantripSwap || rules.automaticCount
        || spells.sections.length || spells.otherSwaps.length || own.spellSections.length || own.targetSpellSections.length
        || own.replacementSections.some(section => section.available))
    };
  }

  /** Spells that the level brought without a choice, with their origin. */
  static gainedSpells(draft, base, chosen = new Set()) {
    const before = new Set((base?.items ?? []).map(item => item._id));
    return base ? draft.items.filter(item => item.type === "spell" && !before.has(item.id) && !isCastCopy(item)
      && item.getFlag("dnd5e", "advancementOrigin") && !chosen.has(item.getFlag("dnd5e", "sourceId"))
      && !item.getFlag(MODULE_ID, "levelUpSpell"))
      .map(item => {
        const uses = String(item.system?.uses?.max ?? "");
        const always = Number(item.system?.prepared) === SpellPreparationPolicyService.ALWAYS_PREPARED;
        const kind = Number(item.system?.level) === 0 ? t("CB.Common.Cantrip") : always ? t("CB.Common.AlwaysPrepared") : t("CB.Common.Level", { level: item.system?.level });
        return { uuid: item.uuid, name: item.name, img: item.img,
          text: [kind, uses && uses !== "0" ? (uses === "1" ? t("CB.LevelUpStage.FreeUse", { uses }) : t("CB.LevelUpStage.FreeUses", { uses })) : "", spellSourceLabel(item, draft)].filter(Boolean).join(" · ") };
      }).sort((left, right) => left.name.localeCompare(right.name, game.i18n.lang)) : [];
  }

  /**
   * Before Class Progression is confirmed, the menu already names the screens that come next. The level exists
   * only in memory then, so this reads its data and not the rules of each class. Afterwards `views` decides.
   */
  static upcoming(actor, cls, level, later, owned) {
    const screens = { features: later.some(row => !row.spell), spells: later.some(row => row.spell) };
    if (!cls) return screens;
    const identifier = cls.system?.identifier;
    const subclass = actor.items.find(item => item.type === "subclass" && item.system?.classIdentifier === identifier);
    const casts = item => (item?.system?.spellcasting?.progression ?? "none") !== "none";
    screens.spells ||= casts(subclass) || casts(cls) && this.#casterChooses(actor, cls);
    screens.features ||= this.#managedFeature(actor, cls, level);
    for (const { spell } of NativeItemChoiceService.offers(actor, cls, level, owned)) screens[spell ? "spells" : "features"] = true;
    return screens;
  }

  /** A class that prepares after a Long Rest has nothing to choose when it gains no place and no cantrip. */
  static #casterChooses(actor, cls) {
    if (SpellcastingRulesService.forClass(cls)?.access !== "fullList" || SpellcastingRulesService.swapsCantrip(cls)) return true;
    return PreparedSpellLimitService.normalPreparedSpells(actor, cls).length < PreparedSpellLimitService.maxPrepared(cls);
  }

  /** An Invocation or a Metamagic option can be swapped at every level, or the level gives the first ones. */
  static #hasChosenOptions(actor, cls) {
    return actor.items.some(item => item.type === "feat" && ["eldritchInvocation", "metamagic"].includes(item.system?.type?.subtype))
      || Object.values(readAdvancementRecords(cls)).some(row => row.type === "ScaleValue" && row.configuration?.identifier === "invocations-known"
        && Object.entries(row.configuration.scale ?? {}).some(([at, step]) => Number(at) <= Number(cls.system.levels) && Number(step?.value) > 0));
  }

  /** The choices that Character Builder keeps outside D&D5e's Advancements: beast forms, the first land, Invocations and Metamagic. */
  static #managedFeature(actor, cls, level) {
    const feature = identifier => actor.items.find(item => item.type === "feat" && item.system?.identifier === identifier);
    if (feature("circle-of-the-land-spells") && cls.system.identifier === "druid" && level === 3) return true;
    if (["sorcerer", "warlock"].includes(cls.system.identifier) && level > 1 && this.#hasChosenOptions(actor, cls)) return true;
    const wildShape = feature("wild-shape");
    if (!wildShape || cls.system.identifier !== "druid" || level < 2) return false;
    const { tracked, count } = WildShapeEligibilityService.resolve(actor, cls, level);
    return Boolean(tracked) && count > (wildShape.getFlag(MODULE_ID, "knownWildShapeForms") ?? []).length;
  }
}
