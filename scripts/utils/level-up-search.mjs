import { t } from "./i18n.mjs";
const normalize = text => String(text ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function setSpellLevelCollapsed(group, collapsed) {
  group.classList.toggle("collapsed", collapsed);
  const button = group.querySelector('[data-action="toggle-spell-level"]');
  button?.setAttribute("aria-expanded", String(!collapsed));
  const icon = button?.querySelector("[data-collapse-icon]");
  icon?.classList.toggle("fa-chevron-down", collapsed);
  icon?.classList.toggle("fa-chevron-up", !collapsed);
}

const levelLabel = level => Number(level) ? t("CB.Common.Level", { level }) : t("CB.Common.Cantrips");
const schoolLabel = school => globalThis.CONFIG?.DND5E?.spellSchools?.[school]?.label ?? school;

/** One filter, with only the values that the list has. A list with a single value needs none. */
function fillFilter(select, cards, value, label, picture = null) {
  const found = [...new Set(cards.map(value).filter(entry => entry !== undefined && entry !== ""))];
  if (!select || found.length < 2) return;
  for (const [entry, text] of found.map(entry => [entry, label(entry)]).sort(([left, a], [right, b]) => Number(left) - Number(right) || a.localeCompare(b))) {
    const option = select.ownerDocument.createElement("option");
    option.value = entry;
    option.textContent = text;
    if (picture) option.dataset.img = picture(entry) ?? "";
    select.append(option);
  }
  select.hidden = false;
}

// Filtering is local to one list. Keep the original controls in the form so
// selection limits, validation, duplicate checks and submission see all rows.
// `memory` keeps the filters of a list while the same window renders again.
export function bindLevelUpSearch(root, memory = new Map()) {
  for (const list of root.querySelectorAll("[data-choice-list]")) {
    const input = list.querySelector("[data-choice-search]");
    const status = list.querySelector(".cb-choice-search [role=status]");
    const cards = Array.from(list.querySelectorAll("[data-choice-name]"), card => ({
      card, name: normalize(card.dataset.choiceName), level: card.dataset.level, school: card.dataset.school
    }));
    const byLevel = list.querySelector("[data-choice-level]");
    const bySchool = list.querySelector("[data-choice-school]");
    fillFilter(byLevel, cards, card => card.level, levelLabel);
    fillFilter(bySchool, cards, card => card.school, schoolLabel, school => globalThis.CONFIG?.DND5E?.spellSchools?.[school]?.icon);
    const place = list.querySelector("h3")?.textContent ?? "";
    const grids = list.querySelectorAll(".cb-choice-grid, .cb-readonly-spell-grid");
    const levels = list.querySelectorAll("[data-spell-level-group]");
    const collapsedBeforeSearch = new Map();
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") event.preventDefault();
    });
    const apply = () => {
      const query = normalize(input.value);
      const level = byLevel?.value ?? "";
      const school = bySchool?.value ?? "";
      const filtering = Boolean(query || level || school);
      memory.set(place, [input.value, level, school]);
      let matches = 0;
      for (const { card, ...row } of cards) {
        card.hidden = !row.name.includes(query) || Boolean(level && row.level !== level) || Boolean(school && row.school !== school);
        if (!card.hidden) matches++;
      }
      for (const grid of grids) {
        grid.hidden = !grid.querySelector("[data-choice-name]:not([hidden])");
        const heading = grid.previousElementSibling;
        if (heading?.matches(".cb-source-heading")) heading.hidden = grid.hidden;
      }
      for (const level of levels) {
        level.hidden = !level.querySelector("[data-choice-name]:not([hidden])");
        if (filtering) {
          if (!collapsedBeforeSearch.has(level)) collapsedBeforeSearch.set(level, level.classList.contains("collapsed"));
          if (!level.hidden) setSpellLevelCollapsed(level, false);
        } else if (collapsedBeforeSearch.has(level)) {
          setSpellLevelCollapsed(level, collapsedBeforeSearch.get(level));
          collapsedBeforeSearch.delete(level);
        }
      }
      status.textContent = !filtering ? "" : matches ? t("CB.LevelUpSearch.OfShown", { matches, cardsCount: cards.length }) : t("CB.Common.NoMatches");
      // A sticky search can be used halfway down a long list. Reveal the
      // first match without scrolling a different section or the game canvas.
      const pane = list.closest(".cb-level-up-choices-scroll");
      if (pane) {
        const delta = list.getBoundingClientRect().top - pane.getBoundingClientRect().top;
        if (delta < 0) pane.scrollTop += delta;
      }
    };
    input.addEventListener("input", apply);
    for (const select of [byLevel, bySchool]) select?.addEventListener("change", apply);
    const before = memory.get(place);
    if (before?.some(Boolean)) {
      input.value = before[0];
      if (byLevel) byLevel.value = before[1];
      if (bySchool) bySchool.value = before[2];
      apply();
    }
  }
}
