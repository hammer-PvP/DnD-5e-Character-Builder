import { MODULE_ID } from "../constants.mjs";
import { hasHeroProgression, warcraftPackEnabled } from "./warcraft-content-compatibility.mjs";
import { reconcileEmbeddedDocuments } from "../utils/embedded-document-utils.mjs";
import { t } from "../utils/i18n.mjs";

const FAITHFUL = "Compendium.dnd-world-warcraft.classes.Item.wowpdnFaithfStee";
const UNDEAD = "Compendium.dnd-world-warcraft.actors.Actor.wowostUndead0000";
const from = doc => doc.flags?.dnd5e?.sourceId ?? doc._stats?.compendiumSource;
const summons = spell => Object.values(spell.system.activities ?? {}).filter(a => a.type === "summon");
const undead = a => a.profiles?.some(profile => profile.uuid === UNDEAD);
const hasForward = (data,id) => Object.values(data.system.activities).some(a => a.type === "forward"
  && a.activity?.id === id && a.consumption?.targets?.some(target => target.type === "itemUses" && !target.target));
const modifier = data => Object.values(data.system.advancement ?? {}).find(a => a.type === "ModifyItem"
  && a.configuration?.changes?.length === 1 && a.configuration.changes[0]._id === "a9UkeALMYUyKMyXi");

// A single known grant, one owned spell, and the exact official rider. Refuse
// ambiguous copies, homebrew substitutions and sources that require new rules.
export function steedIssue(actor) {
  if (!hasHeroProgression(actor,"death-knight") || !warcraftPackEnabled("dnd-world-warcraft.classes")
    || !warcraftPackEnabled("dnd-world-warcraft.actors")) return null;
  if (!actor.items.some(i=>i.type==="class" && i.system?.identifier==="paladin" && Number(i.system?.levels)>=5)) return null;
  const owners = actor.items.filter(i => from(i) === FAITHFUL);
  const mounts = actor.items.filter(i => i.type === "spell" && i.system.identifier === "find-steed");
  if (owners.length !== 1 || mounts.length !== 1) return null;
  const feature = owners[0].toObject(), spell = mounts[0].toObject();
  const entry = modifier(feature);
  const grant = Object.values(feature.system.advancement ?? {}).find(a => a.type === "ItemGrant" &&
    a.value?.added?.[spell._id] && a.configuration.spell?.uses?.requireSlot === false);
  if (!entry || !grant || Number(spell.system.uses?.max) !== 1
    || spell.flags?.dnd5e?.advancementOrigin !== feature._id+"."+grant._id) return null;
  const source = feature.effects.find(e => e._id === entry.configuration.changes[0]._id && e.type === "enchantment");
  const rider = source?.system?.rider?.activities?.find(id => undead(feature.system.activities?.[id] ?? {}));
  if (!rider || source.disabled || source.system.changes?.length || entry.configuration.changes[0].uuid) return null;
  const list = summons(spell);
  const existing = list.filter(undead);
  const base = list.find(a => !undead(a) && hasForward(spell,a._id));
  if (!base || existing.length > 1) return null;
  if (existing.length) {
    const id = existing[0]._id;
    if (hasForward(spell,id) || !entry.value?.modified?.some(m => m.item === spell._id
        && m.riders?.some(uuid => uuid.endsWith(".Activity."+id)))) return null;
  } else if (entry.value?.modified?.length || spell.effects?.some(e =>
      e.flags?.dnd5e?.advancementOrigin === feature._id+"."+entry._id)) return null;
  const identifiers = entry.configuration.changes[0].identifiers ?? [];
  if (identifiers.length && !identifiers.some(v => ["find-steed","spell:find-steed"].includes(v))) return null;
  return {feature,spell,step:entry._id,existing:existing[0]?._id,base:base._id};
}

