import { MODULE_ID } from "../constants.mjs";
import { CharacterDataNormalizerService as Guard } from "./character-data-normalizer-service.mjs";
import { InternalActorReferenceRebindingService as References } from "./internal-actor-reference-rebinding-service.mjs";
import { documentFingerprint, reconcileEmbeddedDocuments } from "../utils/embedded-document-utils.mjs";
import { invocationLevels } from "./invocation-acquisition.mjs";
import { steedIssue, projectSteed } from "./warcraft-steed-compatibility.mjs";

import { AgonizingBlastBindingService as Invocations } from "./agonizing-blast-binding-service.mjs";
import { familiarRepairs } from "./warcraft-familiars.mjs";
import { t } from "../utils/i18n.mjs";

const KEY = "characterFixBackup";
const used = new Set();
const raw = item => item.toObject();
const snap = (actor,ids) => ids.map(id=>raw(actor.items.get(id)));
const stamp = records => records.map(data=>documentFingerprint(data,"Item"));
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const protect = actor => {
  if (!actor || !Guard.canFix(actor)) throw new Error(t("CB.CharacterFixes.CharacterIsProtectedOrBeingEdited"));
};
const readBackup = actor => {
  try {
    const data = JSON.parse(actor.getFlag(MODULE_ID,KEY) ?? "null");
    return data?.actorId === actor.id && data.before?.length && data.before.every(d=>actor.items.has(d._id)) ? data : null;
  } catch { return null; }
};
function refreshBindings(actor,old) {
  for (const item of old) for (const e of item.effects ?? []) {
    const doc = actor.items.get(item._id)?.effects?.get(e._id);
    const origin = e.system?.origin;
    if (doc) References.refresh(doc,origin?.activity ?? origin?.item ?? e.origin);
  }
}

export class CharacterFixesService {
  static inspect(actors = [...game.actors]) {
    const rows = [];
    for (const actor of actors) {
      if (!Guard.canFix(actor)) continue;
      const add = (id,kind,label,ids,extra={}) => rows.push({
        id:actor.id+"."+id,actorId:actor.id,name:actor.name,kind,label,ids,
        stamp:stamp(snap(actor,ids)),...extra
      });
      for (const ref of References.scan(actor)) {
        if (!ref.itemId || !ref.effectId) continue;
        add(ref.itemId+"."+ref.effectId+"."+ref.path,"reference",
          ref.name+" · "+ref.path+" · "+(ref.review ? t("CB.CharacterFixes.UnverifiedOriginReviewOnly") : t("CB.CharacterFixes.RestoreLocalReference")),
          [ref.itemId],{ref,review:ref.review});
      }
      for (const item of actor.items) {
        if (item.system?.identifier==="find-familiar") {
          for (const repair of familiarRepairs(actor,item.toObject())) add(item.id+"."+repair.id,"familiar",
            t("CB.CharacterFixes.FindFamiliarRestoreWarcraftSummonSettings", { name: actor.items.get(repair.owner).name }),[item.id,repair.owner],{repair});
        }
        if (item.system?.identifier==="eldritch-invocations") {
          for (const step of Object.values(item.toObject().system.advancement ?? {})) {
            const replaced = JSON.stringify(step.value?.replaced ?? {});
            for (const level of Object.values(step.value?.added ?? {})) for (const [id,source] of Object.entries(level ?? {})) {
              if (typeof source!=="string" || !source.startsWith("Compendium.") || actor.items.has(id) || replaced.includes(id)) continue;
              add(item.id+".missing."+id,"orphan",t("CB.CharacterFixes.MissingItemReviewOnly", { itemName: item.name, id, source }),[item.id],{review:true});
            }
          }
        }
        const missing = Invocations.missingBinding(actor,item);
        if (missing) add(item.id+".binding","binding",t("CB.CharacterFixes.ApplyTo", { itemName: item.name, missingName: missing.name }),[item.id,missing.id]);
        const instance = item.flags?.[MODULE_ID]?.invocationInstance;
        if (!instance) continue;
        const levels = invocationLevels(actor,item);
        if (levels?.characterLevel && (instance.acquiredAtCharacterLevel !== levels.characterLevel
          || instance.acquiredAtWarlockLevel !== levels.classLevel)) {
          add(item.id+".level","invocation",t("CB.CharacterFixes.CharacterLevelWarlockLevel", { itemName: item.name, characterLevel: levels.characterLevel, classLevel: levels.classLevel }),[item.id],{levels});
        }
      }
      const issue = steedIssue(actor);
      if (issue) add("steed","steed",t("CB.CharacterFixes.FindSteedRestoreTheUndeadOption"),
        [issue.feature._id,issue.spell._id]);
    }
    return rows;
  }

  static backups() {
    return Array.from(game.actors).filter(actor=>Guard.canFix(actor) && readBackup(actor)?.after).map(actor=>{
      const b = readBackup(actor);
      return {actorId:actor.id,name:actor.name,when:b.when,
        safe:same(stamp(snap(actor,b.before.map(i=>i._id))),b.after)};
    });
  }

