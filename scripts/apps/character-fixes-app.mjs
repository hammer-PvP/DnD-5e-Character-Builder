import { CharacterFixesService as Fixes } from "../services/character-fixes-service.mjs";
import { t } from "../utils/i18n.mjs";
import { bindIconPickers } from "../utils/icon-picker.mjs";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const close = {action:"close",get label() { return t("CB.Common.Close"); }};

export class CharacterFixesApp extends ApplicationV2 {
  render() {
    this.open().catch(e=>ui.notifications.error(e.message));
    return this;
  }

  async open() {
    if (!game.user.isGM || (game.users.activeGM && game.users.activeGM.id !== game.user.id))
      throw new Error(t("CB.CharacterFixes.OnlyTheActiveGMCanRun"));
    let report = null;
    while (true) {
      const backups = Fixes.backups();
      const intro = `<p>${t("CB.CharacterFixes.ScanCharacterSheetsForIncorrectEffect")}</p>`;
      const findings = report === null ? "" : report.length ?
        '<div class="cb-fix-rows">'+report.map((row,i)=>
          `<label><input type="checkbox" name="fix" value="${i}" ${row.review?"disabled":""}`+'><span><strong>'+esc(row.name)+'</strong><br>'+esc(row.label)+'</span></label>'
        ).join("")+"</div>" : `<p>${t("CB.CharacterFixes.NoKnownIssuesFoundOnEligible")}</p>`;
      const tools = report?.some(r=>!r.review) ?
        `<div class="flexrow"><button type="button" data-select-fixes="yes">${t("CB.Common.SelectAll")}</button><button type="button" data-select-fixes="no">${t("CB.Common.ClearSelection")}</button></div>`:"";
      const recover = backups.length ? `<fieldset><legend>${t("CB.CharacterFixes.LastFixPerCharacter")}</legend><select name="backup" data-icon="fa-user">${backups.map((b,i)=>`<option value="${i}" ${b.safe?"":"disabled"}>`+esc(b.name)+" · "+esc(new Date(b.when).toLocaleString())+
          (b.safe?"":` ${t("CB.CharacterFixes.ChangedSinceRepair")}`)+'</option>').join("")}</select></fieldset>`:"";
      const choice = await DialogV2.wait({
        window:{title:t("CB.CharacterFixes.CharacterBuilderFixesMigrations")},position:{width:750},modal:true,rejectClose:false,
        content:'<section class="cb-fix-panel">'+intro+tools+findings+recover+'</section>',
        render:(_event,dialog)=> {
          const root = dialog?.element ?? _event?.target?.element;
          if (root) bindIconPickers(root);
          for (const btn of root?.querySelectorAll("[data-select-fixes]") ?? []) btn.onclick=event=>{
            event.preventDefault();
            for (const box of root.querySelectorAll('input[name="fix"]:not(:disabled)')) box.checked=btn.dataset.selectFixes==="yes";
          };
        },
        buttons:[
          {action:"scan",label:t("CB.CharacterFixes.ScanCharacters"),callback:()=>"scan"},
          ...(tools?[{action:"run",label:t("CB.CharacterFixes.RunSelectedFixes"),callback:(_event,btn)=>
            Array.from(btn.form.querySelectorAll('input[name="fix"]:checked:not(:disabled)'),b=>report[Number(b.value)])}]:[]),
          ...(backups.some(b=>b.safe)?[{action:"undo",label:t("CB.CharacterFixes.UndoLastFix"),callback:(_event,btn)=>backups[Number(btn.form.elements.backup.value)]}]:[]),
          close]
      });
      if (!choice || choice==="close") return;
      if (choice==="scan") { report=Fixes.inspect(); continue; }
      if (Array.isArray(choice)) {
        if (!choice.length) {ui.notifications.warn(t("CB.CharacterFixes.SelectAtLeastOneRepair")); continue;}
        const ok=await DialogV2.confirm({window:{title:t("CB.CharacterFixes.ConfirmCharacterFixes")},modal:true,rejectClose:false,
          content:`<p>${t("CB.CharacterFixes.ApplySelectedFixesThisSavesOne", { choiceCount: choice.length })}</p>`});
        if (!ok) continue;
        const results=await Fixes.run(choice);
        await DialogV2.wait({window:{title:t("CB.CharacterFixes.CharacterFixResults")},modal:true,rejectClose:false,buttons:[close],
          content:results.map(r=>"<p><strong>"+esc(r.name)+"</strong> · "+(r.ok?t("CB.CharacterFixes.FixedAndVerified", { count: r.count }):t("CB.CharacterFixes.SkippedOrFailed", { error: esc(r.error) }))+"</p>").join("")});
      } else if (choice.safe && await DialogV2.confirm({window:{title:t("CB.CharacterFixes.UndoLastFix2")},modal:true,rejectClose:false,
        content:`<p>${t("CB.CharacterFixes.RestoreOnlyTheItemsAffectedBy", { choiceName: esc(choice.name) })}</p>`})) {
        await Fixes.undo(choice);
        ui.notifications.info(t("CB.CharacterFixes.RestoredTheAffectedItems"));
      }
      report=Fixes.inspect();
    }
  }
}
