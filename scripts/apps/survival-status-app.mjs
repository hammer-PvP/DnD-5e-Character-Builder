import { MODULE_ID } from "../constants.mjs";
import { SurvivalManagementService } from "../services/survival-management-service.mjs";
import { RestAccessService } from "../services/rest-access-service.mjs";
import { t } from "../utils/i18n.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
export class SurvivalStatusApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static instances = new Map();
  static DEFAULT_OPTIONS = { classes:["dnd5e-character-builder","character-builder","cb-survival-status-app","standard-form"], tag:"form", position:{width:450,height:"auto"}, window:{title:"CB.SurvivalStatus.SurvivalStatus",resizable:true} };
  static PARTS = { main:{template:`modules/${MODULE_ID}/templates/survival-status.hbs`} };
  constructor(actor, options={}) { super(options); this.actor=actor; this.editing=false; this.busy=false; }
  static async open(actor) {
    if (!RestAccessService.eligibleActor(actor) || !actor.isOwner) throw new Error(t("CB.SurvivalStatus.SurvivalStatusIsAvailableOnlyTo"));
    if (!Object.values(SurvivalManagementService.settings()).some(rule=>rule.enabled)) return;
    const id=actor.id;
    let app=this.instances.get(id);
    if (!app?.rendered) { app=new this(actor,{id:`cb-survival-status-${id}`}); this.instances.set(id,app); }
    await app.render({force:true});
  }
  static refresh(actor) { const app=this.instances.get(actor.id); if(app?.rendered && !app.editing && !app.busy) void app.render({force:true}); }
  async _prepareContext() {
    if (!this.actor.isOwner || !RestAccessService.eligibleActor(this.actor)) throw new Error(t("CB.SurvivalStatus.SurvivalStatusIsUnavailable"));
    const status=SurvivalManagementService.status(this.actor);
    return {...status, name:this.actor.name, canEdit:game.user.isGM, editing:this.editing, busy:this.busy};
  }
  _onRender() {
    const root=this.element;
    root.querySelector('[data-action="close"]')?.addEventListener("click",()=>{if(!this.busy)this.close();});
    root.querySelector('[data-action="edit"]')?.addEventListener("click",()=>{if(game.user.isGM){this.editing=true;this.render({force:true});}});
    root.querySelector('[data-action="cancel-edit"]')?.addEventListener("click",()=>{this.editing=false;this.render({force:true});});
    if (this.editing && game.user.isGM) {
      const fields = [...root.querySelectorAll('input[name$=".days"], input[name$=".levels"]')];
      const preview = () => {
        const current = SurvivalManagementService.status(this.actor);
        const valid = fields.every(f=>f.value.trim()!=="" && f.checkValidity() && Number.isSafeInteger(Number(f.value)));
        const total = current.other + fields.filter(f=>f.name.endsWith(".levels")).reduce((n,f)=>n+Number(f.value),0);
        const warning = root.querySelector("[data-survival-preview-warning]");
        root.querySelector("[data-survival-preview]").textContent = valid ? `${total}/6` : t("CB.SurvivalStatus.InvalidValues");
        warning.textContent = !valid || total>6 ? t("CB.SurvivalStatus.EnterValidWholeNumbersTotalExhaustion") : total===6 ? t("CB.SurvivalStatus.WarningExhaustionLevel6ResultsIn") : "";
        warning.hidden = !warning.textContent;
        root.querySelector('[data-action="save"]').disabled = this.busy || !valid || total>6;
      };
      fields.forEach(f=>f.addEventListener("input",preview));
      for (const action of ["reset-deprivation","reset-survival"]) root.querySelector(`[data-action="${action}"]`)?.addEventListener("click",()=>{
        if(this.busy) return;
        for(const f of fields) if(action==="reset-survival" || f.name.endsWith(".days")) f.value="0";
        preview();
      });
      preview();
    }
    root.querySelector('[data-action="save"]')?.addEventListener("click",async()=>{
      if(this.busy || !game.user.isGM || root.querySelector('[data-action="save"]')?.disabled) return;
      this.busy=true;
      const save=root.querySelector('[data-action="save"]'); save.disabled=true;
      try {
        const state=SurvivalManagementService.state(this.actor);
        const data=Object.fromEntries(["nutrition","hydration"].map(k=>[k,{days:Number(root.querySelector(`[name="${k}.days"]`)?.value ?? state[k].days),levels:Number(root.querySelector(`[name="${k}.levels"]`)?.value ?? state[k].levels)}]));
        await SurvivalManagementService.correct(this.actor,data); this.editing=false;
        ui.notifications.info(t("CB.SurvivalStatus.SurvivalStatusUpdated"));
      } catch(error) {ui.notifications.error(error.message);}
      finally {this.busy=false;if(!this.editing) await this.render({force:true});else save.disabled=false;}
    });
  }
}
