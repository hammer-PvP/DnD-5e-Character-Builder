import { MODULE_ID } from "../constants.mjs";
import { t } from "./i18n.mjs";

/** Each person keeps their own preference, in their own browser. An older version does not read it. */
const SETTING = "stageMode";
const FULL = "full";
const WINDOW = "window";

export function registerStageSetting() {
  game.settings.register(MODULE_ID, SETTING, { scope: "client", config: false, type: String, default: FULL });
}

/** The part of the screen beside the sidebar: how many pixels stay free for it on the right. */
export function sidebarWidth(box, viewport) {
  if (!box?.width || !box.height || box.left <= viewport / 2 || box.left >= viewport) return 0;
  return Math.ceil(viewport - box.left);
}

/**
 * Lets a Character Builder window fill the area beside the sidebar, or be an ordinary window again.
 *
 * The full size comes from the class `cb-stage-full` and wins over the position that Foundry writes on the element,
 * so that position stays as it was for the ordinary window. The place in the stack is taken when the window opens and
 * does not change with a click: a sheet, a roll prompt or a dialog that opens later stays in front.
 */
export class StageWindow {
  #app;
  #observer = null;
  #onResize = null;
  #observed = null;
  #back = null;
  #hidden = false;
  #mode = null;
  #detached = false;

  constructor(app) {
    this.#app = app;
  }

  get full() {
    return this.#mode === FULL && !this.#detached;
  }

  get hidden() {
    return this.#hidden;
  }

  /** Call after each render. The element of a window stays the same between renders. */
  bind() {
    const { element } = this.#app;
    if (!element) return;
    this.#mode ??= game.settings.get(MODULE_ID, SETTING) === WINDOW ? WINDOW : FULL;
    element.classList.add("cb-stage");
    if (this.#observer) return;
    this.#observer = new ResizeObserver(() => this.#measure());
    this.#onResize = () => this.#measure();
    window.addEventListener("resize", this.#onResize);
    this.#addControls(element);
    this.#apply();
    if (this.full) this.#openChat();
  }

  end() {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#observed = null;
    if (this.#onResize) window.removeEventListener("resize", this.#onResize);
    this.#onResize = null;
    this.#back?.remove();
    this.#back = null;
    this.#hidden = false;
  }

  /** The window goes in front of everything that is open now. */
  raise() {
    const { element } = this.#app;
    if (element) element.style.setProperty("--cb-stage-z", element.style.zIndex || "100");
  }

  /** Show the map. The window stays open behind, with its choices. */
  hide() {
    const { element } = this.#app;
    if (!element || this.#hidden || this.#detached) return;
    this.#hidden = true;
    element.classList.add("cb-stage-hidden");
    this.#back = document.createElement("button");
    this.#back.type = "button";
    this.#back.className = "cb-stage-back";
    this.#back.innerHTML = '<i class="fa-solid fa-arrow-up-right-from-square"></i> <span></span>';
    this.#back.querySelector("span").textContent = t("CB.Stage.BackTo", { name: this.#app.actor?.name ?? "" });
    this.#back.addEventListener("click", () => this.show());
    document.body.append(this.#back);
    this.#measure();
  }

  show() {
    if (!this.#hidden) return;
    this.#hidden = false;
    this.#back?.remove();
    this.#back = null;
    this.#app.element?.classList.remove("cb-stage-hidden");
    this.#app.bringToFront?.();
    this.raise();
    this.#measure();
  }

  async toggle() {
    this.#mode = this.full ? WINDOW : FULL;
    this.#apply();
    if (this.full) this.#openChat();
    await game.settings.set(MODULE_ID, SETTING, this.#mode);
  }

  /** In a browser window of its own there is no sidebar and no map: the window is an ordinary one there. */
  detached(value) {
    this.#detached = value;
    if (this.#observer) this.#apply();
  }

  #apply() {
    const { element } = this.#app;
    if (!element) return;
    // A title bar that was folded up has nothing to show at full size.
    if (this.full && this.#app.minimized) void this.#app.maximize();
    element.classList.toggle("cb-stage-full", this.full);
    element.querySelector('[data-stage="map"]').hidden = this.#detached;
    const size = element.querySelector('[data-stage="size"]');
    size.hidden = this.#detached;
    size.querySelector("i").className = `fa-solid ${this.full ? "fa-window-restore" : "fa-expand"}`;
    size.querySelector("span").textContent = this.full ? t("CB.Stage.Window") : t("CB.Stage.FullScreen");
    this.#app.bringToFront?.();
    this.raise();
    this.#measure();
  }

  #measure() {
    const sidebar = document.getElementById("sidebar");
    if (sidebar && sidebar !== this.#observed) {
      if (this.#observed) this.#observer?.unobserve(this.#observed);
      this.#observer?.observe(sidebar);
      this.#observed = sidebar;
    }
    const right = `${sidebarWidth(sidebar?.getBoundingClientRect(), window.innerWidth)}px`;
    this.#app.element?.style.setProperty("--cb-stage-right", right);
    this.#back?.style.setProperty("--cb-stage-right", right);
  }

  /** The conversation and the rolls stay in sight. With another tab open, the chat box would lie under this window. */
  #openChat() {
    try {
      ui.sidebar?.changeTab?.("chat", "primary");
      ui.sidebar?.expand?.();
    } catch (error) {
      console.warn(`${MODULE_ID} | The chat could not be opened.`, error);
    }
  }

  #addControls(element) {
    const header = element.querySelector(".window-header");
    if (!header) return;
    const button = (name, icon, label, action) => {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "cb-stage-control";
      node.dataset.stage = name;
      node.innerHTML = `<i class="fa-solid ${icon}"></i> <span></span>`;
      node.querySelector("span").textContent = label;
      node.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        action();
      });
      return node;
    };
    const controls = document.createElement("div");
    controls.className = "cb-stage-controls";
    controls.append(button("map", "fa-map", t("CB.Stage.SeeTheMap"), () => this.hide()),
      button("size", "fa-expand", t("CB.Stage.FullScreen"), () => void this.toggle()));
    header.querySelector(".window-title")?.after(controls);
    if (!controls.isConnected) header.append(controls);
    // At full size the title bar neither moves nor folds the window. Its buttons work as always.
    for (const type of ["pointerdown", "dblclick"]) {
      header.addEventListener(type, event => {
        if (type === "dblclick" ? this.full || controls.contains(event.target) : controls.contains(event.target)
          || this.full && !event.target.closest("button")) event.stopImmediatePropagation();
      }, true);
    }
  }
}
