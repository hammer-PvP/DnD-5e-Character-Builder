/**
 * Rules that the books give only in the text of a feat or feature, so they are read from
 * the text and never from the name of a feat. A text in another language or wording leaves
 * the data of the source as it is.
 */
const ABILITIES = Object.freeze({ strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" });

export function plainText(item) {
  return String(item?.system?.description?.value ?? "").replace(/<[^>]+>/g, " ")
    .replace(/&(?:rsquo|lsquo|#39|apos);/g, "'").replace(/’/g, "'").replace(/\s+/g, " ");
}

/** "Wisdom is your spellcasting ability for them." A list of abilities to choose from does not count. */
export function statedSpellAbility(item) {
  const match = /(\bor |,\s*)?\b(strength|dexterity|constitution|intelligence|wisdom|charisma) is your spellcasting ability for\b/i.exec(plainText(item));
  return match && !/or /i.test(match[1] ?? "") ? ABILITIES[match[2].toLowerCase()] : null;
}

/** "The spells' spellcasting ability is the ability increased by this feat." */
export function usesRaisedAbility(item) {
  return /spellcasting ability\b[^.]*\bis the ability increased by this feat\b/i.test(plainText(item));
}

/** "Whenever you gain a Paladin level, you can replace one of these cantrips": the class named, or null. */
export function cantripSwapClass(item) {
  return /whenever you gain an? ([^.,]+?) level, you can replace one of these cantrips with another\b/i.exec(plainText(item))?.[1] ?? null;
}

/** "Whenever you gain a new level, you can replace one of the spells you chose for this feat with a different spell of the same level." */
export function swapsChosenSpell(item) {
  return /whenever you gain a new level, you can replace one of the spells you chose for this feat with a different spell of the same level\b/i.test(plainText(item));
}

/** "Make a melee attack with it against one creature." A condition such as "if you make an attack roll" does not count. */
export function asksForAttack(item) {
  return /(?<!\b(?:if|when|whenever|until|before|after) you )\bmake (?:a|an|one)(?: (?:melee|ranged|single|weapon|spell|unarmed|or))* attack\b/i.test(plainText(item));
}
