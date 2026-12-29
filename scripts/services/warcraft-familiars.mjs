import { warcraftPackEnabled } from "./warcraft-content-compatibility.mjs";
const owners = new Map([
  ["Compendium.dnd-world-warcraft.actors.Actor.wowFelImpEEKWKFi","wowinvPactLegion"],
  ["Compendium.dnd-world-warcraft.actors.Actor.wowVoidwalkerBzr","wowinvCallVoid00"]
]);

// Apply solely to the embedded rider copy. Ordinary Find Familiar retains its options.
export function familiarRepairs(actor, spell) {
  if (spell?.system?.identifier!=="find-familiar" || spell.type!=="spell" ||
    !warcraftPackEnabled("dnd-world-warcraft.classes") || !warcraftPackEnabled("dnd-world-warcraft.actors")) return [];
  const repairs = [];
  for (const a of Object.values(spell.system.activities ?? {})) {
    const source = a.profiles?.length===1 && owners.get(a.profiles[0].uuid);
    if (!source || a.type!=="summon") continue;
    const uuid = "Compendium.dnd-world-warcraft.classes.Item."+source;
    const inv = actor.items.find(i=>(i.flags?.dnd5e?.sourceId || i._stats?.compendiumSource)===uuid);
    if (!inv || !spell.effects?.some(e=>e.type==="enchantment" &&
        e.system?.origin?.item?.endsWith(".Item."+inv.id) &&
        Object.values(inv.toObject().system.advancement ?? {}).some(step=>step.type==="ModifyItem" &&
          step.value?.modified?.some(m=>m.item===spell._id && m.effect===e._id &&
            m.riders?.some(path=>path.endsWith(".Activity."+a._id)))))) continue;
    const pact=actor.items.find(i=>i.id===spell.flags?.dnd5e?.advancementOrigin?.split(".")[0] &&
      (i.flags?.dnd5e?.sourceId || i._stats?.compendiumSource)==="Compendium.dnd-world-warcraft.classes.Item.wowinvPactLegion");
    if (!pact) continue;
    const patch = {};
    if ([...(a.creatureTypes ?? [])].sort().join(",")==="celestial,fey,fiend") patch.creatureTypes=["fiend"];
    if (a.activation?.type==="action" && a.activation.override===false)
      patch.activation={...a.activation,override:true,value:1};
    if (a.consumption?.spellSlot===true) patch.consumption={...a.consumption,spellSlot:false};
    if (Object.keys(patch).length) repairs.push({id:a._id,owner:inv.id,patch});
  }
  return repairs;
}
export function prepareFamiliars(actor,rows) {
  for (const row of rows) for (const repair of familiarRepairs(actor,row))
    Object.assign(row.system.activities[repair.id],repair.patch);
}
