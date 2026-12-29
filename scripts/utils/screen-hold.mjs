import { MODULE_ID } from "../constants.mjs";
import { pickerOpen } from "./icon-picker.mjs";

/** A press never holds the screen for longer than this, also when the browser does not tell that it ended. */
const LONGEST_PRESS = 1500;
/** Between two clicks of a player who places points. */
const SOON = 350;

/**
 * Decides when a window may draw itself again. A choice is kept at once and the screen follows it, but a new
 * screen must not take away what the player is using: an open list, the button under the mouse, or a number that
 * is being typed. Draws that arrive meanwhile, or during another draw, become one draw afterwards.
 */
export class ScreenHold {
  #app;
  #waiting = false;
  #drawing = 0;
  #pressed = null;
  #select = null;
  #bound = new WeakSet();
  #choice = null;
  #now = false;
  #ended = false;
  #free = null;
  #soon = null;

  constructor(app) {
    this.#app = app;
  }

  get #typing() {
    const root = this.#app.element;
    const field = root?.ownerDocument?.activeElement;
    return Boolean(field?.matches?.("[data-holds-screen]") && root.contains(field));
  }

  get active() {
    return Boolean(this.#pressed || this.#select?.isConnected || this.#typing || pickerOpen(this.#app.element));
  }

  /** Call `draw` now, or once the player lets go. `now` is for a change of screen, which waits for nothing. */
  async draw(draw, { now = false } = {}) {
    if (!now && (this.#drawing || this.active)) {
      this.#waiting = true;
      return this.#app;
    }
    this.#waiting = false;
    clearTimeout(this.#soon);
    this.#drawing += 1;
    this.#now = now;
    this.#ended = false;
    if (now) this.#free?.();
    const choice = this.#choice;
    try {
      return await draw();
    } finally {
      this.#drawing -= 1;
      if (choice && choice === this.#choice) this.#report();
      this.release();
    }
  }

  /**
   * A draw takes a moment to prepare. The player may press a button or open a list meanwhile, so the window waits
   * here, just before the new screen replaces the old one. What the player does goes into the next draw.
   */
  async ready() {
    while (!this.#now && !this.#ended && this.active) await new Promise(resolve => { this.#free = resolve; });
    this.#free = null;
  }

  /** Draw after the last of a few fast clicks, when the window already shows what each one changed. */
  soon() {
    clearTimeout(this.#soon);
    this.#soon = setTimeout(() => { if (this.#app.element?.isConnected) this.#app.render({ force: true }); }, SOON);
  }

  /** The window closes: nothing waits for the player any more. */
  end() {
    clearTimeout(this.#soon);
    this.#waiting = false;
    this.#ended = true;
    this.#free?.();
  }

  /** What held the screen may be over: draw if something waits. */
  release() {
    if (!this.active) this.#free?.();
    if (!this.#waiting || this.#drawing || this.active) return;
    this.#waiting = false;
    if (this.#app.element?.isConnected) this.#app.render({ force: true });
  }

  /** The element of a window stays the same between draws, so its listeners are added once. */
  bind(root) {
    if (this.#bound.has(root)) return;
    this.#bound.add(root);
    const later = () => setTimeout(() => this.release(), 0);
    root.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const view = root.ownerDocument.defaultView;
      const end = () => {
        view.removeEventListener("pointerup", ended, true);
        view.removeEventListener("pointercancel", ended, true);
        clearTimeout(timer);
        if (this.#pressed === end) this.#pressed = null;
        this.release();
      };
      // The click comes after the pointer is up.
      const ended = () => setTimeout(end, 0);
      const timer = setTimeout(end, LONGEST_PRESS);
      // In this order: a fast second press must not let a draw through between the two.
      const previous = this.#pressed;
      this.#pressed = end;
      previous?.();
      view.addEventListener("pointerup", ended, true);
      view.addEventListener("pointercancel", ended, true);
      // The menu of an ordinary dropdown belongs to the browser, which tells only that it changed or lost the focus.
      this.#select = event.target.closest?.("select") ?? null;
    }, true);
    for (const type of ["change", "focusout"]) root.addEventListener(type, event => {
      if (event.target === this.#select) this.#select = null;
      later();
    }, true);
    root.addEventListener("keydown", event => {
      if (event.key === "Escape") this.#select = null;
    }, true);
    root.addEventListener("cb-picker-closed", later);
  }

  /** The player chose something. The browser console (F12) says how long the screen took to follow. */
  choice(label) {
    if (this.#choice) this.#choice.count += 1;
    else this.#choice = { count: 1, start: performance.now() };
    this.#choice.label = label;
  }

  /** A choice that needs no new screen is done at once. */
  settled() {
    if (this.#choice) this.#report();
  }

  #report() {
    const { label, count, start } = this.#choice;
    this.#choice = null;
    console.info(`${MODULE_ID} | ${label}${count > 1 ? ` (${count} choices)` : ""}: ${Math.round(performance.now() - start)} ms`);
  }
}
