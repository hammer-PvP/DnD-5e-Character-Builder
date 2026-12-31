import { t } from "./i18n.mjs";
import { systemText } from "./system-text.mjs";

/** What the panel "This level" shows of the choices. It only reads the screen, and changes nothing. */

const text = node => node?.textContent.trim().replace(/\s+/g, " ") ?? "";
const chosen = select => select.value ? String(select.selectedOptions[0]?.dataset.name || select.selectedOptions[0]?.dataset.baseLabel || text(select.selectedOptions[0])).split(" — ")[0] : "";
const shown = node => !node.closest("[hidden]");

/** The names behind the saved answers of one question: items by their link, proficiencies and abilities by their key. */
export async function answerText(values) {
  const { abilities = {} } = CONFIG.DND5E;
  const names = [];
  for (const value of new Set(values)) {
    const count = values.filter(entry => entry === value).length;
    if (/^(Compendium|Item|Actor)\./.test(value)) names.push((await fromUuid(value))?.name);
    else if (abilities[value]) names.push(`${abilities[value].label}${count > 1 ? ` +${count}` : ""}`);
    else if (value.includes(":")) names.push(systemText(dnd5e.documents.Trait.keyLabel(value)));
  }
  return names.filter(Boolean).join(", ");
}

/** One block of Class Features or Spells. An optional one without an answer has no row. */
function sectionRow(section) {
  const label = text(section.querySelector("h3"));
  const names = [];
  let asks = Number(section.dataset.required ?? 0) > 0;
  for (const swap of section.querySelectorAll(".cb-replacement-row")) {
    const [before, after] = [...swap.querySelectorAll("select")].map(chosen);
    if (before && after) names.push(`${before} → ${after}`);
  }
  for (const input of section.querySelectorAll('input[type="checkbox"][name]:checked')) {
    names.push(text((input.closest("article") ?? input.closest("label"))?.querySelector("strong")));
  }
  for (const select of section.querySelectorAll('select[name^="levelUp."], select[name^="sourceFeat."]')) {
    // The cantrip of an Invocation is already named beside it.
    if (select.closest(".cb-replacement-row") || select.matches("[data-invocation-target-select], [data-invocation-retarget-select]") || !shown(select)) continue;
    asks ||= select.required;
    names.push(chosen(select));
  }
  const found = names.filter(Boolean);
  // Class Features and Spells are always both on the page: what the other one still asks waits for its turn.
  if (section.closest(".cb-off-screen")) asks = false;
  return label && (found.length || asks) ? { label, text: found.join(", ") } : null;
}

function fieldRow(field) {
  const names = [...field.querySelectorAll("select[data-choice-key]")].map(chosen);
  for (const input of field.querySelectorAll("input[data-choice-key]:checked")) names.push(text(input.closest("label")));
  return { label: text(field.querySelector(".cb-choice-label").firstChild), text: names.filter(Boolean).join(", ") };
}

/** The choices of the open screen as rows, followed by those of earlier screens. */
export function levelChoices(root, saved = []) {
  const open = new Set([...root.querySelectorAll("[data-choice-key], [data-level-browser], [data-ability]")]
    .map(node => node.dataset.choiceKey ?? node.dataset.levelBrowser ?? node.dataset.key));
  const earlier = saved.filter(row => row.text && !open.has(row.key)).map(row => row.text).join(", ");
  const rows = earlier ? [{ label: t("CB.LevelUp.ClassProgression"), text: earlier }] : [];
  for (const browser of root.querySelectorAll("[data-level-browser]")) {
    rows.push({ label: text(browser.querySelector("h3")), text: text(browser.querySelector(".cb-level-option.selected strong")) });
  }
  for (const block of root.querySelectorAll(".cb-level-abilities")) {
    rows.push({ label: text(block.querySelector("h4")), text: [...block.querySelectorAll("[data-chosen]")].map(row => row.dataset.chosen).filter(Boolean).join(", ") });
  }
  for (const set of root.querySelectorAll("fieldset.cb-identity-options")) {
    if (set.querySelector("input")) rows.push({ label: text(set.querySelector("legend")), text: text(set.querySelector("input:checked")?.closest("label").querySelector("strong")) });
  }
  for (const field of root.querySelectorAll(".cb-choice-field:has([data-choice-key])")) if (shown(field)) rows.push(fieldRow(field));
  for (const section of root.querySelectorAll("[data-spell-selection-root] .cb-choice-section")) if (shown(section)) rows.push(sectionRow(section));
  return rows.filter(row => row?.label);
}

/** Both copies of the panel: beside the choices, and below the steps when there is little room. */
export function drawChoices(root, rows) {
  const key = JSON.stringify(rows);
  for (const list of root.querySelectorAll("[data-level-choices]")) {
    if (list.dataset.drawn === key) continue;
    list.dataset.drawn = key;
    list.replaceChildren(...rows.map(row => {
      const line = document.createElement("p");
      line.append(Object.assign(document.createElement("strong"), { textContent: row.label }),
        Object.assign(document.createElement("span"), { textContent: row.text || "—" }));
      return line;
    }));
  }
}
