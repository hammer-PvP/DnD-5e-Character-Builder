/** The mouse passes over many options on its way. Only one where it stays shows its details. */
const REST = 110;
/** Away from the options, what is chosen comes back. The wait lets the mouse cross to the panel to read or scroll it. */
const AWAY = 600;

/**
 * The details of the option under the mouse, or of the one that has the focus. Each text is read once and kept while
 * the window is open, and only this panel changes: the screen around it is not drawn again.
 *
 * The screen is drawn with the details of what is chosen (`data-key`), and they come back when the mouse leaves the
 * options and the panel. Where nothing is chosen, the last option that the player looked at stays, also when the screen
 * is drawn again, until the player goes to another stage.
 */
export class DetailsPanel {
  #load;
  #painted;
  #cache = new Map();
  #scope = null;
  #shown = null;
  #chosen = "";
  #drawn = null;
  #wanted = null;
  #timer = null;
  #bound = new WeakSet();
  #root = null;

  /** `load(key)` gives the HTML of an option, or nothing when it has no details. `painted(panel)` binds its buttons. */
  constructor(load, painted = () => {}) {
    this.#load = load;
    this.#painted = painted;
  }

  /** Call after each render. `scope` names the stage. */
  bind(root, scope) {
    this.#root = root;
    if (scope !== this.#scope) this.#forget();
    this.#scope = scope;
    if (!this.#bound.has(root)) {
      this.#bound.add(root);
      root.addEventListener("pointerover", event => this.#over(event));
      root.addEventListener("focusin", event => this.#over(event, 0));
      root.addEventListener("pointerleave", () => {
        clearTimeout(this.#timer);
        this.#goBack();
      });
    }
    this.#keepChosen(root.querySelector("[data-details-panel]"));
    if (this.#shown) this.#paint(this.#shown);
  }

  end() {
    this.#forget();
    this.#cache.clear();
    this.#root = null;
  }

  #forget() {
    clearTimeout(this.#timer);
    this.#shown = null;
    this.#wanted = null;
  }

  /** A new draw brings the details of what is chosen. After a new choice, they win over the option shown before. */
  #keepChosen(panel) {
    if (!panel || panel === this.#drawn) return;
    this.#drawn = panel;
    const { key = "" } = panel.dataset;
    if (key) this.#cache.set(key, panel.innerHTML);
    if (key && key !== this.#chosen) this.#forget();
    this.#chosen = key;
  }

  #goBack() {
    if (this.#chosen && (this.#shown ?? this.#chosen) !== this.#chosen) this.#timer = setTimeout(() => void this.show(this.#chosen), AWAY);
  }

  #over(event, rest = REST) {
    const option = event.target.closest?.("[data-details]");
    clearTimeout(this.#timer);
    if (!option || !this.#root.contains(option)) {
      // An option that is still being read is no longer under the mouse.
      this.#wanted = this.#shown;
      if (event.type === "pointerover" && !event.target.closest?.(".cb-stage-details")) this.#goBack();
      return;
    }
    const key = option.dataset.details;
    if (!key || key === this.#shown) {
      this.#wanted = this.#shown;
      return;
    }
    this.#timer = setTimeout(() => void this.show(key), rest);
  }

  async show(key) {
    this.#wanted = key;
    const scope = this.#scope;
    if (!this.#cache.has(key)) this.#cache.set(key, Promise.resolve().then(() => this.#load(key)).catch(error => {
      console.warn("dnd5e-character-builder | The details could not be read.", error);
      this.#cache.delete(key);
      return "";
    }));
    const html = await this.#cache.get(key);
    // The mouse went on, or the player opened another stage, while the text was read.
    if (!html || this.#wanted !== key || this.#scope !== scope) return;
    this.#cache.set(key, html);
    this.#shown = key;
    this.#paint(key);
  }

  #paint(key) {
    const panel = this.#root?.querySelector("[data-details-panel]");
    const html = this.#cache.get(key);
    if (!panel || typeof html !== "string" || panel.dataset.key === key) return;
    panel.innerHTML = html;
    panel.dataset.key = key;
    panel.scrollTop = 0;
    this.#painted(panel);
  }
}
