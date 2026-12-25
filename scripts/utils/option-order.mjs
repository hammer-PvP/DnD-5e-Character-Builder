import { missingFeatLevel } from "../services/warcraft-content-compatibility.mjs";

/** Level that an option asks for: the circle of a spell, or the prerequisite of a feature. */
export function requiredLevel(document) {
  const { system } = document;
  return Math.max(0, Number(document.type === "spell" ? system.level : system.prerequisites?.level ?? missingFeatLevel(document)) || 0);
}

/** Options that ask for a lower level come first, in alphabetical order inside each level. */
export function byLevelThenName(level, name) {
  return (left, right) => (level(left) || 0) - (level(right) || 0) || String(name(left)).localeCompare(String(name(right)), globalThis.game?.i18n?.lang);
}
