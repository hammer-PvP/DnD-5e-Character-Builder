import { byLevelThenName, requiredLevel } from "../utils/option-order.mjs";
import { NativeAdvancementSupportService } from "./native-advancement-support-service.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { missingFeatLevel } from "./warcraft-content-compatibility.mjs";
import { t } from "../utils/i18n.mjs";

/** The answer that raises ability scores instead of taking a feat. */
export const ABILITY_SCORES = "ability-scores";
const ORDER = ["general", "origin", "fightingStyle", "epicBoon"];

const documents = new Map();

/** Feats of the enabled sources, with their data. Each one is loaded once per session. */
async function load(uuids) {
  const missing = uuids.filter(uuid => !documents.has(uuid));
  if (missing.length) {
    const bulk = await globalThis.dnd5e?.utils?.bulkFromUuid?.(missing);
    const found = bulk ? [...bulk.values()] : await Promise.all(missing.map(uuid => fromUuid(uuid)));
    for (const document of found) if (document) documents.set(document.uuid, document);
  }
  return uuids.map(uuid => documents.get(uuid)).filter(Boolean);
}

function category(document) {
  const subtype = document.system.type?.subtype ?? "";
  const label = CONFIG.DND5E.featureTypes?.feat?.subtypes?.[subtype];
  const text = typeof label === "object" ? label?.label : label;
  return { subtype, label: text ? game.i18n.localize(text) : t("CB.FeatChoiceOptions.OtherFeats") };
}

function reason(actor, document, level) {
  if (!NativeFeatChoiceGuard.isRepeatable(document) && NativeFeatChoiceGuard.findOwnedEquivalent(document, actor)) return t("CB.Common.YouAlreadyHaveIt");
  const missing = NativeAdvancementSupportService.missingRequirement(actor, document, level);
  if (missing) return t("CB.FeatChoiceOptions.Requires", { missing });
  const result = document.system.assertPrerequisites?.(actor, { level, showMessage: false }) ?? true;
  return result === true ? "" : Array.from(result || []).join(" ") || t("CB.Common.PrerequisiteNotMet");
}

/**
 * What a class level offers in place of an ability score increase, under the GM's
 * settings. Read from the enabled sources by category and level, never by name.
 * A feat for a higher level is left out; one that the character cannot take stays, with its reason.
 */
export async function featChoiceOptions(actor, { registry, settings, level, epic = false, recommended = null }) {
  const allowed = option => option.system?.type?.value === "feat"
    && !NativeFeatChoiceGuard.isAbilityScoreImprovement(option)
    && (NativeFeatChoiceGuard.isEpicBoon(option) ? settings.enableEpicBoons : settings.enableFeats);
  const options = registry.preferOptions(registry.allOptionsByType("feat").filter(allowed));
  const order = epic ? ["epicBoon", ...ORDER] : ORDER;
  const rows = (await load(options.map(option => option.uuid)))
    .filter(document => !(Number(document.system.prerequisites?.level ?? missingFeatLevel(document) ?? 0) > level)
      && !(NativeFeatChoiceGuard.isEpicBoon(document) && level < 19))
    .map(document => {
      const { subtype, label } = category(document);
      return { value: document.uuid, uuid: document.uuid, label: document.name, img: document.img, group: label, level: requiredLevel(document),
        rank: (order.indexOf(subtype) + 1) || order.length + 1, reason: reason(actor, document, level),
        requirements: String(document.system.requirements ?? ""), recommended: document.uuid === recommended };
    })
    .sort((left, right) => left.rank - right.rank || left.group.localeCompare(right.group, game.i18n.lang)
      || Number(right.recommended) - Number(left.recommended) || byLevelThenName(row => row.level, row => row.label)(left, right));
  if (settings.enableAbilityScoreImprovement) {
    rows.unshift({ value: ABILITY_SCORES, uuid: null, label: t("CB.Common.AbilityScoreImprovement"), img: "icons/magic/symbols/star-solid-gold.webp",
      group: t("CB.Common.AbilityScores"), rank: 0, reason: "", requirements: "", recommended: false });
  }
  return rows;
}
