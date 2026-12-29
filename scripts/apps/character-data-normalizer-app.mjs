import { CharacterDataNormalizerService } from "../services/character-data-normalizer-service.mjs";
import { t } from "../utils/i18n.mjs";
const { ApplicationV2, DialogV2 } = foundry.applications.api;

/** Game Settings target; the report is read-only until explicit selection and confirmation. */
export class CharacterDataNormalizerApp extends ApplicationV2 {
  render(_options = {}) {
    this.#open().catch(error => ui.notifications.error(error.message));
    return this;
  }

  async #open() {
    const report = CharacterDataNormalizerService.inspect();
    if (!report.length) { ui.notifications.info(t("CB.CharacterDataNormalizer.CharacterDataNormalizerNoKnownResidual")); return; }
    const esc = foundry.utils.escapeHTML;
    const content = `<p>${t("CB.CharacterDataNormalizer.ReviewCharacterBuilderMetadataNoCharacter")}</p><div style="max-height:420px;overflow:auto">${report.map((row, index) => `<p><label><input type="checkbox" name="repair" value="${index}" ${row.repairable ? "" : "disabled"}> <strong>${esc(row.name)}</strong> — ${esc(row.flag)}<br>${esc(row.reason)}${row.repairable ? "" : ` ${t("CB.CharacterDataNormalizer.ReviewOnly")}`}</label></p>`).join("")}</div>`;
    const selection = await DialogV2.wait({ window: { title: t("CB.Common.CharacterDataNormalizer"), modal: true }, position: { width: 700 }, content,
      buttons: [{ action: "repair", label: t("CB.CharacterDataNormalizer.ReviewSelectedRepairs"), callback: (_event, button) => Array.from(button.form?.querySelectorAll('input[name="repair"]:checked') ?? []).map(input => report[Number(input.value)]).filter(Boolean) }, { action: "cancel", label: t("CB.Common.Close"), callback: () => null }], close: () => null });
    if (!selection?.length) return;
    const approved = await DialogV2.confirm({ window: { title: t("CB.CharacterDataNormalizer.ConfirmMetadataRepair") }, content: `<p>${t("CB.CharacterDataNormalizer.ClearSelectedCharacterBuilderMetadataFlag", { selectionCount: selection.length })}</p>`, modal: true, rejectClose: false });
    if (!approved) return;
    const results = await CharacterDataNormalizerService.repair(selection);
    const count = results.filter(row => row.ok).length;
    console.info("dnd5e-character-builder | Character Data Normalizer results", results);
    ui.notifications.info(t("CB.CharacterDataNormalizer.CharacterDataNormalizerCorrectedSkippedOr", { count, resultsCount: results.length - count }));
  }
}
