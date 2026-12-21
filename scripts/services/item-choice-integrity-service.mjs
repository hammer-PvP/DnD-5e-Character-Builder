import { acceptsClassSpell } from "./warcraft-content-compatibility.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";

/** Read-only source/receipt validation shared by transaction gates. Explicit
 * closed pools are authoritative; open pools use their declared restrictions. */
export class ItemChoiceIntegrityService {
  static sourceUuid(item) {
    return item?.getFlag?.("dnd5e","sourceId") ?? item?.flags?.dnd5e?.sourceId ?? item?._stats?.compendiumSource ?? null;
  }

  static eligible(item,owner,configuration,recordedUuid,actor = item?.actor ?? owner?.actor) {
    if(!item)return false;
    const type=configuration?.type, restriction=configuration?.restriction??{};
    if(type&&item.type!==type)return false;
    const uuid=this.sourceUuid(item);
    // When present, the native receipt must describe the actual acquisition.
    const same=(a,b)=>a===b||SourceResolver.samePackItemUuid(a??"",owner)===b||SourceResolver.samePackItemUuid(b??"",owner)===a;
    if(uuid&&recordedUuid&&!same(uuid,recordedUuid))return false;
    const pool=configuration?.pool??[];
    if(configuration?.allowDrops===false&&Array.isArray(configuration.pool)){
      if(![uuid,recordedUuid].filter(Boolean).some(value=>pool.some(row=>same(typeof row==="string"?row:row.uuid,value))))return false;
    }
    // The native restriction applies to the actual document, not its name.
    if(item.type==="spell") {
      if (actor && !acceptsClassSpell(actor,item,configuration)) return false;
      const level=String(restriction.level??"");
      if(/^\d+$/.test(level)&&Number(item.system?.level)!==Number(level))return false;
      const schools=Array.from(restriction.school??[]);
      if(schools.length&&!schools.includes(item.system?.school))return false;
      const lists=Array.from(restriction.list??[]);
      const registry=globalThis.dnd5e?.registry?.spellLists;
      // Only evaluate a list if all declared lists can actually be resolved.
      if(lists.length&&registry?.ready){
        const resolved=lists.map(id=>{const [type,key]=String(id).split(":");return registry.forType?.(type,key);});
        if(resolved.every(list=>Array.isArray(list?.indexes))&&!resolved.some(list=>list.indexes.some(entry=>entry.system?.identifier===item.system?.identifier)))return false;
      }
    } else if(item.type==="feat"){
      if(restriction.type&&restriction.type!==item.system?.type?.value)return false;
      if(restriction.subtype&&restriction.subtype!==item.system?.type?.subtype)return false;
    }
    return true;
  }

  static selections(actor,owner,local,source=local) {
    const result={valid:new Set(),invalid:[]};
    if(!local)return result;
    const added=new Map();
    for(const [level,row] of Object.entries(local.value?.added??{})){
      if(typeof row==="string")added.set(level,row);
      else for(const [id,uuid] of Object.entries(row??{}))added.set(id,uuid);
    }
    const replacements=new Map();
    for(const row of Object.values(local.value?.replaced??{})){
      if(row?.original&&row?.replacement)replacements.set(row.original,row.replacement);
    }
    const identities=new Set(), processed=new Set();
    for(const [id,uuid] of added){
      let current=id;const seen=new Set();
      while(replacements.has(current)&&!seen.has(current)){seen.add(current);current=replacements.get(current);}
      if(seen.has(current)||processed.has(current))continue;
      processed.add(current);
      const item=actor.items.get(current);
      if(!item)continue;
      const origin=item.getFlag?.("dnd5e","advancementOrigin");
      if(origin&&origin!==`${owner.id}.${local._id??local.id}`)continue;
      const receipt=current===id?uuid:(added.get(current)??this.sourceUuid(item));
      const identifier=CantripAcquisitionService.identifier(item);
      if(!this.eligible(item,owner,source.configuration??{},receipt,actor)||identifier&&identities.has(identifier)){
        result.invalid.push(item);continue;
      }
      if(identifier)identities.add(identifier);
      result.valid.add(item.id);
    }
    return result;
  }

  static invalidChoices(actor) {
    const output=[];
    for(const owner of actor.items)for(const [id,record] of Object.entries(readAdvancementRecords(owner))){
      if(record.type!=="ItemChoice")continue;
      for(const item of this.selections(actor,owner,record).invalid)output.push({owner,advancementId:id,item});
    }
    return output;
  }
}
