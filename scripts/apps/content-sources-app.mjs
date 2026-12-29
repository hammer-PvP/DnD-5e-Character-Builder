import { MODULE_ID } from "../constants.mjs";
import { ContentSourceService } from "../services/content-source-service.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { t } from "../utils/i18n.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
export class ContentSourcesApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(parentApp=null,options={}) { super(options); this.parentApp=parentApp; this.dragged=null; this.busy=false; }
  static DEFAULT_OPTIONS = {
    id:"character-builder-content-sources", classes:["dnd5e-character-builder","character-builder","content-sources-app"],
    tag:"form", position:{width:780,height:700}, window:{title:"CB.ContentSources.CharacterBuilderSourcePriority",resizable:true,modal:true}
  };
  static PARTS={main:{template:`modules/${MODULE_ID}/templates/content-sources.hbs`}};
  async _prepareContext() {
    if (!game.user.isGM) throw new Error(t("CB.ContentSources.OnlyTheGMCanConfigureSource"));
    return {sources:ContentSourceService.orderedSources().map((row,index)=>({...row,position:index+1}))};
  }
  _onRender() {
    this.modalStackToken ??= ModalStackService.beginRoot(this,{ownerApp:this.parentApp,ownerElement:this.parentApp?.element,label:t("CB.Common.SourcePriority")});
    const root=this.element, list=root.querySelector(".cb-content-source-list");
    const renumber=()=>[...list.querySelectorAll("[data-source-id]")].forEach((r,i)=>r.querySelector("[data-rank]").textContent=i+1);
    root.querySelector('[data-action="cancel"]')?.addEventListener("click",()=>this.close());
    root.querySelector('[data-action="save"]')?.addEventListener("click",async event=>{
      event.preventDefault(); if(this.busy)return; this.busy=true;
      try {
        await ContentSourceService.savePriority([...list.querySelectorAll("[data-source-id]")].map(r=>r.dataset.sourceId));
        const rows=ContentSourceService.orderedSources();
        const labels=this.parentApp?.element?.querySelector("[data-source-priority-labels]");
        if(labels) labels.textContent=rows.length?t("CB.ContentSources.Priority", { rows: rows.slice(0,4).map(row=>row.label).join(" → ") }):t("CB.Common.NoInstalledSourceIsCurrentlyEnabled");
        await this.close();
      } catch(error) {ui.notifications.error(error.message);this.busy=false;}
    });
    list?.querySelectorAll("[data-source-id]").forEach(row=>{
      row.addEventListener("dragstart",event=>{this.dragged=row;event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",row.dataset.sourceId);row.classList.add("cb-source-dragging");});
      row.addEventListener("dragend",()=>{row.classList.remove("cb-source-dragging");this.dragged=null;renumber();});
      row.addEventListener("dragover",event=>{if(!this.dragged||this.dragged===row)return;event.preventDefault();event.dataTransfer.dropEffect="move";});
      row.addEventListener("drop",event=>{if(!this.dragged||this.dragged===row)return;event.preventDefault();const rect=row.getBoundingClientRect();list.insertBefore(this.dragged,event.clientY<rect.top+rect.height/2?row:row.nextElementSibling);renumber();});
      row.addEventListener("keydown",event=>{if(!["ArrowUp","ArrowDown"].includes(event.key)||!(event.altKey||event.shiftKey))return;event.preventDefault();const other=event.key==="ArrowUp"?row.previousElementSibling:row.nextElementSibling;if(!other?.matches("[data-source-id]"))return;list.insertBefore(row,event.key==="ArrowUp"?other:other.nextElementSibling);renumber();row.focus();});
    });
  }
  async _onClose(options={}) {
    if(this.modalStackToken){ModalStackService.end(this.modalStackToken,{closeDescendants:true});this.modalStackToken=null;}
    return super._onClose(options);
  }
}
