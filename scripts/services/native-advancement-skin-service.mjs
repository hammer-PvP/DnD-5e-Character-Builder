import { rememberView,restoreView,masteryTools } from "./advancement-view.mjs";
import { showChoiceInstruction } from "./native-choice-instructions.mjs";
import { MODULE_ID } from "../constants.mjs";
import { NativeAdvancementTraitCards } from "./native-advancement-trait-cards.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { NativeSourceSelectionService } from "./native-source-selection-service.mjs";
import { NativeAdvancementChoiceGridService } from "./native-advancement-choice-grid-service.mjs";
import { t } from "../utils/i18n.mjs";
/**
 * Presentation-only adapter for D&D5e AdvancementManager instances opened by
 * Character Builder. Source DataModels, form submission, item grants, feat
 * browser, navigation and validation remain wholly native.
 *
 * Never install global hooks on D&D5e or change a source document. Our native
 * modal guard calls sync only for a manager owned by an active CB transaction.
 */
export class NativeAdvancementSkinService {
  static #states = new WeakMap();

  static sync(manager) {
    const root = manager?.element;
    if (!(root instanceof HTMLElement) || !root.isConnected) return;
    let state = this.#states.get(manager);
    if (!state) {
      state = { root: null, step: null, tab: "asi", query: "", cleanup: null };
      this.#states.set(manager, state);
    }
    if (state.root !== root) {
      state.cleanup?.();
      // Capture only our own controls. Native flows submit on change, so even
      // an unnamed search box must never bubble a change or submit on Enter.
      const onClick = event => {
        rememberView(state,event);
        if (this.isBusy(manager) && event.target.closest?.(".step, nav.flexrow")) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        if (event.target.closest?.('.step [data-action="browse"]')) NativeSourceSelectionService.beginBrowse(manager);
        void this.#onClick(manager, state, event);
      };
      const onInput = event => this.#onInput(manager, state, event);
      const onSearchKey = event => {
        if (event.key === "Enter" && event.target.matches?.("[data-cb-candidate-search], [data-cb-native-choice-search]")) {
          event.preventDefault();
          event.stopPropagation();
        }
      };
      const settingHook = Hooks.on("updateSetting", setting => {
        if (!["dnd5e.packSourceConfiguration", MODULE_ID + ".settings"].includes(setting?.key)) return;
        if (state.transition) return;
        if (state.flow?.advancement?.configuration?.allowDrops === false && Array.isArray(state.flow.pool)) {
          NativeSourceSelectionService.filterPool(state.flow,manager);
        }
        if (!state.candidates) return;
        NativeAdvancementChoiceGridService.reset(state);
        this.sync(manager);
      });
      root.addEventListener("click", onClick, true);
      root.addEventListener("input", onInput, true);
      root.addEventListener("change", onInput, true);
      root.addEventListener("keydown", onSearchKey, true);
      state.cleanup = () => {
        NativeAdvancementChoiceGridService.reset(state);
        Hooks.off("updateSetting", settingHook);
        root.removeEventListener("click", onClick, true);
        root.removeEventListener("input", onInput, true);
        root.removeEventListener("change", onInput, true);
        root.removeEventListener("keydown", onSearchKey, true);
      };
      state.root = root;
    }

    root.classList.add("cb-native-advancement-skin");
    const step = root.querySelector(".step");
    if (!step) return;
    this.#installHeader(root, manager, step);
    const current = manager?.step;
    const flow = current?.flow;
    if (flow !== state.flow || current !== state.step) {
      NativeAdvancementChoiceGridService.reset(state);
      state.view = state.mastery = null;
      state.step = current;
      state.flow = flow;
      state.tab = flow?.advancement?.value?.type === "feat" ? "feats" : "asi";
      state.query = "";
      state.candidateQuery = "";
    }

    // A manager can advance before the previous child form leaves the DOM.
    const child = flow?.element instanceof HTMLElement ? flow.element : flow?.element?.[0];
    if (!flow?.advancement || !child || !step.contains(child)) return;
    const form = step.querySelector(".standard-form");
    if (form && flow.advancement.allowFeat && !flow.advancement.isEpicBoon) this.#installASI(form, state);
    showChoiceInstruction(step, flow, state.tab);
    NativeAdvancementTraitCards.sync(step, flow);
    masteryTools(step,flow,state);
    const lists = [...step.querySelectorAll(".items-section .item-list")];
    const itemChoices = lists.flatMap(list => [...list.querySelectorAll(":scope > li.item[data-uuid]")]);
    if (itemChoices.length) {
      step.classList.add("cb-native-grid-step");
      this.#installSearch(step, itemChoices, state);
    }
    NativeAdvancementChoiceGridService.sync(manager, step, state);
    this.#installSkip(root, step, manager);
    this.#labelNavigation(root);
    if (!state.candidates || state.candidates.eligible) restoreView(state);
  }

