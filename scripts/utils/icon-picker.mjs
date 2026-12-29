import { t } from "./i18n.mjs";
/**
 * Every list of the module: a search and a picture for each option. The browser's own menu shows no pictures, so a
 * button and a panel are drawn over the field of the form. The field stays there and keeps the value, the blocked
 * options and their reasons: everything that reads or changes it works as before.
 * An option without `data-img` shows the `data-img` of its field, the picture of the feature that asks, or its `data-icon`.
 */
const PANEL = { width: 330, height: 400, gap: 3 };
const windows = new WeakMap();

const normalize = text => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The picture that D&D5e has for a skill, a tool, a weapon, a language, an ability and so on. */
export function traitPicture(key) {
  return globalThis.dnd5e?.documents?.Trait?.keyIcon?.(key) ?? "";
}

/** "Name — the reason or the note of the option". */
export function optionParts(text) {
  const [name, ...detail] = String(text ?? "").trim().split(" — ");
  return { name, detail: detail.join(" — ") };
}

/** The empty option of a dropdown asks for a choice, unless `data-none` marks it as an answer, such as "No replacement". */
const asksForChoice = option => option?.dataset?.none === undefined;

/** A dropdown as rows. `details` is the document that a window with a column of details shows. Hidden options are not in the list. */
export function selectRows(select) {
  const rows = [...select.options].filter(option => option.value && !option.hidden).map(option => ({ value: option.value, ...optionParts(option.textContent),
    img: option.dataset.img || select.dataset.img || "", icon: select.dataset.icon ?? "", details: option.dataset.details || (/^(Compendium|Item)\./.test(option.value) ? option.value : ""), blocked: option.disabled, reason: option.dataset.disabledReason, selected: option.value === select.value,
    group: option.dataset.group ?? (option.parentElement?.matches?.("optgroup") ? option.parentElement.label : "") }));
  const blank = [...select.options].find(option => !option.value);
  if (blank && select.value) rows.unshift({ value: "", name: asksForChoice(blank) ? t("CB.IconPicker.ClearThisChoice") : blank.textContent.trim(), detail: "", img: "", icon: asksForChoice(blank) ? "" : select.dataset.icon ?? "", blocked: false, selected: false, group: "" });
  return rows;
}

/** Which box each place of a list of checkboxes shows. A place keeps its box while that box is marked. */
export function assignPlaces(places, count, checked) {
  const next = Array.from({ length: count }, (_, index) => checked.includes(places[index]) ? places[index] : "");
  for (const value of checked) if (!next.includes(value) && next.includes("")) next[next.indexOf("")] = value;
  return next;
}

function selectSource(select) {
  return {
    anchor: select,
    label: select.getAttribute("aria-label") || [...select.closest("label")?.childNodes ?? []].map(node => node === select ? "" : node.textContent.trim()).find(Boolean)
      || select.parentElement?.querySelector(":scope > label")?.textContent.trim() || "",
    icon: () => select.dataset.icon ?? "",
    hidden: () => select.hidden,
    placeholder: () => [...select.options].find(option => !option.value)?.textContent.trim() ?? t("CB.Common.Choose"),
    asks: () => asksForChoice([...select.options].find(option => !option.value)),
    rows: () => selectRows(select),
    locked: () => select.disabled,
    choose: value => { select.value = value; return select; }
  };
}

