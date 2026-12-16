import { CharacterDataNormalizerService } from "../services/character-data-normalizer-service.mjs";
const { ApplicationV2, DialogV2 } = foundry.applications.api;

/** Game Settings target; the report is read-only until explicit selection and confirmation. */
export class CharacterDataNormalizerApp extends ApplicationV2 {
  render(_options = {}) {
    this.#open().catch(error => ui.notifications.error(error.message));
    return this;
  }

  async #open() {
    const report = CharacterDataNormalizerService.inspect();
    if (!report.length) { ui.notifications.info("Character Data Normalizer: no known residual metadata found."); return; }
    const esc = foundry.utils.escapeHTML;
    const content = `<p>Review Character Builder metadata. No character, Item, source document or active transaction will be deleted. Only checked, revalidated flags can be cleared.</p><div style="max-height:420px;overflow:auto">${report.map((row, index) => `<p><label><input type="checkbox" name="repair" value="${index}" ${row.repairable ? "" : "disabled"}> <strong>${esc(row.name)}</strong> — ${esc(row.flag)}<br>${esc(row.reason)}${row.repairable ? "" : " (Review only)"}</label></p>`).join("")}</div>`;
    const selection = await DialogV2.wait({ window: { title: "Character Data Normalizer", modal: true }, position: { width: 700 }, content,
      buttons: [{ action: "repair", label: "Review Selected Repairs", callback: (_event, button) => Array.from(button.form?.querySelectorAll('input[name="repair"]:checked') ?? []).map(input => report[Number(input.value)]).filter(Boolean) }, { action: "cancel", label: "Close", callback: () => null }], close: () => null });
    if (!selection?.length) return;
    const approved = await DialogV2.confirm({ window: { title: "Confirm Metadata Repair" }, content: `<p>Clear ${selection.length} selected Character Builder metadata flag(s)? Back up your world before proceeding. Protected or changed records will be skipped.</p>`, modal: true, rejectClose: false });
    if (!approved) return;
    const results = await CharacterDataNormalizerService.repair(selection);
    const count = results.filter(row => row.ok).length;
    console.info("dnd5e-character-builder | Character Data Normalizer results", results);
    ui.notifications.info(`Character Data Normalizer: ${count} corrected; ${results.length - count} skipped or failed. See the console for details.`);
  }
}