  static #installHeader(root, manager, step) {
    const shell = step.parentElement;
    if (!shell) return;
    let heading = [...shell.children].find(child => child.classList?.contains("cb-native-advancement-header"));
    if (!heading) {
      heading = document.createElement("header");
      heading.className = "cb-native-advancement-header";
      const title = document.createElement("div");
      title.className = "cb-native-advancement-heading";
      const name = document.createElement("strong");
      name.dataset.cbNativeStepName = "";
      title.append(name);
      const counter = document.createElement("span");
      counter.className = "cb-native-advancement-step-counter";
      heading.append(title, counter);
      step.before(heading);
    }
    const flow = manager.step?.flow;
    const nativeTitle = step.querySelector('[data-application-part="header"] > h3');
    const name = String(flow?.advancement?.name || nativeTitle?.textContent?.trim() || t("CB.Common.CharacterProgression"));
    nativeTitle?.classList.toggle("cb-native-repeated-heading", !nativeTitle.childElementCount
      && name === nativeTitle.textContent.trim());
    const title = heading.querySelector("[data-cb-native-step-name]");
    if (title && title.textContent !== name) title.textContent = name;
    const visibleSteps = (manager.steps ?? []).filter(item => !item.automatic);
    const index = visibleSteps.indexOf(manager.step);
    const counter = heading.querySelector(".cb-native-advancement-step-counter");
    const label = index >= 0 && visibleSteps.length ? t("CB.NativeAdvancementSkin.StepOf", { index: index + 1, visibleStepsCount: visibleSteps.length }) : t("CB.NativeAdvancementSkin.NativeDD5eChoice");
    // The v6 manager already includes the current step in its window subtitle.
    if (counter) counter.hidden = !!manager.step?.flow?.item?.name && index >= 0 && !!manager.subtitle;
    if (counter && counter.textContent !== label) counter.textContent = label;
  }

  static isBusy(manager) {
    return Boolean(this.#states.get(manager)?.transition) || NativeSourceSelectionService.isBrowsing(manager);
  }

  static release(manager) {
    const state = this.#states.get(manager);
    state?.cleanup?.();
    this.#states.delete(manager);
  }

  static #installASI(form, state) {
    const feat = form.querySelector(":scope > .feat-section");
    if (!feat) return;
    const nativeASI = feat.querySelector('[name="asi-selected"]')?.closest(".pill-lg");
    const nativeScores = form.querySelector(":scope > ul.ability-scores");
    // A feat-only Advancement (such as Epic Boon) must not fabricate ASI.
    if (!nativeASI && !nativeScores) return;

    const policy = NativeFeatChoiceGuard.settings();
    const value = state.flow.advancement.value.type;
    if (value === "feat") state.tab = "feats";
    else if (value === "asi") state.tab = "asi";
    else if (!policy.enableAbilityScoreImprovement && policy.enableFeats) state.tab = "feats";
    else if (!policy.enableFeats) state.tab = "asi";
    let tabs = form.querySelector(":scope > .cb-native-asi-tabs");
    if (!tabs) {
      tabs = document.createElement("nav");
      tabs.className = "cb-native-asi-tabs";
      tabs.setAttribute("aria-label", t("CB.NativeAdvancementSkin.AbilityScoreImprovementChoices"));
      for (const [id, label] of [["asi", t("CB.Common.AbilityScores")], ["feats", t("CB.NativeAdvancementSkin.Feats")]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "cb-native-asi-tab";
        button.dataset.cbAsiTab = id;
        const allowed = id === "asi" ? policy.enableAbilityScoreImprovement : policy.enableFeats;
        if (!allowed) {
          button.disabled = true;
          button.title = t("CB.NativeAdvancementSkin.DisabledByTheGM");
        }
        button.textContent = label;
        tabs.append(button);
      }
      form.prepend(tabs);
    }
    let asiPanel = form.querySelector(":scope > .cb-native-asi-panel[data-cb-asi-panel='asi']");
    if (!asiPanel) {
      asiPanel = document.createElement("section");
      asiPanel.className = "cb-native-asi-panel";
      asiPanel.dataset.cbAsiPanel = "asi";
      tabs.after(asiPanel);
    }
    let featPanel = form.querySelector(":scope > .cb-native-asi-panel[data-cb-asi-panel='feats']");
    if (!featPanel) {
      featPanel = document.createElement("section");
      featPanel.className = "cb-native-asi-panel";
      featPanel.dataset.cbAsiPanel = "feats";
      asiPanel.after(featPanel);
    }

    // Move *existing* native controls within the same form so FormData,
    // DataModels, and the native _handleForm handler remain authoritative.
    if (nativeASI) asiPanel.append(nativeASI);
    if (nativeScores) asiPanel.append(nativeScores);
    if (feat.parentElement !== featPanel) featPanel.append(feat);

    // In the 2024 rules the D&D5e score controls only appear after the native
    // ASI feat has been selected. The same native checkbox stays available.
    if (!asiPanel.querySelector("ul.ability-scores")) {
      let hint = asiPanel.querySelector(".cb-native-asi-hint");
      if (!hint) {
        hint = document.createElement("p");
        hint.className = "cb-native-asi-hint";
        hint.textContent = t("CB.NativeAdvancementSkin.SelectAbilityScoreImprovementToDistribute");
        asiPanel.append(hint);
      }
    }
    if (!featPanel.querySelector(".cb-native-feat-source-hint")) {
      const hint = document.createElement("p");
      hint.className = "cb-native-feat-source-hint";
      hint.textContent = t("CB.NativeAdvancementSkin.SelectAFeatWithTheSquare");
      featPanel.prepend(hint);
    }
    this.#applyTab(form, state.tab);
  }

  static #applyTab(form, tab) {
    const selected = tab === "feats" ? "feats" : "asi";
    for (const button of form.querySelectorAll(":scope > .cb-native-asi-tabs [data-cb-asi-tab]")) {
      const active = button.dataset.cbAsiTab === selected;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    for (const panel of form.querySelectorAll(":scope > .cb-native-asi-panel")) {
      panel.hidden = panel.dataset.cbAsiPanel !== selected;
    }
  }

  static #installSearch(step, items, state) {
    const config = state.flow.advancement.configuration;
    if (items.length < 9 && !(config.type === "feat" && !config.allowDrops && items.length > 1)) return;
    const firstSection = step.querySelector(".items-section");
    const container = firstSection?.parentElement ?? step;
    let search = [...container.children].find(child => child.classList?.contains("cb-native-choice-search"));
    if (!search) {
      search = document.createElement("label");
      search.className = "cb-native-choice-search";
      search.textContent = t("CB.NativeAdvancementSkin.SearchChoices");
      const input = document.createElement("input");
      input.type = "search";
      input.dataset.cbNativeChoiceSearch = "true";
      input.placeholder = t("CB.NativeAdvancementSkin.FilterByName");
      search.append(input);
      firstSection?.before(search);
    }
    const field = search.querySelector("input");
    if (field && field !== document.activeElement && field.value !== state.query) field.value = state.query;
    this.#filterItems(step, state.query);
  }

  static #filterItems(step, query) {
    const value = String(query ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (const section of step.querySelectorAll(".items-section")) {
      let visible = 0;
      for (const row of section.querySelectorAll(".item-list > li.item[data-uuid]")) {
        const title = String(row.querySelector(".item-name")?.textContent ?? row.textContent ?? "")
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        // Do not unhide native source-filtered items: native Content Sources
        // may have already marked them hidden or display:none.
        if (!row.hasAttribute("data-cb-native-search-original-hidden")) {
          row.dataset.cbNativeSearchOriginalHidden = (row.hidden || row.style.display === "none") ? "true" : "false";
        }
        const selected = row.querySelector("dnd5e-checkbox")?.checked
          || row.querySelector('[data-action="deleteItem"], input[type="hidden"][name], input[type="radio"]:checked');
        const show = row.dataset.cbNativeSearchOriginalHidden !== "true" && (selected || title.includes(value));
        row.classList.toggle("cb-native-search-hidden", !show);
        if (show) visible++;
      }
      section.classList.toggle("cb-native-search-empty", visible === 0 && Boolean(value));
    }
  }

  static #canSkip(step, manager) {
    // Only an explicitly optional native ItemGrant can be omitted. This is a
    // source-level decision, not a guess based on unchecked DOM controls.
    const advancement = manager?.step?.flow?.advancement;
    if (advancement?.constructor?.name !== 'ItemGrantAdvancement') return false;
    const config = advancement.configuration;
    if (!config?.items?.length || !(config.optional || config.items.every(item => item.optional))) return false;
    if (config.spell?.ability?.size > 1) return false;
    if (Object.keys(advancement.value?.added ?? {}).length) return false;
    const rows = [...step.querySelectorAll('.items-section .item-list > li.item[data-uuid]')];
    return rows.length > 0 && rows.every(row => row.querySelector('dnd5e-checkbox')
      && !row.querySelector('input[type="hidden"][name]'));
  }

  static #installSkip(root, step, manager) {
    const nav = root.querySelector(':scope .window-content nav.flexrow')
      ?? [...root.querySelectorAll('nav.flexrow')].find(row => row.querySelector('[data-action="next"], [data-action="complete"]'));
    if (!nav) return;
    let button = nav.querySelector('[data-cb-advancement-skip]');
    if (!this.#canSkip(step, manager)) { button?.remove(); return; }
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'cb-native-skip';
      button.dataset.cbAdvancementSkip = 'true';
      button.textContent = t("CB.NativeAdvancementSkin.SkipOptionalGrants");
      nav.querySelector('[data-action="next"], [data-action="complete"]')?.before(button);
    }
  }

  static #labelNavigation(root) {
    for (const button of root.querySelectorAll('nav [data-action="next"], nav [data-action="complete"]')) {
      const action = button.dataset.action;
      const label = action === 'next' ? t("CB.NativeAdvancementSkin.Continue") : t("CB.NativeAdvancementSkin.ConfirmChoice");
      if (button.dataset.cbNativeRelabeled === `${action}:${label}`) continue;
      // The original button and its action remain native; replace all text
      // nodes once to avoid "Continue >> Continue" on some localization builds.
      const icon = button.querySelector('i');
      button.replaceChildren(...(icon ? [icon] : []), document.createTextNode(label));
      button.dataset.cbNativeRelabeled = `${action}:${label}`;
    }
  }

  static async #onClick(manager, state, event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('[data-cb-candidate-select], [data-cb-candidate-details]')) {
      event.preventDefault();
      event.stopPropagation();
      await NativeAdvancementChoiceGridService.onClick(manager, state, target);
      return;
    }
    const trait = target.closest('[data-cb-trait-select]');
    if (trait && !trait.classList.contains("cb-mastery-selected")) {
      event.preventDefault();
      event.stopPropagation();
      NativeAdvancementTraitCards.choose(trait);
      return;
    }
    const tabButton = target.closest('[data-cb-asi-tab]');
    if (tabButton) {
      event.preventDefault();
      event.stopPropagation();
      const tab = tabButton.dataset.cbAsiTab === "feats" ? "feats" : "asi";
      const flow = manager.step?.flow;
      const a = flow?.advancement;
      if (state.transition || tabButton.disabled || flow !== state.flow || !a?.allowFeat || a.isEpicBoon) return;
      if (state.tab === tab && !(tab === "feats" && a.value.type === "asi")) return;
      state.transition = true;
      try {
        // apply({type}) alone does not undo the previous allocation in 6.1.2.
        // Reverse on the draft first. The new native render owns the checkbox.
        if ((tab === "feats" && a.value.type === "asi") || (tab === "asi" && a.value.type === "feat")) {
          await a.reverse(flow.level);
        }
        if (manager.step?.flow !== flow || !state.root.isConnected) return;
        if (tab === "asi" && a.value.type !== "asi") await a.apply(flow.level, { type: "asi" });
        state.tab = tab;
        if (manager.step?.flow === flow && state.root.isConnected) {
          await flow.render();
          if (this.#states.get(manager) === state && manager.step?.flow === flow) {
            this.sync(manager);
            const form = manager.element.querySelector(".step .standard-form");
            if (form) this.#applyTab(form, state.tab);
          }
        }
      } catch (error) {
        console.error("dnd5e-character-builder | Native ASI/Feat switch failed", error);
        ui.notifications.error(t("CB.NativeAdvancementSkin.CouldNotChangeASIOrFeat"));
        if (manager.step?.flow === flow && state.root.isConnected) await flow.render();
      } finally { state.transition = false; }
      return;
    }
    const skip = target.closest('[data-cb-advancement-skip]');
    if (skip) {
      event.preventDefault();
      event.stopPropagation();
      const step = manager.element?.querySelector('.step');
      if (!step || !this.#canSkip(step,manager)) return;
      const next = manager.element.querySelector('nav [data-action="next"], nav [data-action="complete"]');
      if (next && !next.disabled) next.click();
      return;
    }
    const left = target.closest('.items-section .item-controls');
    if (left && !target.closest('dnd5e-checkbox, input, button, label, a')) {
      const original = left.querySelector("dnd5e-checkbox:not([disabled]), input[type='radio']:not([disabled])");
      if (original) { event.preventDefault(); original.click(); }
    }
  }

  static #onInput(manager, state, event) {
    if (event.target?.matches?.("[data-cb-candidate-search], [data-cb-native-choice-search]")) {
      event.stopPropagation();
      if (event.type !== "input") return;
      if (event.target.matches("[data-cb-candidate-search]")) {
        NativeAdvancementChoiceGridService.search(state, event.target);
        return;
      }
      state.query = event.target.value;
      const step = manager.element?.querySelector(".step");
      if (step) this.#filterItems(step, state.query);
      return;
    }
    if (event.target?.closest?.(".item-list")) {
      // The native flow may update in place rather than re-render.
      queueMicrotask(() => {
        const step = manager.element?.querySelector(".step");
        if (step && state.flow === manager.step?.flow) {
          this.#installSkip(manager.element, step, manager);
          showChoiceInstruction(step, state.flow, state.tab);
        }
      });
    }
  }
}