/** `data-pick-places` is a list of checkboxes of which the player marks N: it becomes N lists. */
function placeSources(section, kept) {
  const boxes = [...section.querySelectorAll("input[type=checkbox]")];
  const count = Number(section.dataset.required ?? 0);
  // The window draws again between two choices: each value stays in the list where the player put it.
  const places = kept.get(boxes[0]?.name) ?? [];
  kept.set(boxes[0]?.name, places);
  const sync = () => { places.splice(0, places.length, ... assignPlaces(places, count, boxes.filter(box => box.checked).map(box => box.value))); };
  const title = section.querySelector("h4")?.textContent.trim() ?? "";
  return Array.from({ length: count }, (_, index) => ({
    anchor: null, label: `${title} ${index + 1}`, placeholder: () => t("CB.Common.Choose"), asks: () => true, locked: () => false,
    rows: () => {
      sync();
      const rows = boxes.map(box => {
        const card = box.closest("[data-spell-option]");
        const elsewhere = places.includes(box.value) && places[index] !== box.value;
        const blocked = elsewhere || box.dataset.baseDisabled === "true" || !box.checked && card.classList.contains("duplicate-disabled");
        return { value: box.value, name: card.querySelector("strong").textContent, img: card.querySelector("img")?.getAttribute("src") ?? "",
          detail: elsewhere ? t("CB.Common.AlreadyChosenHere") : blocked ? card.dataset.reason || card.title || card.querySelector("small").textContent : "", blocked,
          details: card.querySelector("[data-uuid]")?.dataset.uuid, selected: places[index] === box.value, group: box.closest("section.cb-source-group")?.querySelector("h5")?.textContent ?? "" };
      });
      if (places[index]) rows.unshift({ value: "", name: t("CB.IconPicker.ClearThisChoice"), detail: "", img: "", blocked: false, selected: false, group: "" });
      return rows;
    },
    choose: value => {
      sync();
      const previous = boxes.find(box => box.value === places[index]);
      const next = boxes.find(box => box.value === value);
      if (previous) previous.checked = false;
      if (next) next.checked = true;
      places[index] = value;
      return next ?? previous;
    }
  }));
}

