import { advancementError } from "../utils/errors.mjs";
import { MODULE_ID } from "../constants.mjs";
import { readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { independentSource } from "../utils/spell-source.mjs";

/** Semantic identity is identifier, while entitlement coverage requires actual
 * native receipts or explicit CB ownership. Never infer identity from a name. */
export class CantripAcquisitionService {
  static identifier(item) {
    return item?.type === "spell" && Number(item.system?.level) === 0
      ? String(item.system?.identifier ?? "").trim() : "";
  }

  static classFor(actor,item,seen=new Set()) {
    if (!item || seen.has(item.id)) return null;
    seen.add(item.id);
    if (independentSource(item,actor)) return null;
    if (item.type==="class") return item.system?.identifier ?? null;
    if (item.type==="subclass") return item.system?.classIdentifier ?? null;
    const explicit=item.getFlag?.(MODULE_ID,"classIdentifier") ?? item.getFlag?.(MODULE_ID,"levelUpSpell")?.classIdentifier;
    if(explicit)return explicit;
    const source=String(item.system?.sourceItem??"");
    if(source.startsWith("class:"))return source.slice(6);
    if(source.startsWith("subclass:"))return actor.items.find(i=>i.type==="subclass"&&i.system?.identifier===source.slice(9))?.system?.classIdentifier??null;
    const origin=String(item.getFlag?.("dnd5e","advancementOrigin")??item.flags?.dnd5e?.advancementOrigin??"");
    const root=String(item.getFlag?.("dnd5e","advancementRoot")??"");
    return this.classFor(actor,actor.items.get?.(origin.split(".")[0]),seen)
      ?? this.classFor(actor,actor.items.get?.(root.split(".")[0]),seen);
  }

  static conflicts(actor, cls, spell) {
    // A feat, species or background brings its own copy, and the class may still learn the cantrip.
    if(!this.identifier(spell)||independentSource(spell,actor))return false;
    const sourceClass=this.classFor(actor,spell);
    // Separate class progressions are legitimate. Unknown origins default to
    // known rather than offering an accidental duplicate.
    return !sourceClass || sourceClass===cls?.system?.identifier;
  }

  static known(actor,cls,{exclude=()=>false}={}) {
    return new Set(actor.items.filter(item=>!exclude(item)&&this.conflicts(actor,cls,item)).map(item=>this.identifier(item)).filter(Boolean));
  }

  /** Only a simple, open, class-list cantrip acquisition with matching casting
   * ability/method may represent a scale entitlement. Distinct pools, uses,
   * replacement rules, schools and spell lists remain native and independent. */
  static matchesSimpleChoice(record,cls) {
    const config=record?.configuration??{}, rest=config.restriction??{}, spell=config.spell??{};
    const lists=Array.from(rest.list??[]), abilities=Array.from(spell.ability??[]);
    return record?.type==="ItemChoice"&&config.type==="spell"&&String(rest.level)==="0"
      &&config.allowDrops&&!(config.pool?.length)&&!Array.from(rest.school??[]).length&&!rest.subtype
      &&(!rest.type||rest.type==="spell")&&lists.length===1&&lists[0]===`class:${cls.system.identifier}`
      &&abilities.length===1&&abilities[0]===cls.system.spellcasting?.ability
      &&(!spell.method||spell.method==="spell"||spell.method===cls.system.spellcasting?.progression)
      &&!spell.uses?.max&&!spell.uses?.per&&!spell.uses?.requireSlot;
  }

  static receipts(actor,owner,record,{level=null,nativeOnly=false}={}) {
    const id=record._id??record.id;
    const found=[];
    for(const [key,rows] of Object.entries(record.value?.added??{})) {
      if(level!==null&&String(level)!==key)continue;
      for(const [itemId,uuid] of Object.entries(rows??{})){
        const item=actor.items.get?.(itemId);
        if(!this.identifier(item))continue;
        if(item.getFlag?.("dnd5e","advancementOrigin")!==`${owner.id}.${id}`)continue;
        if((item.getFlag?.("dnd5e","sourceId")??item._stats?.compendiumSource)!==uuid)continue;
        if(nativeOnly&&(item.getFlag?.(MODULE_ID,"classSpellAccess")||item.getFlag?.(MODULE_ID,"levelUpSpell")))continue;
        found.push(item);
      }
    }
    return found;
  }
  static featureItems(actor,cls,grant,{nativeOnly=false}={}) {
    const owner=actor.items.get?.(grant.featureItemId);
    if(!owner)return [];
    const rows=Object.values(readAdvancementRecords(owner)).filter(record=>this.matchesSimpleChoice(record,cls));
    // Only a unique choice with the same entitlement size is proof. Two
    // same-size choices might be distinct; do not assume they are redundant.
    const matching=rows.filter(record=>Object.values(record.configuration.choices??{})
      .filter(row=>!row.replacement).reduce((n,row)=>n+Number(row.count??0),0)===grant.count);
    if(matching.length>1 && matching.some(record=>this.receipts(actor,owner,record,{nativeOnly}).length))
      throw new Error(`${owner.name} has multiple equivalent-looking cantrip acquisitions. Review its source before selecting additional cantrips.`);
    if(matching.length!==1)return [];
    return this.receipts(actor,owner,matching[0],{nativeOnly});
  }
  /** Match a class ScaleValue with a simple ItemChoice on the class itself or
   * one directly granted feature at the same acquisition level. Additive
   * feature owners are excluded by caller; ambiguous matches remain native. */
  static baseCoverage(actor,cls,level,delta,additionalGrants=[]) {
    if(!delta)return 0;
    const exclude=new Set(additionalGrants.map(g=>g.featureItemId));
    const owners=[cls,...actor.items.filter(item=>{
      if(item.type!=="feat"||exclude.has(item.id))return false;
      const origin=String(item.getFlag?.("dnd5e","advancementOrigin")??"").split(".");
      if(origin[0]!==cls.id)return false;
      const grant=readAdvancementRecords(cls)[origin[1]];
      return grant?.type==="ItemGrant"&&Number(grant.level)===Number(level)
        &&(grant.configuration.items??[]).some(row=>row.uuid===item.getFlag?.("dnd5e","sourceId"));
    })];
    const matches=[];
    for(const owner of owners)for(const record of Object.values(readAdvancementRecords(owner))){
      if(!this.matchesSimpleChoice(record,cls))continue;
      const active=owner===cls?[String(level)]:["0",String(level)];
      for(const key of new Set(active)){
        const slot=record.configuration.choices?.[key];
        if(Number(slot?.count)===delta&&!slot?.replacement)matches.push({owner,record,key});
      }
    }
    if(matches.length>1&&matches.some(({owner,record,key})=>this.receipts(actor,owner,record,{level:key,nativeOnly:true}).length))
      throw new Error(`${cls.name} contains ambiguous native cantrip choices for its ScaleValue. Review the source rather than adding a duplicate choice.`);
    if(matches.length!==1)return 0;
    const {owner,record,key}=matches[0];
    const receipts=this.receipts(actor,owner,record,{level:key,nativeOnly:true});
    const covered=new Set(receipts.map(item=>this.identifier(item))).size;
    if(covered&&covered!==delta)throw advancementError(`${cls.name} has an incomplete native cantrip acquisition; reopen the Advancement rather than grant duplicate choices.`);
    return covered;
  }

  static isMandatoryGrant(actor,item) {
    const [ownerId,advId]=String(item.getFlag?.("dnd5e","advancementOrigin")??"").split(".");
    const owner=actor.items.get?.(ownerId);
    const record=owner&&readAdvancementRecords(owner)[advId];
    const uuid=item.getFlag?.("dnd5e","sourceId")??item._stats?.compendiumSource;
    return record?.type==="ItemGrant"&&(record.configuration?.items??[]).some(row=>!row.optional&&row.uuid===uuid);
  }

  static fixedConflicts(actor,cls) {
    const known=new Set(actor.items.filter(item=>!this.isMandatoryGrant(actor,item)&&this.classFor(actor,item)===cls.system?.identifier).map(item=>this.identifier(item)).filter(Boolean));
    return [...new Set(actor.items.filter(item=>this.isMandatoryGrant(actor,item)&&this.classFor(actor,item)===cls.system?.identifier&&known.has(this.identifier(item))).map(item=>item.name))];
  }

  /** Diagnostic only: duplicate semantic acquisitions within one proven class.
   * Independent class owners are intentionally not consolidated. */
  static duplicateIssues(actor) {
    const groups=new Map();
    for(const item of actor.items){
      const identifier=this.identifier(item), classIdentifier=this.classFor(actor,item);
      if(!identifier||!classIdentifier)continue;
      // Fixed ItemGrants can be unconditional. Do not make a historical legal
      // choice uncommittable when the source offers no replacement.
      if(this.isMandatoryGrant(actor,item))continue;
      const key=`${classIdentifier}:${identifier}:${item.system?.ability??""}:${item.system?.method??""}`;
      const group=groups.get(key)??[];
      group.push(item);groups.set(key,group);
    }
    return [...groups].filter(([,items])=>items.length>1).map(([key,items])=>({
      kind:"cantrip-duplicate",title:`${items[0].name} — Duplicate cantrip in the same class progression`,
      data:{token:key,expected:1,actual:0,duplicateCount:items.length-1,itemIds:items.map(item=>item.id)}
    }));
  }
}
