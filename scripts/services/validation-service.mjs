import { MODULE_ID } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

export class ValidationService {
  static validateDraft(draft) {
    const issues = [];
    const species = draft.items.find(item => item.type === "race");
    const background = draft.items.find(item => item.type === "background");
    const cls = draft.items.find(item => item.type === "class");

    if (!species) issues.push(t("CB.Validation.SpeciesIsMissing"));
    if (!background) issues.push(t("CB.Validation.BackgroundIsMissing"));
    if (!cls) issues.push(t("CB.Validation.ClassIsMissing"));

    if (cls) {
      const totalLevels = draft.items
        .filter(item => item.type === "class")
        .reduce((sum, item) => sum + Number(item.system.levels ?? 0), 0);
      if (totalLevels !== 1) issues.push(t("CB.Validation.TheDraftMustBeCharacterLevel", { totalLevels }));

      const hp = Number(draft.system.attributes.hp.value ?? 0);
      if (hp <= 0) issues.push(t("CB.Validation.HitPointsWereNotCalculated"));

      const progression = cls.system.spellcasting?.progression ?? "none";
      if (progression !== "none" && !draft.getFlag(MODULE_ID, "buildState")?.spellAccessSaved) {
        issues.push(t("CB.Validation.ClassSpellAccessHasNotBeen"));
      }
    }

    return issues;
  }
}
