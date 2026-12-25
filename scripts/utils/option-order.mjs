import { missingFeatLevel } from "../services/warcraft-content-compatibility.mjs";

/** Level that an option asks for: the circle of a spell, or the prerequisite of a feature. */
export function requiredLevel(document) {
  const { system } = document;
  return Math.max(0, Number(document.type === "spell" ? system.level : system.prerequisites?.level ?? missingFeatLevel(document)) || 0);
}

/**
 * The same, for an option of one choice. A level at which the choice does not exist yet says nothing:
 * an option for level 3 and one without a level are both available when the choice opens at level 3.
 */
export function levelInChoice(document, configuration) {
  const level = requiredLevel(document);
  const opens = Math.min(...Object.entries(configuration?.choices ?? {}).filter(([, row]) => Number(row?.count) > 0).map(([key]) => Number(key)));
  return document.type !== "spell" && level <= opens && Number.isFinite(opens) ? 0 : level;
}

/** Options that ask for a lower level come first, in alphabetical order inside each level. */
export function byLevelThenName(level, name) {
  return (left, right) => (level(left) || 0) - (level(right) || 0) || String(name(left)).localeCompare(String(name(right)), globalThis.game?.i18n?.lang);
}
