import { MODULE_ID } from "../constants.mjs";

/** Long enough for the browser to draw the notice. A hidden tab never gives an animation frame. */
const painted = () => new Promise(resolve => {
  const timer = setTimeout(resolve, 60);
  globalThis.requestAnimationFrame?.(() => { clearTimeout(timer); setTimeout(resolve, 0); });
});

/**
 * The small notice in the middle of a Character Builder window while it goes to another screen.
 * It lies outside the part that Foundry draws again, so it stays until the next screen is ready.
 * The window ignores clicks and keys until then, and draws once, at the end.
 */
export class StepProgress {
  #app;
  #active = false;
  #drawing = false;
  #element = null;
  #percent = 0;
  #timings = [];

  constructor(app) {
    this.#app = app;
  }

  get active() {
    return this.#active;
  }

  /** The application asks before each render: true while the work still changes the draft. */
  get holdsRender() {
    return this.#active && !this.#drawing;
  }

  /** Run `work` behind the notice, then draw the window. A second click while it runs does nothing. */
  async run(label, work) {
    if (this.#active) return;
    this.#active = true;
    this.#percent = 0;
    this.#timings = [];
    const start = performance.now();
    this.#show(label);
    try {
      this.step(8, "Checking your choices");
      await painted();
      const result = await work();
      this.step(80, "Opening the screen");
      await painted();
      this.#drawing = true;
      // The player may have closed the window meanwhile. The draft is saved, and it stays closed.
      if (this.#app.element?.isConnected) await this.#app.render({ force: true });
      this.step(100);
      return result;
    } finally {
      this.#hide();
      this.#active = false;
      this.#drawing = false;
      this.#report(label, start);
    }
  }

  /** A stage of the work starts. The bar never goes back, also when two stages run the same service. */
  step(percent, detail = "") {
    if (!this.#active) return;
    this.#percent = Math.max(this.#percent, Math.min(100, Number(percent) || 0));
    if (detail) this.#timings.push({ detail, at: performance.now() });
    if (!this.#element) return;
    this.#element.querySelector("[data-step-progress-fill]").style.transform = `scaleX(${this.#percent / 100})`;
    this.#element.querySelector("[role=progressbar]").setAttribute("aria-valuenow", String(Math.round(this.#percent)));
    if (detail) this.#element.querySelector("[data-step-progress-detail]").textContent = detail;
  }

  /** A question to the player has its own window: the notice leaves while it waits for the answer. */
  async pause(ask) {
    if (!this.#active) return ask();
    if (this.#element) this.#element.hidden = true;
    try {
      return await ask();
    } finally {
      if (this.#element) this.#element.hidden = false;
    }
  }

  #content() {
    return this.#app.element?.querySelector?.(".window-content") ?? null;
  }

  #show(label) {
    const root = this.#app.element;
    if (!root?.append) return;
    const element = document.createElement("div");
    element.className = "cb-step-progress";
    element.innerHTML = `<section role="status">
      <strong></strong>
      <div class="cb-step-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-step-progress-fill></span></div>
      <small data-step-progress-detail></small>
    </section>`;
    element.querySelector("strong").textContent = label;
    root.append(element);
    this.#element = element;
    const content = this.#content();
    if (content) content.inert = true;
  }

  #hide() {
    const content = this.#content();
    if (content) content.inert = false;
    this.#element?.remove();
    this.#element = null;
  }

  /** One line in the browser console (F12) that tells where the time went. */
  #report(label, start) {
    const end = performance.now();
    const seconds = value => `${(value / 1000).toFixed(1)}s`;
    const parts = this.#timings.map(({ detail, at }, index) => `${detail} ${seconds((this.#timings[index + 1]?.at ?? end) - at)}`);
    console.info(`${MODULE_ID} | ${label}: ${seconds(end - start)} (${parts.join(", ")})`);
  }
}
