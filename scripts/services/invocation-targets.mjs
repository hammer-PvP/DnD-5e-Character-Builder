import { asksForAttack } from "../utils/feature-text.mjs";
import { WarlockProjectedCantripService } from "./warlock-projected-cantrip-service.mjs";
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
  // Green-Flame Blade and the like: the attack is made with a weapon, so the data only has the damage.
  if (rows.some(a=>a.type==="attack") || damage && asksForAttack(item)) rules.push("repelling-blast");
  const feet = {ft:1,mi:5280,m:3.3333333333333335,km:3333.33};
  if (damage && Number(range?.value)*feet[range?.units]>=10) rules.push("eldritch-spear");
  return rules;
}

/**
 * New targets by Invocation ID, for the Invocations that have no cantrip or are losing it now.
 * An empty target means that the Invocation is losing its cantrip and the character has no other.
 */
export function invocationRetargets(targetRows, formData, { removeInvocationId, removeCantripId, pendingCantripIdentifiers }) {
  const retargets = new Map();
  const rows = (targetRows ?? []).filter(row => row.id !== removeInvocationId);
  // The cantrip leaves by its own swap, or together with the Invocation that brought it.
  const lost = rows.filter(row => row.stale || !WarlockProjectedCantripService.acquisitionSurvives({
    itemId: row.currentItemId, providerItemIds: row.currentProviderItemIds
  }, { removeInvocationId, removeCantripId }));
  for (const row of lost) {
    const identifier = String(formData.get(`levelUp.invocationTarget.${row.id}`) ?? "");
    const taken = new Set(rows.filter(other => other !== row && other.identifier === row.identifier)
      .map(other => lost.includes(other) ? retargets.get(other.id) : other.currentIdentifier));
    const eligible = row.options.filter(option => !taken.has(option.identifier) && WarlockProjectedCantripService.targetSurvives({
      acquisitions: option.acquisitions ?? [], pendingSelected: pendingCantripIdentifiers.has(option.identifier)
    }, { removeInvocationId, removeCantripId }));
    if (identifier && !eligible.some(option => option.identifier === identifier)) {
      throw new Error(`The new target of ${row.name} is not an eligible Warlock cantrip.`);
    }
    if (!identifier && !row.stale && eligible.length) throw new Error(`Choose the cantrip that ${row.name} improves now.`);
    if (identifier || !row.stale) retargets.set(row.id, identifier);
  }
  return retargets;
}