// Project the source's own ModifyItem on an isolated Actor, exactly as the
// native manager does. No edits to any pack, other copies or summoned Actors.
export async function projectSteed(actor, issue = steedIssue(actor)) {
  if (!issue) return null;
  const {feature,spell,step,base} = issue;
  const template = await fromUuid(FAITHFUL);
  const stock = template?.toObject?.();
  const official = stock && modifier(stock);
  if (!official || !summons(stock).some(undead)) return null;
  const officialTargets = official.configuration.changes[0].identifiers ?? [];
  if (officialTargets.length && !officialTargets.some(id => ["find-steed","spell:find-steed"].includes(id))) return null;
  const updatedFeature = foundry.utils.deepClone(feature);
  let updatedSpell = foundry.utils.deepClone(spell);
  const entry = updatedFeature.system.advancement[step];
  const patch = {};
  if (!issue.existing) {
    const change = entry.configuration.changes[0];
    if (!change.identifiers?.length) {
      change.identifiers = officialTargets.length ? [...officialTargets] : ["find-steed"];
      if (!officialTargets.length) patch.filledTarget = true;
    }
    const copy = actor.clone({}, {keepId:true});
    const feat = copy.items.get(feature._id);
    const adv = feat.advancement?.byId?.[step] ?? feat.system.advancement?.get?.(step);
    if (!adv || typeof adv.apply !== "function" || !adv.configuration?.changes?.[0]?.identifiers?.add)
      throw new Error(t("CB.WarcraftSteedCompatibility.NativeModifyItemSupportIsUnavailable"));
    for (const id of change.identifiers) adv.configuration.changes[0].identifiers.add(id);
    // Scope to the confirmed owned spell, including on systems with a stale derived index.
    const matches = copy.identifiedItems?.get("find-steed");
    if (matches?.size !== 1 || !matches.has(copy.items.get(spell._id))) return null;
    await adv.apply(entry.level ?? 5);
    const result = adv.value.toObject().modified;
    if (result.length !== 1 || result[0].item !== spell._id) return null;
    entry.value = {...entry.value, modified: result};
    updatedSpell = copy.items.get(spell._id).toObject();
    const enchantment = updatedSpell.effects.find(e => e._id === result[0].effect);
    if (!enchantment || enchantment.system?.origin?.item !== feat.uuid) return null;
    // Some 6.x operations carry a flat "system.activities" key. If the native
    // receipt missed it, accept only the one activity bound to this exact effect.
    const dependent = summons(updatedSpell).filter(a => undead(a) && a.flags?.dnd5e?.dependentOn === enchantment._id);
    if (dependent.length === 1 && !result[0].riders.length) {
      result[0].riders.push(".Item."+spell._id+".Activity."+dependent[0]._id);
    }
    if (patch.filledTarget) patch.effectId = enchantment._id;
  }
  const mounts = summons(updatedSpell).filter(undead);
  if (mounts.length !== 1) return null;
  const mount = mounts[0];
  const receipt = entry.value.modified.find(m => m.item === spell._id
    && m.riders?.some(id => id.endsWith(".Activity."+mount._id)));
  if (!receipt) return null;
  if (!hasForward(updatedSpell,mount._id)) {
    // Reuse the existing grant's single item-use pool. A forward carries no
    // independent resource. Register it for native reversal with the same effect.
    const activities = updatedSpell.system.activities;
    const free = Object.values(activities).find(a => a.type === "forward" && a.activity?.id === base
      && a.consumption?.targets?.some(target => target.type === "itemUses" && !target.target));
    if (!free) return null;
    const id = foundry.utils.randomID();
    const forward = foundry.utils.deepClone(free);
    forward._id = id;
    forward.name = t("CB.WarcraftSteedCompatibility.FreeCasting", { mountName: mount.name || t("CB.WarcraftSteedCompatibility.SummonUndeadSteed") });
    forward.activity.id = mount._id;
    forward.flags = {dnd5e:{dependentOn:receipt.effect},[MODULE_ID]:{steedForward:true}};
    activities[id] = forward;
    receipt.riders.push(".Item."+spell._id+".Activity."+id);
    patch.forwardId = id;
  }
  if (Object.keys(patch).length) {
    updatedFeature.flags ??= {};
    (updatedFeature.flags[MODULE_ID] ??= {}).steedCompatibility = {...updatedFeature.flags[MODULE_ID].steedCompatibility,
      ...patch,spellId:spell._id,activityId:mount._id};
  }
  return [updatedFeature,updatedSpell];
}

export async function ensureSteed(draft) {
  const issue = steedIssue(draft);
  if (!issue) return;
  const rows = await projectSteed(draft,issue);
  if (!rows) return;
  await reconcileEmbeddedDocuments(draft,"Item",rows,{characterBuilderSteedCompatibility:true,render:false},new Set());
  if (steedIssue(draft)) throw new Error(t("CB.WarcraftSteedCompatibility.TheUndeadSteedGrantCouldNot"));
}
