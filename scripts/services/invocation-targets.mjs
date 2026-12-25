// Rules are applied to resolved documents, including pending Level Up spells.
export const bindings = new Set(["agonizing-blast","repelling-blast","eldritch-spear"]);
export const requirements = Object.freeze({
  "agonizing-blast": "deals damage",
  "repelling-blast": "makes an attack roll",
  "eldritch-spear": "deals damage and has a range of 10 feet or more"
});

/** The cantrip on which the player used the Invocation's own native activity, outside Character Builder. */
export function manualTarget(actor, invocation) {
  const marker = `.Item.${invocation.id}.`;
  return [...actor.items].find(item => item.type === "spell" && [...(item.effects ?? [])].some(effect => effect.type === "enchantment"
    && !(effect.flags?.["dnd5e-character-builder"]?.nativeEnchantmentBinding)
    && [effect.system?.origin?.activity, effect.origin].some(origin => `${origin ?? ""}.`.includes(marker)))) ?? null;
}

export function targetRules(item) {
  if (item?.type !== "spell" || Number(item.system?.level)!==0) return [];
  const {activities,range} = item.system;
  const rows = activities?.values ? [...activities.values()] : Object.values(activities ?? {});
  const damage = rows.some(a=>a.damage?.includeBase || (a.damage?.parts?.size ?? a.damage?.parts?.length)>0);
  const rules = damage ? ["agonizing-blast"] : [];
  if (rows.some(a=>a.type==="attack")) rules.push("repelling-blast");
  const feet = {ft:1,mi:5280,m:3.3333333333333335,km:3333.33};
  if (damage && Number(range?.value)*feet[range?.units]>=10) rules.push("eldritch-spear");
  return rules;
}
