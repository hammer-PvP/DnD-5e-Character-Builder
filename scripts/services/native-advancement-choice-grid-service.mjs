import { restoreView } from "./advancement-view.mjs";
import { mountFeatFilters } from "./native-feat-filters.mjs";
import { NativeAdvancementCandidates as Candidates } from "./native-advancement-candidates.mjs";
import { ContentSourceService } from "./content-source-service.mjs";
import { ContentIdentityService } from "./content-identity-service.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { NativeSourceSelectionService } from "./native-source-selection-service.mjs";
import { t } from "../utils/i18n.mjs";

const normalized = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const key = item => ContentIdentityService.key(item) ?? item.uuid;

/** A supplement to the current native flow. The original browse button, selected
 * rows, removal actions, closed pools and replacement controls stay native. */
export class NativeAdvancementChoiceGridService {
  static sync(manager, step, state) {
    const flow = manager.step?.flow;
    if (flow?.advancement?.configuration?.allowDrops && flow.advancement.configuration.type === "feat") {
      this.#markExtraRows(step, flow);
    }
    const browse = step.querySelector('[data-action="browse"]');
    const spec = browse && flow?.advancement && Candidates.describe(flow);
    const active = spec && (spec.kind !== "asi" || (state.tab === "feats"
      && browse.closest('[data-cb-asi-panel="feats"]') && flow.advancement.value.type !== "asi"));
    if (!active) {
      this.#detach(state);
      return;
    }
    const previous = state.candidates;
    // Layout and navigation mutations must never launch new index queries.
    if (previous?.browse === browse && previous.section.isConnected) return;
    this.#detach(state);
    const section = document.createElement("section");
    section.className = "cb-native-candidates";
    section.dataset.cbCandidateKind = spec.kind;
    const heading = document.createElement("div");
    heading.className = "cb-native-candidates-heading";
    heading.textContent = t("CB.NativeAdvancementChoiceGrid.AvailableChoices");
    const search = document.createElement("input");
    search.type = "search";
    search.placeholder = t("CB.NativeAdvancementChoiceGrid.SearchEligibleChoices");
    search.setAttribute("aria-label", t("CB.NativeAdvancementChoiceGrid.SearchEligibleChoices2"));
    search.dataset.cbCandidateSearch = "true";
    search.value = state.candidateQuery ?? "";
    const grid = document.createElement("div");
    grid.className = "cb-native-candidates-grid";
    const status = document.createElement("small");
    status.className = "cb-native-candidates-status";
    status.setAttribute("role", "status");
    status.textContent = t("CB.NativeAdvancementChoiceGrid.LoadingChoicesFromEnabledSources");
    section.append(heading, search, grid, status);
    browse.before(section);
    const view = { flow, step, section, browse, search, grid, status, spec, hidden: [] };
    state.candidates = view;
    void this.#populate(manager, state, view);
  }

