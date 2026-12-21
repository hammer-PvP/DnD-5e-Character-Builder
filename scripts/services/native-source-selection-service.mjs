import { classSpellChoice, unavailableWarcraftSpells, missingFeatLevel } from "./warcraft-content-compatibility.mjs";
import { mountFeatFilters } from "./native-feat-filters.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { ContentIdentityService } from "./content-identity-service.mjs";
import { ContentSourceService } from "./content-source-service.mjs";

/** Carry a private filter marker through native browser options. The fetch wrapper
 * removes it before D&D5e evaluates filters; unmarked browsers are untouched. */
export class NativeSourceSelectionService {
  static marker = "__characterBuilderPrioritizedSelection";
  static #intents = new WeakMap();
  static #open = new WeakSet();
  static #styled = new WeakSet();

  // Only scope select()/selectOne() opened by a native Browse action inside
  // this manager. Merely having a CB draft open in the same window is not enough.
  static beginBrowse(manager) {
    const flow = manager.step?.flow;
    if (!flow?.advancement) return;
    const intent = { flow };
    this.#intents.set(manager, intent);
    setTimeout(() => {
      if (this.#intents.get(manager) === intent) this.#intents.delete(manager);
    }, 0);
  }

  static consumeBrowse(manager) {
    const intent = this.#intents.get(manager);
    if (!intent || intent.flow !== manager.step?.flow) return null;
    this.#intents.delete(manager);
    return manager;
  }

  static isBrowsing(manager) {
    return this.#open.has(manager);
  }

  static async select(wrapped, options, renderOptions, manager) {
    const owner = this.consumeBrowse(manager);
    const scoped = this.scopedOptions(options, renderOptions, owner);
    if (scoped === options) return wrapped(options, renderOptions);
    const flow = owner.step.flow;
    this.#open.add(owner);
    try {
      const result = await wrapped(scoped, renderOptions);
      // A picker can outlive a closed manager. Never give its result to a stale draft.
      return owner.element?.isConnected && owner.step?.flow === flow ? result : null;
    } finally {
      this.#open.delete(owner);
    }
  }

  static styleBrowser(app) {
    const marker = app?.options?.filters?.locked?.arbitrary;
    if (!Array.isArray(marker) || !marker.some(entry => entry?.k === this.marker)) return;
    const root = app?.element;
    if (!root?.classList?.contains("compendium-browser") || this.#styled.has(root)) return;
    this.#styled.add(root);
    root.classList.add("cb-native-choice-browser");
    root.addEventListener("click", event => {
      const area = event.target.closest?.(".browser-results .item-row .item-controls");
      if (!area || event.target.closest("dnd5e-checkbox, input, button, label, a")) return;
      const picker = area.querySelector('dnd5e-checkbox[name="selected"]');
      if (picker && !picker.disabled && !picker.hasAttribute("disabled")) picker.click();
    });
  }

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

    if (actor && classSpellChoice(config)) known.push(...unavailableWarcraftSpells(actor));
    return {...options,filters:{...options?.filters,locked:{...locked,
      arbitrary:[...(locked.arbitrary ?? []),{k:this.marker,o:"in",v:known}]}}};
  }
  static async fetch(wrapped, documentClass, options={}) {
    const filters = options.filters ?? [];
    if (!filters.some(row=>row.k===this.marker)) return wrapped(documentClass,options);
    const rows = await wrapped(documentClass,{...options,filters:filters.filter(row=>row.k!==this.marker),
      indexFields:new Set([...(options.indexFields??[]),"system.identifier","system.classIdentifier"])});
    const known=new Set(filters.find(row=>row.k===this.marker)?.v??[]);
    const cap = filters.find(r=>r.k === "system.prerequisites.level" && r.o === "lte")?.v;
    return this.prioritize(rows.filter(row=>{
      if (row.type === "spell") return !known.has(row.uuid)
        && !(Number(row.system?.level) === 0 && known.has(row.system?.identifier));
      if (row.type === "feat" && cap != null && Number(cap) < 4 && missingFeatLevel(row)) return false;
      return true;
    }));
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
    const config = app.advancement.configuration;
    if (!config.allowDrops && config.type === "feat" && candidates.length
      && candidates.every(c => c.document.system?.type?.value === "feat")) {
      const anchor = candidates[0].row.closest(".items-section");
      const available = candidates.filter(({document}) => {
        const pack = ContentSourceService.packCollection(document);
        return !pack || ContentSourceService.isPackEnabled(game.packs.get(pack));
      });
      if (anchor) {
        anchor.parentElement?.querySelector(":scope > .cb-feat-filters")?.remove();
        for (const {row} of candidates) row.classList.remove("cb-native-mirror");
        const update = () => {
          const included = candidates.filter(c => c.selected || filters.accepts(c.document));
          const visible = this.visiblePoolChoices(included,known);
          for (const c of candidates) {
            c.row.classList.toggle("cb-native-mirror", !c.selected && !visible.has(c.uuid));
          }
        };
        const filters = mountFeatFilters(app,anchor,available.map(c => c.document),update);
        update();
        return;
      }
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
