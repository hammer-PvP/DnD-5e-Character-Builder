/** Render the choices already offered by the native form. The original
 * select stays in the form and its change handler owns the actual grant. */
export class NativeAdvancementTraitCards {
  static sync(step, flow) {
    const a = flow?.advancement;
    const kind = a?.type ?? a?.constructor?.typeName ?? a?.constructor?.name?.replace(/Advancement$/, "");
    if (!["Trait", "Size"].includes(kind)) return;
    const size = kind === "Size";
    const select = step.querySelector(size ? 'select[name="size"]' : 'select[name="added"]');
    let cards = step.querySelector(".cb-native-trait-choices");
    if (!select && cards?.classList.contains("cb-mastery-grid") && !cards.dataset.cbTraitSignature) return;
    if (!select || select.multiple || select.disabled || !select.closest("fieldset")) {
      this.#restore(select, cards);
      return;
    }
    const options = [...select.options].filter(option => option.value && !option.disabled
      && !option.hidden && !option.closest("optgroup[disabled],optgroup[hidden]"));
    if (!options.length || (size && options.length < 2)) {
      this.#restore(select, cards);
      return;
    }
    const current = size ? a.value?.size : select.value;
    const signature = JSON.stringify([select.name, current, ...options.map(o => [o.value, o.label, o.closest("optgroup")?.label])]);
    if (cards?.dataset.cbTraitSignature === signature && select.classList.contains("cb-native-card-input")) return;

    try {
      const next = document.createElement("div");
      next.className = "cb-native-trait-choices";
      next.dataset.cbTraitSignature = signature;
      const title = select.closest("fieldset").querySelector("legend")?.textContent?.trim();
      if (title) next.setAttribute("aria-label", title);
      next.setAttribute("role", "group");
      let lastGroup;
      for (const option of options) {
        const group = option.closest("optgroup");
        if (group !== lastGroup && group?.label) {
          const heading = document.createElement("h4");
          heading.textContent = group.label;
          next.append(heading);
        }
        lastGroup = group;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "cb-native-trait-choice";
        button.dataset.cbTraitSelect = option.value;
        button.dataset.cbTraitField = select.name;
        button.title = option.title || option.label;
        const selected = option.value === current;
        button.setAttribute("aria-pressed", String(selected));
        const square = document.createElement("span");
        square.className = selected ? "cb-native-square checked" : "cb-native-square";
        square.setAttribute("aria-hidden", "true");
        square.textContent = selected ? "✓" : "";
        const text = document.createElement("span");
        text.textContent = option.label;
        button.append(square, this.#icon(option.value, a.configuration.type, size), text);
        next.append(button);
      }
      // Never remove a working picker until the replacement is ready. Keep the
      // fieldset legend and native descriptive text (notably Human size hints).
      if (cards) cards.replaceWith(next);
      else select.closest("fieldset").append(next);
      select.classList.add("cb-native-card-input");
    } catch (error) {
      this.#restore(select, cards);
      console.warn("dnd5e-character-builder | Keeping native trait selection.", error);
    }
  }

  static #restore(select, cards) {
    select?.classList.remove("cb-native-card-input");
    cards?.remove();
  }

  static #icon(value, type, size) {
    const fallback = size ? "fa-solid fa-person" : type === "languages" ? "fa-solid fa-language"
      : ["tool", "tools"].includes(type) ? "fa-solid fa-screwdriver-wrench" : "fa-solid fa-dice-d20";
    let icon;
    try {
      const config = CONFIG.DND5E;
      const trait = config.traits?.[type];
      const path = size ? config.actorSizes?.[value]?.icon ?? "systems/dnd5e/icons/svg/size.svg"
        : globalThis.dnd5e?.documents?.Trait?.keyIcon?.(value)
          ?? config[trait?.configKey ?? type]?.[value.split(":").at(-1)]?.icon ?? trait?.icon;
      icon = globalThis.dnd5e?.utils?.generateIcon?.(path ?? fallback, { classes: "gold-icon" });
      if (!icon && path && !path.startsWith("fa")) {
        icon = document.createElement("img");
        icon.src = path;
        icon.alt = "";
      }
    } catch { /* Optional source icon unavailable. */ }
    if (!icon) {
      icon = document.createElement("i");
      icon.className = fallback;
    }
    icon.classList.add("cb-native-trait-icon");
    icon.setAttribute("aria-hidden", "true");
    return icon;
  }

  static choose(button) {
    const select = button.closest("fieldset")?.querySelector("select.cb-native-card-input");
    const value = button.dataset.cbTraitSelect;
    if (!select || select.name !== button.dataset.cbTraitField || select.disabled) return;
    const option = [...select.options].find(o => o.value === value);
    if (!option || option.disabled || option.hidden || option.closest("optgroup[disabled],optgroup[hidden]")) return;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
