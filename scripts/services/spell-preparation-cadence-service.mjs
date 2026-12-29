import { SPELL_PREPARATION_CADENCES } from "../constants.mjs";
import { SpellcastingRulesService } from "./spellcasting-rules-service.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Rules timing for replacing ordinary prepared spells.
 *
 * This deliberately does not describe how a class gains spell access. Access
 * model and preparation cadence are independent: Paladin and Ranger have
 * full-list access and a one-for-one replacement at Long Rest, while
 * Wizard uses a spellbook and refreshes its ordinary prepared list at Long Rest.
 */
export class SpellPreparationCadenceService {
  static LONG_REST = SPELL_PREPARATION_CADENCES.longRest;
  static LONG_REST_REPLACE_ONE = SPELL_PREPARATION_CADENCES.longRestReplaceOne;
  static LEVEL_UP = SPELL_PREPARATION_CADENCES.levelUp;
  static SPECIAL = SPELL_PREPARATION_CADENCES.special;

  static forClass(clsOrIdentifier) {
    return SpellcastingRulesService.forClass(clsOrIdentifier)?.cadence ?? null;
  }

  static allowsLongRest(clsOrIdentifier) {
    return [this.LONG_REST, this.LONG_REST_REPLACE_ONE].includes(this.forClass(clsOrIdentifier));
  }

  static replacesOneAtLongRest(clsOrIdentifier) {
    return this.forClass(clsOrIdentifier) === this.LONG_REST_REPLACE_ONE;
  }

  static allowsLevelUp(clsOrIdentifier) {
    return this.forClass(clsOrIdentifier) === this.LEVEL_UP;
  }

  static label(clsOrIdentifier) {
    switch (this.forClass(clsOrIdentifier)) {
      case this.LONG_REST: return t("CB.Common.LongRest");
      case this.LONG_REST_REPLACE_ONE: return t("CB.SpellPreparationCadence.LongRestReplaceOne");
      case this.LEVEL_UP: return t("CB.Common.LevelUp");
      case this.SPECIAL: return t("CB.SpellPreparationCadence.SpecialRule");
      default: return t("CB.SpellPreparationCadence.Unknown");
    }
  }
}
