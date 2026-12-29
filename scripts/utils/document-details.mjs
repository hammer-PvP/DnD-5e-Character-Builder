import { t } from "./i18n.mjs";
import { systemText } from "./system-text.mjs";

/** The facts of a spell, in the words that D&D5e prepares for its own sheet. */
function facts(document) {
  const labels = document.labels ?? document.system?.labels ?? {};
  if (document.type !== "spell") {
    const requirements = String(document.system?.requirements ?? "").trim();
    return requirements ? [{ label: t("CB.Stage.Requires"), value: requirements }] : [];
  }
  return [["CB.Stage.CastingTime", labels.activation], ["CB.Stage.Range", labels.range],
    ["CB.Stage.Components", labels.components?.full ?? labels.components?.vsm], ["CB.Stage.Duration", labels.concentrationDuration ?? labels.duration]]
    .filter(([, value]) => value).map(([key, value]) => ({ label: t(key), value: String(value) }));
}

function kindOf(document) {
  const { DND5E } = CONFIG;
  if (document.type === "spell") {
    const { level, school } = document.system ?? {};
    return [DND5E.spellLevels?.[level], DND5E.spellSchools?.[school]?.label].filter(Boolean).join(" · ");
  }
  return systemText(document.system?.type?.label) || game.i18n.localize(CONFIG.Item?.typeLabels?.[document.type] ?? "") || "";
}

/** Everything that the details column shows of a spell, feature, item or background. */
export async function documentDetails(document, { kind = null, description = null } = {}) {
  description ??= await foundry.applications.ux.TextEditor.implementation.enrichHTML(document.system?.description?.value ?? "", {
    async: true, relativeTo: document, secrets: Boolean(document.isOwner)
  });
  return { name: document.name, img: document.img, kind: kind ?? kindOf(document), facts: facts(document), description };
}