  static #detach(state) {
    const previous = state.candidates;
    if (!previous) return;
    for (const row of previous.hidden) row.classList.remove("cb-native-mirror");
    previous.section.remove();
    state.candidates = null;
  }

  static reset(state) {
    this.#detach(state);
    state.candidateRequest = null;
  }

  static #current(manager, state, view) {
    return state.candidates === view && manager.step?.flow === view.flow
      && view.section.isConnected && view.browse.isConnected
      && manager.element?.contains(view.step) && view.step.contains(view.browse);
  }

  static async #populate(manager, state, view) {
    const { flow, spec, status } = view;
    try {
      const signature = JSON.stringify([spec, [...ContentSourceService.rankMap()]]);
      let request = state.candidateRequest;
      if (request?.flow !== flow || request.signature !== signature) {
        request = { flow, signature, result: Candidates.load(spec) };
        state.candidateRequest = request;
      }
      const documents = await request.result;
      if (!this.#current(manager, state, view)) return;
      const settings = NativeFeatChoiceGuard.settings();
      const eligible = [];
      let skipped = 0;
      for (const doc of documents) {
        try {
          if (Candidates.eligible(doc, flow, spec, settings)) eligible.push(doc);
        } catch { skipped++; } // A broken custom Item cannot invalidate all packs.
      }
      view.eligible = eligible;
      view.skipped = skipped;
      if (eligible.length && (spec.category === "feat" || (spec.kind === "choice" && eligible.every(doc=>doc.system.type?.value === "feat")))) {
        view.filters = mountFeatFilters(flow, view.grid, eligible, () => {
          if (this.#current(manager, state, view)) this.#render(view);
        });
      }
      this.#render(view);
      // The native flow sets its height before the async index resolves.
      manager.setPosition?.();
      restoreView(state);
      if (skipped && !request.warned) {
        request.warned = true;
        console.warn(`dnd5e-character-builder | Skipped ${skipped} items with unreadable prerequisites in ${flow.advancement.name}.`);
      }
    } catch (error) {
      if (!this.#current(manager, state, view)) return;
      for (const row of view.hidden) row.classList.remove("cb-native-mirror");
      view.search.hidden = true;
      status.textContent = t("CB.NativeAdvancementChoiceGrid.CouldNotLoadInlineChoicesUse");
      const request = state.candidateRequest;
      if (!request?.warned) {
        if (request) request.warned = true;
        console.warn("dnd5e-character-builder | Native choice grid unavailable. The browser remains active.", error);
      }
    }
  }

  static #markExtraRows(step, flow) {
    // 6.1.2 adds an unchecked spare for repeatable choices, but its dropped
    // template renders the spare with another Remove action. The value map
    // counts actual grants even after reaching capacity (no Browse button).
    const selected = flow.selected;
    if (!selected?.size) return;
    const seen = new Map();
    for (const row of step.querySelectorAll(".item-list.current-level > li[data-uuid]")) {
      const uuid = row.dataset.uuid;
      if (!selected.has(uuid) || !row.querySelector('[data-action="deleteItem"]')) continue;
      const count = (seen.get(uuid) ?? 0) + 1;
      seen.set(uuid, count);
      row.classList.toggle("cb-native-repeat-placeholder", count > selected.get(uuid));
    }
  }

  static #excludeNativeRows(view, items) {
    const { flow, step } = view;
    if (view.spec.kind !== "choice") return items;
    const preferred = new Map(items.map(item => [key(item), item.uuid]));
    const present = new Set();
    const selected = flow.selected;
    for (const row of step.querySelectorAll(".item-list.current-level > li[data-uuid]")) {
      if (row.hidden || row.style.display === "none") continue;
      const uuid = row.dataset.uuid;
      const doc = flow.pool?.find(it => it.uuid === uuid || it.flags?.dnd5e?.sourceId === uuid);
      const toggle = row.querySelector("dnd5e-checkbox");
      // Dropped and selected rows stay removable even if the source or priority changes.
      if (!doc || !toggle || toggle.checked) continue;
      const winner = preferred.get(key(doc));
      const filtered = view.filters && (!view.filters.accepts(doc) || !normalized(doc.name).includes(normalized(view.search.value)));
      if ((filtered || (winner && winner !== uuid)) && !selected.has(uuid)) {
        view.hidden.push(row);
        row.classList.add("cb-native-mirror");
      } else if (!toggle.disabled) present.add(uuid);
    }
    return items.filter(doc => !present.has(doc.uuid));
  }

  static search(state, field) {
    const view = state.candidates;
    if (field !== view?.search) return;
    state.candidateQuery = field.value;
    if (view.eligible) this.#render(view);
  }

  static #render(view) {
    const { eligible, grid, status, search } = view;
    const query = normalized(search.value);
    for (const row of view.hidden) row.classList.remove("cb-native-mirror");
    view.hidden.length = 0;
    // Resolve a mirror only among the eligible documents that match this view.
    const candidates = eligible.filter(doc => (!view.filters || view.filters.accepts(doc))
      && normalized(doc.name).includes(query));
    const preferred = NativeSourceSelectionService.prioritize(candidates);
    const visible = view.items = this.#excludeNativeRows(view, preferred).map(doc => ({
      uuid: doc.uuid, name: String(doc.name), img: doc.img, source: ContentSourceService.labelForDocument(doc)
    })).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
    const cards = document.createDocumentFragment();
    for (const item of visible) {
      const card = document.createElement("div");
      card.className = "cb-native-candidate-card";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "cb-native-candidate-select";
      toggle.dataset.cbCandidateSelect = item.uuid;
      toggle.title = t("CB.NativeAdvancementChoiceGrid.Select", { itemName: item.name });
      toggle.setAttribute("aria-label", toggle.title);
      const checkbox = document.createElement("span");
      checkbox.className = "cb-native-square";
      checkbox.setAttribute("aria-hidden", "true");
      toggle.append(checkbox);
      const details = document.createElement("button");
      details.type = "button";
      details.className = "cb-native-candidate-details";
      details.dataset.cbCandidateDetails = item.uuid;
      details.title = t("CB.NativeAdvancementChoiceGrid.View", { itemName: item.name });
      const img = document.createElement("img");
      img.src = item.img || "icons/svg/item-bag.svg";
      img.alt = "";
      img.loading = "lazy";
      const label = document.createElement("span");
      const title = document.createElement("strong");
      title.textContent = item.name;
      const source = document.createElement("small");
      source.textContent = item.source;
      label.append(title, source);
      details.append(img, label);
      card.append(toggle, details);
      cards.append(card);
    }
    grid.replaceChildren(cards);
    search.hidden = !eligible.length && !query;
    status.textContent = (visible.length ? t("CB.NativeAdvancementChoiceGrid.AvailableHere", { visibleCount: visible.length })
      : preferred.length ? t("CB.NativeAdvancementChoiceGrid.SeeChoicesAbove") : eligible.length ? t("CB.NativeAdvancementChoiceGrid.NoMatchingChoices") : t("CB.NativeAdvancementChoiceGrid.NoAdditionalChoices"))
      + (view.skipped ? ` ${t("CB.NativeAdvancementChoiceGrid.SomeItemsCouldNotBeChecked")}` : "");
  }

  static async onClick(manager, state, target) {
    const button = target.closest("[data-cb-candidate-select], [data-cb-candidate-details]");
    const view = state.candidates;
    if (!view || !button || button.disabled || state.transition || !this.#current(manager, state, view)) return;
    const uuid = button.dataset.cbCandidateSelect ?? button.dataset.cbCandidateDetails;
    if (!view.items?.some(item => item.uuid === uuid)) return;
    if (button.dataset.cbCandidateDetails) {
      try { (await fromUuid(uuid))?.sheet?.render(true); }
      catch (error) { console.warn("dnd5e-character-builder | Cannot open item details.", error); }
      return;
    }
    const { flow, spec } = view;
    const a = flow.advancement;
    state.transition = true;
    try {
      const item = await fromUuid(uuid);
      if (!this.#current(manager, state, view)) return;
      if (!view.items.some(row => row.uuid === uuid) || (view.filters && item && !view.filters.accepts(item))) return;
      const current = Candidates.describe(flow);
      if (!current || JSON.stringify([current, [...ContentSourceService.rankMap()]]) !== state.candidateRequest?.signature
        || !Candidates.eligible(item, flow, current, NativeFeatChoiceGuard.settings(), { showMessage: true })) {
        ui.notifications.warn(t("CB.NativeAdvancementChoiceGrid.ThisChoiceIsNoLongerAvailable"));
        this.reset(state);
        this.sync(manager, view.step, state);
        return;
      }
      if (spec.kind === "choice") {
        if (flow.counts.full) return;
        await a.apply(flow.level, { selected: [uuid] });
      } else if (spec.kind === "subclass") {
        if (a.value.uuid) return;
        await a.apply(flow.level, { uuid });
      } else {
        if (a.value.type === "asi" || flow.feat?.item || state.tab !== "feats") return;
        await a.apply(flow.level, { type: "feat", uuid, retainedItems: flow.retainedData?.retainedItems });
      }
      if (manager.step?.flow === flow && state.candidates === view) await flow.render();
    } catch (error) {
      console.warn("dnd5e-character-builder | Native choice action failed.", error);
      ui.notifications.error(t("CB.NativeAdvancementChoiceGrid.UnableToCompleteThisChoiceCheck"));
    } finally { state.transition = false; }
  }
}