function element(document, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function picture(document, src) {
  const img = element(document, "img");
  img.src = src;
  img.alt = "";
  img.loading = "lazy";
  return img;
}

const symbol = (document, icon) => element(document, "b", `cb-icon-symbol fa-solid ${icon}`);

/** One list. The panel is shared by the window, because only one can be open. */
class IconPicker {
  constructor(source, view) {
    Object.assign(this, { source, view });
    const document = view.root.ownerDocument;
    this.button = element(document, "button", "cb-icon-pick");
    this.button.type = "button";
    this.button.setAttribute("aria-haspopup", "listbox");
    this.button.addEventListener("pointerdown", () => { this.wasOpen = view.open === this; });
    this.button.addEventListener("click", event => {
      event.preventDefault();
      if (this.wasOpen) view.close();
      else view.show(this);
      this.wasOpen = false;
    });
    this.button.addEventListener("keydown", event => {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      view.show(this);
    });
  }

  refresh() {
    const { button, source } = this;
    const document = button.ownerDocument;
    const current = source.rows().find(row => row.selected);
    const placeholder = source.placeholder();
    const locked = source.locked();
    const text = current?.name ?? optionParts(placeholder).name;
    const icon = current?.img ? "" : source.icon?.() ?? "";
    button.hidden = source.hidden?.() ?? false;
    const key = JSON.stringify([current?.value, current?.img, text, locked]);
    if (key === this.drawn) return;
    this.drawn = key;
    button.replaceChildren(...[current?.img ? picture(document, current.img) : icon && symbol(document, icon), element(document, "span", "", text),
      element(document, "i", "fa-solid fa-chevron-down")].filter(Boolean));
    button.dataset.details = current?.details ?? "";
    button.classList.toggle("empty", !current && !locked && source.asks());
    button.disabled = locked;
    button.title = current ? text : "";
    button.setAttribute("aria-label", source.label ? `${source.label}: ${text}` : text);
  }
}

/** The lists of one window, and its panel. */
class PickerView {
  open = null;
  places = new Map();

  constructor(root) {
    this.root = root;
    const document = root.ownerDocument;
    this.panel = element(document, "div", "cb-icon-panel");
    this.panel.setAttribute("popover", "auto");
    this.panel.addEventListener("toggle", event => { if (event.newState !== "closed") return;
      if (!this.panel.matches(":popover-open")) {
        this.open = null;
        this.#watch(false);
      }
      root.dispatchEvent(new Event("cb-picker-closed"));
    });
    this.panel.addEventListener("keydown", event => this.#key(event));
    // What the player types in the search is not an answer of the form.
    for (const type of ["input", "change"]) this.panel.addEventListener(type, event => event.stopPropagation());
  }

  /** The panel does not follow the screen behind it. The end of an earlier scroll, which moves nothing now, does not count. */
  #scrolled = () => {
    if (this.open && Math.abs(this.open.button.getBoundingClientRect().top - this.top) > 2) this.close();
  };

  #watch(open) {
    const options = { capture: true, passive: true };
    this.root.ownerDocument.removeEventListener("scroll", this.#scrolled, options);
    if (open) this.root.ownerDocument.addEventListener("scroll", this.#scrolled, options);
  }

  bind() {
    this.close();
    (this.root.querySelector(".window-content") ?? this.root).append(this.panel);
    this.pickers = [];
    if (!this.root.closest(".character-builder")) this.root.classList.add("cb-pickers");
    for (const select of this.root.querySelectorAll("select")) {
      if (select.nextElementSibling?.matches(".cb-icon-pick")) select.nextElementSibling.remove();
      const picker = new IconPicker(selectSource(select), this);
      select.classList.add("cb-icon-source");
      select.after(picker.button);
      this.pickers.push(picker);
    }
    for (const section of this.root.querySelectorAll("[data-pick-places]")) {
      const sources = placeSources(section, this.places);
      const row = element(this.root.ownerDocument, "div", "cb-choice-selects");
      row.style.setProperty("--cb-columns", sources.length);
      for (const source of sources) {
        const picker = new IconPicker(source, this);
        row.append(picker.button);
        this.pickers.push(picker);
      }
      section.append(row);
    }
    this.refresh();
  }

  refresh() {
    for (const picker of this.pickers ?? []) picker.refresh();
  }

  close() {
    if (this.open && this.panel.matches(":popover-open")) this.panel.hidePopover();
    this.open = null;
  }

  show(picker) {
    if (picker.source.locked()) return;
    this.close();
    const rows = picker.source.rows();
    this.#draw(rows, picker);
    this.panel.showPopover();
    this.open = picker;
    this.#watch(true);
    this.#place(picker.button);
    const selected = this.panel.querySelector(".selected");
    selected?.scrollIntoView({ block: "nearest" });
    this.panel.querySelector("input").focus({ preventScroll: true });
  }

  #draw(rows, picker) {
    const { ownerDocument: document } = this.root;
    const list = element(document, "div", "cb-icon-rows");
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", picker.source.label);
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.group)) {
        const section = element(document, "section");
        if (row.group) section.append(element(document, "h4", "", row.group));
        groups.set(row.group, section);
        list.append(section);
      }
      const option = element(document, "button", `cb-level-option${row.selected ? " selected" : ""}${row.blocked ? " blocked" : ""}`);
      option.type = "button";
      option.disabled = row.blocked;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(row.selected));
      if (row.details) option.dataset.details = row.details;
      option.dataset.search = normalize(`${row.name} ${row.detail}`);
      const text = element(document, "span");
      text.append(element(document, "strong", "", row.name));
      // A blocked option shows the short tag of its reason. The details, and the tooltip, have the whole text.
      const reason = row.blocked ? row.reason || row.detail : "";
      if (row.detail || reason) text.append(element(document, "small", "", reason ? optionParts(reason).name.replace(/\.$/, "") : row.detail));
      if (reason) Object.assign(option, { title: reason }).dataset.reason = reason;
      option.classList.toggle("plain", !row.img && !row.icon);
      option.append(...[row.img ? picture(document, row.img) : row.icon && symbol(document, row.icon), text,
        (row.selected || row.blocked) && element(document, "i", `fa-solid ${row.selected ? "fa-circle-check" : "fa-lock"}`)].filter(Boolean));
      option.addEventListener("click", () => this.#choose(picker, row.value));
      groups.get(row.group).append(option);
    }
    const input = element(document, "input");
    Object.assign(input, { type: "search", placeholder: t("CB.IconPicker.Search"), autocomplete: "off" });
    input.setAttribute("aria-label", t("CB.IconPicker.Search"));
    const nothing = element(document, "p", "", t("CB.Common.NoMatches"));
    nothing.hidden = true;
    input.addEventListener("input", () => {
      const query = normalize(input.value.trim());
      for (const section of groups.values()) {
        for (const option of section.querySelectorAll("button")) option.hidden = !option.dataset.search.includes(query);
        section.hidden = !section.querySelector("button:not([hidden])");
      }
      nothing.hidden = [...groups.values()].some(section => !section.hidden);
    });
    list.append(nothing);
    this.panel.replaceChildren(input, list);
  }

  /** Below the button, or above it when there is more room there. */
  #place(button) {
    const { innerWidth, innerHeight } = this.root.ownerDocument.defaultView;
    const box = button.getBoundingClientRect();
    this.top = box.top;
    const { style } = this.panel;
    const width = Math.min(Math.max(box.width, PANEL.width), innerWidth - 16);
    const below = innerHeight - box.bottom - PANEL.gap - 8;
    const above = box.top - PANEL.gap - 8;
    style.width = `${width}px`;
    style.left = `${Math.max(8, Math.min(box.left, innerWidth - width - 8))}px`;
    style.maxHeight = `${PANEL.height}px`;
    const up = below < Math.min(this.panel.offsetHeight, 280) && above > below;
    style.maxHeight = `${Math.min(PANEL.height, up ? above : below)}px`;
    style.top = up ? "auto" : `${box.bottom + PANEL.gap}px`;
    style.bottom = up ? `${innerHeight - box.top + PANEL.gap}px` : "auto";
  }

  #options() {
    return [...this.panel.querySelectorAll("button:not(:disabled):not([hidden])")].filter(option => !option.closest("section").hidden);
  }

  #key(event) {
    const options = this.#options();
    const at = options.indexOf(this.root.ownerDocument.activeElement);
    const { button } = this.open ?? {};
    if (event.key === "Escape") {
      this.close();
      button?.focus({ preventScroll: true });
    } else if (event.key === "ArrowDown") options[Math.min(at + 1, options.length - 1)]?.focus();
    else if (event.key === "ArrowUp") (at > 0 ? options[at - 1] : this.panel.querySelector("input") ?? options[0])?.focus();
    else if (event.key === "Enter" && event.target.matches("input")) options[0]?.click();
    else {
      // Foundry's own keys do not act while the player types here.
      event.stopPropagation();
      return;
    }
    // Escape closes this panel, and not the window of Foundry behind it.
    event.preventDefault();
    event.stopPropagation();
  }

  #choose(picker, value) {
    this.close();
    const control = picker.source.choose(value);
    picker.button.focus({ preventScroll: true });
    control?.dispatchEvent(new Event("change", { bubbles: true }));
    this.refresh();
  }
}

/** Whether the player has a list of this window open. */
export function pickerOpen(root) {
  return Boolean(windows.get(root)?.open);
}

/** Draw the lists of a window that has just been rendered. */
export function bindIconPickers(root) {
  if (!windows.has(root)) windows.set(root, new PickerView(root));
  windows.get(root).bind();
}

/** After a render, the place where the player was. */
export function focusField(select) {
  const button = select?.nextElementSibling;
  (button?.matches(".cb-icon-pick") ? button : select)?.focus({ preventScroll: true });
}

/** The code of the screen changed fields: show it on their buttons. */
export function refreshIconPickers(root) {
  windows.get(root)?.refresh();
}
