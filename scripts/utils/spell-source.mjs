import { MODULE_ID } from "../constants.mjs";
import { badgeText } from "./badge-text.mjs";
import { t } from "./i18n.mjs";

const flag = (item, scope, key) => item?.getFlag?.(scope, key) ?? item?.flags?.[scope]?.[key];

/** The Items that brought this one, from the nearest to the root. */
export function originChain(item, actor) {
  const owners = [];
  const seen = new Set([item?.id]);
  for (let current = item; current;) {
    const id = String(flag(current, "dnd5e", "advancementOrigin") ?? "").split(".")[0];
    current = id && !seen.has(id) ? actor?.items.get?.(id) : null;
    if (current) { seen.add(id); owners.push(current); }
  }
  return owners;
}

/** The species, background or feat that this Item is, or belongs to, when no class comes first. */
export function independentOwner(item, actor) {
  for (const owner of [item, ...originChain(item, actor)]) {
    if (["class", "subclass"].includes(owner?.type)) return null;
    if (["race", "background"].includes(owner?.type)) return owner;
    const { value, subtype } = owner?.system?.type ?? {};
    if (owner?.type === "feat" && value === "feat" && subtype !== "fightingStyle") return owner;
  }
  return null;
}

/**
 * The species, background or feat that a spell belongs to, or null when it belongs to a class.
 * A feat taken with a class level has the class as its root, but its spells are not class
 * spells: they have their own ability, free use and copy. Fighting Styles stay with the class.
 */
export function independentSource(item, actor) {
  if (item?.type !== "spell") return null;
  const flags = item.flags?.[MODULE_ID] ?? {};
  // The class acquired this copy too.
  if (flags.classSpellAccess || flags.levelUpSpell || flags.alwaysPreparedReconciliation?.normalAcquisition) return null;
  return independentOwner(item, actor);
}

/**
 * D&D5e keeps a hidden copy of the spell for each Cast activity on the Actor. It belongs to that
 * activity: the class of the feature never learned or prepared it.
 */
export const isCastCopy = item => item?.type === "spell" && Boolean(flag(item, "dnd5e", "cachedFor"));

/** The Item whose Cast activity keeps this copy. */
const castOwner = (item, actor) => actor?.items.get?.(/(?:^|\.)Item\.([^.]+)/.exec(String(flag(item, "dnd5e", "cachedFor") ?? ""))?.[1]) ?? null;

/** Name to show for where a spell came from. */
export function spellSourceLabel(item, actor) {
  if (isCastCopy(item)) return castOwner(item, actor)?.name ?? "";
  const independent = independentSource(item, actor);
  if (independent) return independent.name;
  const [owner] = originChain(item, actor);
  if (owner) return owner.name;
  const flags = item.flags?.[MODULE_ID] ?? {};
  const identifier = flags.classSpellAccess?.classIdentifier ?? flags.classIdentifier ?? flags.levelUpSpell?.classIdentifier
    ?? /^class:(.+)$/.exec(item.system?.sourceItem ?? "")?.[1];
  const label = flags.featureSpellOwners?.[0]?.label;
  return (label ? badgeText(label) : null)
    ?? actor?.items.find?.(document => document.type === "class" && document.system?.identifier === identifier)?.name ?? "";
}

/** Notice for each spell identifier on the character: "Already known: Fey-Touched, Sorcerer". */
export function knownSpellNotes(actor, { exclude = () => false } = {}) {
  const sources = new Map();
  for (const item of actor?.items ?? []) {
    const identifier = item.type === "spell" ? String(item.system?.identifier ?? "") : "";
    // A class with its whole list on the sheet does not know the spells that it has not prepared.
    if (!identifier || Number(item.system.level) > 0 && !Number(item.system.prepared) && !isCastCopy(item) || exclude(item)) continue;
    const names = sources.get(identifier) ?? sources.set(identifier, new Set()).get(identifier);
    const label = spellSourceLabel(item, actor);
    if (label) names.add(label);
  }
  return new Map([...sources].map(([identifier, names]) => [identifier, names.size ? t("CB.SpellSource.AlreadyKnown", { value: [...names].join(", ") }) : t("CB.Common.AlreadyKnown")]));
}
