import { t } from "./i18n.mjs";

/**
 * The badges are stored on the sheet in English, because other code recognizes them by those words
 * and everyone shares the same sheet. This puts them in the language of the person who looks.
 * Words that are not in the list, such as the names from the books, stay as they are.
 */
const PHRASES = new Map([
  ["Weapon Mastery", "WeaponMastery"], ["Spell Mastery", "SpellMastery"], ["Signature Spell", "SignatureSpell"],
  ["Mystic Arcanum", "MysticArcanum"], ["Magical Discoveries", "MagicalDiscoveries"],
  ["Circle of the Land Spell", "CircleLandSpell"], ["Primal Order: Magician", "PrimalOrderMagician"],
  ["Feature Spell", "FeatureSpell"], ["Known Forms", "KnownForms"], ["Granted Choice", "GrantedChoice"],
  ["Saving Throws", "SavingThrows"], ["Expertise", "Expertise"], ["Mastery", "Mastery"], ["Proficiency", "Proficiency"],
  ["Skills", "Skills"], ["Languages", "Languages"], ["Tools", "Tools"], ["Weapons", "Weapons"], ["Armor", "Armor"],
  ["Signature Spells", "SignatureSpells"], ["Automatic Feature Spell", "AutomaticFeatureSpell"], ["Additional Cantrip", "AdditionalCantrip"],
  ["Known Wild Shape Forms", "KnownWildShapeForms"], ["Choices", "Choices"], ["Choice", "Choice"], ["Land", "Land"], ["Weal", "Weal"], ["Woe", "Woe"],
  ["Missing Target", "MissingTarget"], ["Arid", "Arid"], ["Polar", "Polar"], ["Temperate", "Temperate"], ["Tropical", "Tropical"],
  ["Free cast at base level; no upcast", "FreeBaseLevel"], ["1/Long Rest; no Pact Slot", "OncePerLongRest"],
  ["Free at base level; upcasting requires a spell slot", "FreeUpcastSlot"]
]);
const PATTERNS = [
  [/^Spell Mastery — Level (\d+) Spell$/, "SpellMasteryLevel", ["level"]],
  [/^Signature Spell (\d+)$/, "SignatureSpellNumber", ["number"]],
  [/^Mystic Arcanum · Level (\d+)$/, "MysticArcanumLevel", ["level"]],
  [/^(Arid|Polar|Temperate|Tropical) Land Spells$/, "LandSpells", ["land"]],
  [/^Missing Target: (.+)$/, "MissingTargetNamed", ["target"]]
];

function phrase(text) {
  const key = PHRASES.get(text);
  if (key) return t(`CB.Badge.${key}`);
  for (const [pattern, name, fields] of PATTERNS) {
    const match = pattern.exec(text);
    if (match) return t(`CB.Badge.${name}`, Object.fromEntries(fields.map((field, index) => [field, phrase(match[index + 1])])));
  }
  return text;
}

/** "Category: a, b", "Category [a, b +1]" and "one · two" keep their shape. */
export function badgeText(text) {
  const whole = String(text ?? "");
  const known = phrase(whole);
  if (known !== whole) return known;
  if (whole.includes(" · ")) return whole.split(" · ").map(badgeText).join(" · ");
  const list = /^(.+?) \[(.+)\]$/.exec(whole);
  if (list) return `${phrase(list[1])} [${list[2].split(", ").map(phrase).join(", ")}]`;
  const pair = /^([^:]+): (.+)$/.exec(whole);
  if (pair) return `${phrase(pair[1])}: ${pair[2].split(", ").map(phrase).join(", ")}`;
  return whole;
}

/** The stored badges of an Item, ready to show. */
export const badgesToShow = badges => badges.map(badge => ({ ...badge, label: badgeText(badge.label), tooltip: badgeText(badge.tooltip ?? badge.label) }));