  static async run(selection) {
    const results = [];
    for (const actorId of new Set(selection.map(r=>r.actorId))) {
      const actor = game.actors.get(actorId);
      const entry = {name:actor?.name ?? actorId,ok:false};
      results.push(entry);
      if (used.has(actorId)) {entry.error=t("CB.CharacterFixes.AlreadyInProgress"); continue;}
      used.add(actorId);
      try {
        protect(actor);
        const current = this.inspect([actor]);
        const selected = selection.filter(r=>r.actorId===actorId);
        const valid = current.filter(row=> !row.review && selected.some(original=>original.id===row.id
          && original.label===row.label && same(original.stamp,row.stamp)));
        if (valid.length !== selected.length || !valid.length) throw new Error(t("CB.CharacterFixes.DataChangedScanAgain"));
        const ids = [...new Set(valid.flatMap(r=>r.ids))];
        const before = snap(actor,ids);
        const records = new Map(foundry.utils.deepClone(before).map(i=>[i._id,i]));
        if (valid.some(v=>v.kind==="steed")) {
          const projected = await projectSteed(actor);
          if (!projected || !projected.every(i=>records.has(i._id))) throw new Error(t("CB.CharacterFixes.CheckTheInstalledWarcraftSourceAnd"));
          for (const row of projected) records.set(row._id,row);
        }
        for (const r of valid) {
          if (r.kind==="familiar") Object.assign(records.get(r.ids[0]).system.activities[r.repair.id],r.repair.patch);
          if (r.kind==="reference") {
            const fx = records.get(r.ref.itemId).effects.find(e=>e._id===r.ref.effectId);
            if (foundry.utils.getProperty(fx,r.ref.path)!==r.ref.before) throw new Error(t("CB.CharacterFixes.OriginChanged"));
            foundry.utils.setProperty(fx,r.ref.path,r.ref.after);
          } else if (r.kind==="invocation") {
            const data = records.get(r.ids[0]).flags[MODULE_ID].invocationInstance;
            data.acquiredAtCharacterLevel = r.levels.characterLevel;
            data.acquiredAtWarlockLevel = r.levels.classLevel;
          }
        }
        protect(actor);
        if (!same(stamp(before),stamp(snap(actor,ids)))) throw new Error(t("CB.CharacterFixes.ItemsChangedScanAgain"));
        const backup = {actorId,when:Date.now(),before};
        const prior = actor.getFlag(MODULE_ID,KEY);
        await actor.setFlag(MODULE_ID,KEY,JSON.stringify(backup));
        let started = false;
        try {
          protect(actor);
          if (!same(stamp(before),stamp(snap(actor,ids)))) throw new Error(t("CB.CharacterFixes.ItemsChangedScanAgain"));
          started = true;
          await this.#write(actor,[...records.values()],before);
          const only=new Set(valid.filter(r=>r.kind==="binding").map(r=>r.ids[0]));
          if (only.size) {
            const result=await Invocations.reconcileActor(actor,{only,reason:"fix",render:false});
            if (result.applied!==only.size) throw new Error(t("CB.CharacterFixes.InvocationBindingCouldNotBeVerified"));
          }
          const remaining = this.inspect([actor]);
          const failed = remaining.find(r=>valid.some(v=>r.id===v.id));
          if (failed) throw new Error(t("CB.CharacterFixes.VerificationFailedFor", { label: failed.label }));
          backup.after = stamp(snap(actor,ids));
          await actor.setFlag(MODULE_ID,KEY,JSON.stringify(backup));
          entry.ok=true;
          entry.count=valid.length;
        } catch (err) {
          if (started) await this.#write(actor,before,snap(actor,ids));
          if (prior) await actor.setFlag(MODULE_ID,KEY,prior);
          else await actor.unsetFlag(MODULE_ID,KEY);
          throw err;
        }
      } catch (error) { entry.error=error.message; }
      finally { used.delete(actorId); }
    }
    return results;
  }

  static async undo({actorId,when}) {
    const actor = game.actors.get(actorId);
    protect(actor);
    const saved = readBackup(actor);
    if (used.has(actorId) || !saved?.after || saved.when !== when) throw new Error(t("CB.CharacterFixes.NoMatchingSafeBackup"));
    const current = snap(actor,saved.before.map(row=>row._id));
    if (!same(stamp(current),saved.after)) throw new Error(t("CB.CharacterFixes.AnAffectedItemChangedRestoreSkipped"));
    used.add(actorId);
    try {
      try { await this.#write(actor,saved.before,current); }
      catch (error) { await this.#write(actor,current,saved.before); throw error; }
      await actor.unsetFlag(MODULE_ID,KEY);
    } finally { used.delete(actorId); }
  }

  static async #write(actor,rows,old) {
    await reconcileEmbeddedDocuments(actor,"Item",rows,{render:false,characterBuilderFix:true},new Set());
    refreshBindings(actor,old);
    actor.sheet?.render?.(false);
  }
}
