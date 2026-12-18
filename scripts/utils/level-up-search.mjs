const normalize = text => String(text ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function setSpellLevelCollapsed(group, collapsed) {
  group.classList.toggle("collapsed", collapsed);
  const button = group.querySelector('[data-action="toggle-spell-level"]');
  button?.setAttribute("aria-expanded", String(!collapsed));
  const icon = button?.querySelector("[data-collapse-icon]");
  icon?.classList.toggle("fa-chevron-down", collapsed);
  icon?.classList.toggle("fa-chevron-up", !collapsed);
}

// Filtering is local to one list. Keep the original controls in the form so
// selection limits, validation, duplicate checks and submission see all rows.
export function bindLevelUpSearch(root) {
  for (const list of root.querySelectorAll("[data-choice-list]")) {
    const input = list.querySelector("[data-choice-search]");
    const status = list.querySelector(".cb-choice-search [role=status]");
    const cards = Array.from(list.querySelectorAll("[data-choice-name]"), card => ({
      card, name: normalize(card.dataset.choiceName)
    }));
    const grids = list.querySelectorAll(".cb-choice-grid, .cb-readonly-spell-grid");
    const levels = list.querySelectorAll("[data-spell-level-group]");
    const collapsedBeforeSearch = new Map();
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") event.preventDefault();
    });
    input.addEventListener("input", () => {
      const query = normalize(input.value);
      let matches = 0;
      for (const { card, name } of cards) {
        card.hidden = !name.includes(query);
        if (!card.hidden) matches++;
      }
      for (const grid of grids) {
        grid.hidden = !grid.querySelector("[data-choice-name]:not([hidden])");
        const heading = grid.previousElementSibling;
        if (heading?.matches(".cb-source-heading")) heading.hidden = grid.hidden;
      }
      for (const level of levels) {
        level.hidden = !level.querySelector("[data-choice-name]:not([hidden])");
        if (query) {
          if (!collapsedBeforeSearch.has(level)) collapsedBeforeSearch.set(level, level.classList.contains("collapsed"));
          if (!level.hidden) setSpellLevelCollapsed(level, false);
        } else if (collapsedBeforeSearch.has(level)) {
          setSpellLevelCollapsed(level, collapsedBeforeSearch.get(level));
          collapsedBeforeSearch.delete(level);
        }
      }
      status.textContent = !query ? "" : matches ? `${matches} of ${cards.length} shown` : "No matches";
      // A sticky search can be used halfway down a long list. Reveal the
      // first match without scrolling a different section or the game canvas.
      const pane = list.closest(".cb-level-up-choices-scroll");
      if (pane) {
        const delta = list.getBoundingClientRect().top - pane.getBoundingClientRect().top;
        if (delta < 0) pane.scrollTop += delta;
      }
    });
  }
}
