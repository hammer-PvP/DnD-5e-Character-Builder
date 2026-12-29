import { MODULE_ID } from "../constants.mjs";
import { RestSuppliesService } from "../services/rest-supplies-service.mjs";
import { SurvivalManagementService } from "../services/survival-management-service.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { t } from "../utils/i18n.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

export class RestSuppliesExplorerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={classes:["dnd5e-character-builder","character-builder","cb-supplies-explorer","standard-form"],tag:"div",position:{width:720,height:620},window:{title:"CB.RestSuppliesExplorer.FoodDrinksExplorer",resizable:true}};
  static PARTS={main:{template:`modules/${MODULE_ID}/templates/rest-supplies-explorer.hbs`}};
  constructor(actor,session,resolve){super();this.actor=actor;this.session=session;this.ids=[...(session.supplySelection?.ids??[])];this.resolve=resolve;this.result=null;this.filter="all";this.search="";}
  get id(){return `cb-supplies-explorer-${this.actor.id}`;}
  static async select(parent,actor,session){
    return ModalStackService.runDetachedSelection(()=>new Promise((resolve,reject)=>{
      const app=new this(actor,session,resolve);
      Promise.resolve(app.render({force:true})).catch(reject);
    }),{ownerApp:parent,label:t("CB.RestSuppliesExplorer.FoodDrinksExplorer"),match:app=>app instanceof this});
  }
  async _prepareContext(){return {rows:RestSuppliesService.inventory(this.actor,{supplySelection:{ids:this.ids}}),separate:RestSuppliesService.separate()};}
  _onRender(){
    const root=this.element;
    root.querySelector('[data-search]')?.addEventListener("input",e=>{this.search=e.target.value;this.refresh();});
    root.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener("click",()=>{this.filter=b.dataset.filter;this.refresh();}));
    root.querySelectorAll('[data-step]').forEach(button=>button.addEventListener("click",()=>{
      const input=button.closest('[data-supply-row]').querySelector('[data-quantity]');
      if(input.disabled)return;
      input.value=Math.max(0,Math.min(Number(input.max),Number(input.value)+Number(button.dataset.step)));
      input.dispatchEvent(new Event("change"));
    }));
    root.querySelectorAll('[data-quantity]').forEach(input=>input.addEventListener("change",()=>{
      const id=input.dataset.quantity;
      const row=RestSuppliesService.inventory(this.actor,{supplySelection:{ids:this.ids}}).find(r=>r.id===id);
      const count=row?.selectable?Math.max(0,Math.min(row.capacity,Math.floor(Number(input.value)||0))):0;
      const old=this.ids.filter(x=>x===id).length;
      if(count>old)this.ids.push(...Array.from({length:count-old},()=>id));
      else if(count<old){let remove=old-count;for(let i=this.ids.length-1;i>=0&&remove;i--)if(this.ids[i]===id){this.ids.splice(i,1);remove--;}}
      this.refresh();
    }));
    root.querySelector('[data-clear]')?.addEventListener("click",()=>{this.ids=[];this.refresh();});
    root.querySelector('[data-cancel]')?.addEventListener("click",()=>this.close());
    root.querySelector('[data-confirm]')?.addEventListener("click",async()=>{
      try{RestSuppliesService.validate(this.actor,{...this.session,supplySelection:{ids:this.ids}});this.result=[...this.ids];await this.close();}
      catch(error){ui.notifications.warn(error.message);}
    });
    this.refresh();
  }
  refresh(){
    const root=this.element;if(!root)return;
    const counts=RestSuppliesService.counts(this.ids),rows=RestSuppliesService.inventory(this.actor,{supplySelection:{ids:this.ids}});
    const map=new Map(rows.map(r=>[r.id,r]));
    for(const node of root.querySelectorAll('[data-supply-row]')){
      const r=map.get(node.dataset.supplyRow),count=counts.get(node.dataset.supplyRow)??0;
      node.hidden=!r||!r.name.toLowerCase().includes(this.search.toLowerCase())||!(this.filter==="all"||(this.filter==="food"&&r.nutrition)||(this.filter==="drinks"&&r.hydration)||(this.filter==="selected"&&count>0));
      node.classList.toggle("selected",count>0);
      const input=node.querySelector('[data-quantity]');input.value=count;input.disabled=!r?.selectable;input.max=r?.capacity??0;
      node.querySelectorAll("[data-step]").forEach(b=>b.disabled=!r?.selectable||(Number(b.dataset.step)<0?count<=0:count>=r.capacity));
    }
    for(const b of root.querySelectorAll('[data-filter]'))b.classList.toggle("active",b.dataset.filter===this.filter);
    const supplied=RestSuppliesService.preview(this.actor,this.session,this.ids),settings=SurvivalManagementService.settings();
    for(const key of ["nutrition","hydration"]){const el=root.querySelector(`[data-status="${key}"]`);if(el){el.textContent=!settings[key].enabled?t("CB.RestSuppliesExplorer.Disabled"):supplied[key]?t("CB.RestSuppliesExplorer.Satisfied"):t("CB.RestSuppliesExplorer.NotSatisfied");el.classList.toggle("satisfied",supplied[key]);}}
    root.querySelector('[data-selection-count]').textContent=t("CB.RestSuppliesExplorer.ServingsSelected", { count: this.ids.length });
    const status=root.querySelector('[data-selection-status]');const ok=Object.keys(settings).every(k=>!settings[k].enabled||supplied[k]);status.textContent=ok?t("CB.RestSuppliesExplorer.AllEnabledNeedsSatisfiedYouMay"):t("CB.RestSuppliesExplorer.YouMayConfirmAPartialOr");
    const missing=this.ids.some(id=>!map.get(id)?.selectable||(counts.get(id)??0)>map.get(id).capacity);
    root.querySelector('[data-confirm]').disabled=missing;
  }
  async _onClose(options){super._onClose(options);this.resolve?.(this.result);this.resolve=null;}
}
