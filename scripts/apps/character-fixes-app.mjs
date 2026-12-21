import { CharacterFixesService as Fixes } from "../services/character-fixes-service.mjs";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const close = {action:"close",label:"Close"};

export class CharacterFixesApp extends ApplicationV2 {
  render() {
    this.open().catch(e=>ui.notifications.error(e.message));
    return this;
  }

  async open() {
    if (!game.user.isGM || (game.users.activeGM && game.users.activeGM.id !== game.user.id))
      throw new Error("Only the active GM can run character fixes.");
    let report = null;
    while (true) {
      const backups = Fixes.backups();
      const intro = "<p>Scan character sheets for incorrect effect origins, invocation levels, missing cantrip enchantments and Warcraft summons. Missing invocation records require manual review. Scanning is read-only. Drafts, backups and active transactions are excluded.</p>";
      const findings = report === null ? "" : report.length ?
        '<div class="cb-fix-rows">'+report.map((row,i)=>
          '<label><input type="checkbox" name="fix" value="'+i+'" '+(row.review?"disabled":"")+'><span><strong>'+esc(row.name)+'</strong><br>'+esc(row.label)+'</span></label>'
        ).join("")+"</div>" : "<p>No known issues found on eligible characters.</p>";
      const tools = report?.some(r=>!r.review) ?
        '<div class="flexrow"><button type="button" data-select-fixes="yes">Select All</button><button type="button" data-select-fixes="no">Clear Selection</button></div>':"";
      const recover = backups.length ? '<fieldset><legend>Last fix per character</legend><select name="backup">'+
        backups.map((b,i)=>'<option value="'+i+'" '+(b.safe?"":"disabled")+'>'+esc(b.name)+" · "+esc(new Date(b.when).toLocaleString())+
          (b.safe?"":" · Changed since repair")+'</option>').join("")+'</select></fieldset>':"";
      const choice = await DialogV2.wait({
        window:{title:"Character Builder · Fixes & Migrations"},position:{width:750},modal:true,rejectClose:false,
        content:'<section class="cb-fix-panel">'+intro+tools+findings+recover+'</section>',
        render:(_event,dialog)=> {
          const root = dialog?.element ?? _event?.target?.element;
          for (const btn of root?.querySelectorAll("[data-select-fixes]") ?? []) btn.onclick=event=>{
            event.preventDefault();
            for (const box of root.querySelectorAll('input[name="fix"]:not(:disabled)')) box.checked=btn.dataset.selectFixes==="yes";
          };
        },
        buttons:[
          {action:"scan",label:"Scan Characters",callback:()=>"scan"},
          ...(tools?[{action:"run",label:"Run Selected Fixes",callback:(_event,btn)=>
            Array.from(btn.form.querySelectorAll('input[name="fix"]:checked:not(:disabled)'),b=>report[Number(b.value)])}]:[]),
          ...(backups.some(b=>b.safe)?[{action:"undo",label:"Undo Last Fix",callback:(_event,btn)=>backups[Number(btn.form.elements.backup.value)]}]:[]),
          close]
      });
      if (!choice || choice==="close") return;
      if (choice==="scan") { report=Fixes.inspect(); continue; }
      if (Array.isArray(choice)) {
        if (!choice.length) {ui.notifications.warn("Select at least one repair."); continue;}
        const ok=await DialogV2.confirm({window:{title:"Confirm character fixes"},modal:true,rejectClose:false,
          content:"<p>Apply "+choice.length+" selected fixes? This saves one recovery point per affected character, replacing its previous point. Changed or protected records will be skipped.</p>"});
        if (!ok) continue;
        const results=await Fixes.run(choice);
        await DialogV2.wait({window:{title:"Character fix results"},modal:true,rejectClose:false,buttons:[close],
          content:results.map(r=>"<p><strong>"+esc(r.name)+"</strong> · "+(r.ok?r.count+" fixed and verified":"Skipped or failed · "+esc(r.error))+"</p>").join("")});
      } else if (choice.safe && await DialogV2.confirm({window:{title:"Undo last fix"},modal:true,rejectClose:false,
        content:"<p>Restore only the items affected by the last fix on "+esc(choice.name)+"?</p>"})) {
        await Fixes.undo(choice);
        ui.notifications.info("Restored the affected items.");
      }
      report=Fixes.inspect();
    }
  }
}
