import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { ContentIdentityService } from "./content-identity-service.mjs";
import { ContentSourceService } from "./content-source-service.mjs";

/** Carry a private filter marker through native browser options. The fetch wrapper
 * removes it before D&D5e evaluates filters; unmarked browsers are untouched. */
export class NativeSourceSelectionService {
  static marker = "__characterBuilderPrioritizedSelection";
  static scopedOptions(options, renderOptions, manager) {
    if (!manager) return options;
    const managerWindow = (manager.parent??manager).window?.windowId;
    const browserWindow = renderOptions?.window?.windowId;
    if (managerWindow && managerWindow !== browserWindow) return options;
    const locked = options?.filters?.locked ?? {};
    const flow=manager.step?.flow, actor=manager.clone;
    const config=flow?.advancement?.configuration;
    const classId=actor&&CantripAcquisitionService.classFor(actor,flow?.advancement?.item);
    const cls=classId&&actor.items.find(item=>item.type==="class"&&item.system?.identifier===classId);
    const known=cls&&config?.type==="spell"&&String(config.restriction?.level)==="0"
      ? [...CantripAcquisitionService.known(actor,cls)] : [];

    return {...options,filters:{...options?.filters,locked:{...locked,
      arbitrary:[...(locked.arbitrary ?? []),{k:this.marker,o:"in",v:known}]}}};
  }
  static async fetch(wrapped, documentClass, options={}) {
    const filters = options.filters ?? [];
    if (!filters.some(row=>row.k===this.marker)) return wrapped(documentClass,options);
    const rows = await wrapped(documentClass,{...options,filters:filters.filter(row=>row.k!==this.marker),
      indexFields:new Set([...(options.indexFields??[]),"system.identifier","system.classIdentifier"])});
    const known=new Set(filters.find(row=>row.k===this.marker)?.v??[]);
    return this.prioritize(rows.filter(row=>!(Number(row.system?.level)===0&&row.type==="spell"&&known.has(row.system?.identifier))));
  }
  /** Native closed pools are source-authored records, so filter only rendered
   * unchecked choices. Never rewrite the configured pool or remove selections. */
  static visiblePoolChoices(candidates, known = new Set()) {
    const eligible=candidates.filter(({document,selected})=>{
      if(selected)return true;
      const pack=ContentSourceService.packCollection(document);
      if(pack&&!ContentSourceService.isPackEnabled(game.packs.get(pack)))return false;
      if(CantripAcquisitionService.identifier(document)&&known.has(document.system.identifier))return false;
      return true;
    });
    const selectedKeys=new Set(eligible.filter(row=>row.selected).map(row=>ContentIdentityService.key(row.document)).filter(Boolean));
    const selectedUuids=new Set(eligible.filter(row=>row.selected).map(row=>row.document.uuid));
    const remaining=eligible.filter(row=>!row.selected&&(!selectedKeys.has(ContentIdentityService.key(row.document))
      || selectedUuids.has(row.document.uuid)&&row.document.system?.prerequisites?.repeatable));
    const preferred=new Set(this.prioritize(remaining.map(row=>row.document)));
    return new Set(eligible.filter(row=>row.selected||preferred.has(row.document)).map(row=>row.uuid));
  }

  static filterPool(app,manager) {
    if(!manager||app?.advancement?.actor!==manager.clone||!app.element?.querySelectorAll||!Array.isArray(app.pool))return;
    const actor=manager.clone;
    const classId=CantripAcquisitionService.classFor(actor,app.advancement.item);
    const cls=classId&&actor.items.find(item=>item.type==="class"&&item.system?.identifier===classId);
    const known=cls?CantripAcquisitionService.known(actor,cls):new Set();
    const candidates=[];
    for(const row of app.element.querySelectorAll(".item-list.current-level li[data-uuid]")){
      const document=app.pool.find(item=>item.uuid===row.dataset.uuid||item.flags?.dnd5e?.sourceId===row.dataset.uuid);
      if(!document)continue; // dropped/selected items must remain removable
      candidates.push({row,document,uuid:row.dataset.uuid,selected:Boolean(app.selected?.has(row.dataset.uuid))});
    }
    const visible=this.visiblePoolChoices(candidates,known);
    for(const candidate of candidates){
      if(candidate.selected||visible.has(candidate.uuid))continue;
      candidate.row.hidden=true;
      candidate.row.style.display="none";
      const input=candidate.row.querySelector("dnd5e-checkbox");
      if(input)input.disabled=true;
    }
  }

  static prioritize(rows) {
    const ranks = ContentSourceService.rankMap();
    return ContentIdentityService.prefer(rows, {
      rank: row => ranks.get(ContentSourceService.packCollection(row)) ?? Infinity
    });
  }
}
