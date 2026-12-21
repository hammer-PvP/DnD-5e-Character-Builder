// Rules are applied to resolved documents, including pending Level Up spells.
export const bindings = new Set(["agonizing-blast","repelling-blast","eldritch-spear"]);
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
