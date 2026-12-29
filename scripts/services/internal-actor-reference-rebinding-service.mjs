import { MODULE_ID } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

const RAW_UUID = /(?<![\w.])Actor\.([a-zA-Z0-9]{16})(?:\.Item\.([a-zA-Z0-9]{16}))?(?:\.(Activity|ActiveEffect)\.([a-zA-Z0-9]{16}))?(?![\w.])/g;
const PATHS = new Set(["actor", "item", "activity", "effect"]);
const raw = d => d?.toObject?.() ?? d?._source ?? d;
const values = data => data?.contents ?? (Array.isArray(data) ? data : Object.values(data ?? {}));
const sourceId = doc => doc._id ?? doc.id;
const indexed = docs => new Map(values(docs).map(d => [sourceId(d), d]));
const isInternal = (items, effects, id, type, child) => {
  const item = id && items.get(id);
  if (id && !item) return false;
  if (type === "Activity") return !!item && !!item.system?.activities?.[child];
  if (type === "ActiveEffect") return values(item ? item.effects : effects).some(e => sourceId(e) === child);
  return true;
};

// Old worlds may have no surviving draft. Require independent ownership evidence.
// Equal embedded IDs alone are not proof (clones and foreign casters can share IDs).
function provenLegacy(actor, parent, fx, match, items) {
  const [, from, id, type, child] = match;
  if (!parent || !id || fx.type !== "enchantment" || !fx.transfer || game.actors?.get?.(from)) return false;
  const item = items.get(id);
  if (type === "Activity") {
    const binding = fx.flags?.[MODULE_ID]?.nativeEnchantmentBinding;
    const instance = item.flags?.[MODULE_ID]?.invocationInstance;
    return binding?.invocationItemId === id && binding.targetItemId === parent._id
      && binding.activityId === child && binding.profileId === fx.system?.origin?.profile
      && instance?.targetCantripItemId === parent._id && instance.instanceId === binding.invocationInstanceId
      && item.system.activities[child]?.effects?.some?.(r => r._id === binding.profileId);
  }
  if (type) return false;
  const [owner, step] = (fx.flags?.dnd5e?.advancementOrigin ?? "").split(".");
  const record = item.system?.advancement?.[step];
  return owner === id && record?.type === "ModifyItem"
    && record.value?.modified?.some?.(m => m.item === parent._id && m.effect === fx._id
      && values(item.effects).some(e => e._id === m.change))
    && (parent.flags?.dnd5e?.advancementOrigin?.startsWith(id + ".")
      || fx.flags?.dnd5e?.sourceId?.startsWith("Actor." + actor.id + ".Item." + id + ".ActiveEffect."));
}

function inspect(actor, data, { draftId, apply = false } = {}) {
  const items = indexed(data.items), rows = [];
  const historical = new Set(["_stats","sourceSnapshot","creationTransaction","fixHistory","characterFixBackup",
    "levelUpHistory","creationHistory","runtimeManagementHistory","lastLevelUp","rulesOriginalAdvancement"]);
  function visit(doc, root, key, path, item, fx, structured = false) {
    const value = root?.[key];
    if (typeof value === "string") {
      const after = value.replace(RAW_UUID, (whole, from, id, type, child) => {
        if (from === actor.id || (!structured && !id)) return whole;
        if (draftId ? from !== draftId : !structured || !fx || value !== whole) return whole;
        if (!isInternal(items, data.effects, id, type, child)) return whole;
        const allowed = !!draftId || provenLegacy(actor, item, fx, [whole, from, id, type, child], items);
        if (!allowed) {
          if (id && !game.actors?.get?.(from)) rows.push({ itemId:item?._id, effectId:fx?._id, path,
            name:fx?.name ?? doc.name, before:value, after:null, review:true });
          return whole;
        }
        return whole.replace("Actor." + from, "Actor." + actor.id);
      });
      if (after !== value) {
        rows.push({itemId:item?._id, effectId:fx?._id, path, name:doc.name, before:value, after});
        if (apply) root[key] = after;
      }
    } else if (value && typeof value === "object") {
      for (const k of Object.keys(value)) {
        if (historical.has(k)) continue;
        visit(doc, value, k, path + "." + k, item, fx, structured);
      }
    }
  }
  function effects(doc, item) {
    for (const fx of values(doc.effects)) {
      if (draftId) for (const key of ["origin","description","flags"]) visit(fx,fx,key,key,item,fx);
      for (const key of PATHS) visit(fx,fx.system?.origin,key,"system.origin."+key,item,fx,true);
    }
  }
  if (draftId) for (const key of ["system","prototypeToken"]) visit(data,data,key,key);
  effects(data, null);
  for (const item of items.values()) {
    if (draftId) for (const key of ["system","flags"]) visit(item,item,key,key,item);
    effects(item,item);
  }
  return rows;
}

export class InternalActorReferenceRebindingService {
  // Mutate only the new transaction's detached data, before Foundry indexes enchantments.
  static prepare(actor, draft, data, items) {
    if (!actor.id || !draft?.id || draft.id === actor.id) return [];
    return inspect(actor, {system:data.system,prototypeToken:data.prototypeToken,items,effects:values(actor.effects).map(raw)},
      {draftId:draft.id,apply:true});
  }

  static scan(actor, options={}) {
    if (!actor?.id) return [];
    const source = actor._source ?? raw(actor);
    const data = {system:source.system,prototypeToken:source.prototypeToken,
      items:values(actor.items).map(raw),effects:values(actor.effects).map(raw)};
    return inspect(actor,data,options);
  }

  static resolve(actor,row) {
    const parent = row.itemId ? actor.items.get(row.itemId) : actor;
    return row.effectId ? parent?.effects?.get(row.effectId) : parent;
  }

  static refresh(effect, oldOrigin) {
    const registry = globalThis.dnd5e?.registry?.enchantments;
    if (effect?.isAppliedEnchantment && effect.uuid && effect.origin && effect.origin !== oldOrigin) {
      if (oldOrigin) registry?.untrack?.(oldOrigin,effect.uuid);
      registry?.track?.(effect.origin,effect.uuid);
    }
  }

  static async rebindActor(actor, { draftId, reason = "materialization", render = true } = {}) {
    if (!draftId) return { checked:0, documents:0, references:0, reason };
    const rows = this.scan(actor,{draftId});
    const byDoc = new Map();
    for (const row of rows) {
      const doc = this.resolve(actor,row);
      if (!doc || foundry.utils.getProperty(raw(doc),row.path) !== row.before) continue;
      if (!byDoc.has(doc)) byDoc.set(doc,{});
      byDoc.get(doc)[row.path] = row.after;
    }
    for (const [doc,changes] of byDoc) {
      const origin = doc.origin;
      await doc.update(changes,{render,characterBuilderActorReferenceRebinding:true,characterBuilderActorReferenceRebindingReason:reason});
      this.refresh(doc,origin);
    }
    this.verify(actor,draftId);
    return {checked:rows.length,documents:byDoc.size,references:rows.length,reason};
  }

  static verify(actor,draftId) {
    if (draftId && this.scan(actor,{draftId}).length) throw new Error(t("CB.InternalActorReference.StillPointsToTheDraft"));
  }
}
