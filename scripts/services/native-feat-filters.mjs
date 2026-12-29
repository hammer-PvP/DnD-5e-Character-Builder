import { ContentSourceService as Sources } from "./content-source-service.mjs";
import { t } from "../utils/i18n.mjs";

const abilities = ["str", "dex", "con", "int", "wis", "cha"];
const categories = { get origin() { return t("CB.NativeFeatFilters.Origin"); }, get general() { return t("CB.NativeFeatFilters.General"); }, get fightingStyle() { return t("CB.NativeFeatFilters.FightingStyle"); },
  get fightingstyle() { return t("CB.NativeFeatFilters.FightingStyle"); }, get epicBoon() { return t("CB.Common.EpicBoon"); }, get epicboon() { return t("CB.Common.EpicBoon"); }, get boon() { return t("CB.Common.EpicBoon"); }, get other() { return t("CB.NativeFeatFilters.Other"); } };
const states = new WeakMap();
const packId = doc => Sources.packCollection(doc) || "world";
const category = doc => doc.system?.type?.subtype || "other";
const rows = data => !data ? [] : typeof data.values === "function" ? [...data.values()] : Object.values(data);

// A fixed bonus still counts if its ability is locked against further increases.
// Descriptions and translated feat names are not evidence of an ASI.
export function featAbilities(doc) {
  const options = new Set();
  for (const step of rows(doc.system?.advancement)) {
    if ((step.type ?? step.constructor?.typeName) !== "AbilityScoreImprovement") continue;
    const c = step.configuration ?? {};
    const locked = new Set(rows(c.locked));
    for (const key of abilities) {
      if (Number(c.fixed?.[key]) > 0 || (Number(c.points) > 0 && !locked.has(key))) options.add(key);
    }
  }
  return options;
}

export function featMatches(doc, state) {
  if (state.hidden.has(packId(doc)) || state.excluded.has(category(doc))) return false;
  if (!(state.any || state.scores.size)) return true;
  const possible = featAbilities(doc);
  if (!possible.size && state.any) return false;
  let include = false, matched = false;
  for (const [key, value] of state.scores) {
    if (value < 0 && possible.has(key)) return false;
    if (value > 0) {
      include = true;
      matched ||= possible.has(key);
    }
  }
  return !include || matched;
}

const element = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};

/** Local to this advancement. No named fields, submit events, or writes to
 * world settings. Source filters are evaluated before mirror selection. */
export function mountFeatFilters(flow, anchor, docs, refresh) {
  const state = states.get(flow) ?? { hidden: new Set(), excluded: new Set(), any: false, scores: new Map() };
  states.set(flow, state);
  const panel = element("details", null, "cb-feat-filters");
  const title = element("summary");
  panel.append(title);
  panel.open = !!state.open;
  panel.addEventListener("toggle", () => { state.open = panel.open; });
  const body = element("div", null, "cb-filter-body");
  panel.append(body);
  const redraw = [];
  const update = () => {
    const count = state.hidden.size + state.excluded.size + Number(state.any) + state.scores.size;
    title.textContent = count ? t("CB.NativeFeatFilters.FeatFiltersActive", { count }) : t("CB.NativeFeatFilters.FeatFilters");
    for (const draw of redraw) draw();
  };
  const group = label => {
    const group = element("div", null, "cb-filter-group");
    group.append(element("strong", label));
    body.append(group);
    return group;
  };
  const button = (group, label, action) => {
    const node = element("button", label);
    node.type = "button";
    node.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      action();
      update();
      refresh();
    });
    group.append(node);
    return node;
  };
  const check = (group, label, toggle, checked) => {
    const node = button(group, label, toggle);
    node.setAttribute("role", "checkbox");
    redraw.push(() => node.setAttribute("aria-checked", String(checked())));
    return node;
  };
  const sources = group(t("CB.NativeFeatFilters.Compendiums"));
  const packs = [...new Set(docs.map(packId))].sort();
  button(sources, t("CB.Common.All"), () => state.hidden.clear());
  button(sources, t("CB.Common.Clear"), () => { state.hidden = new Set(packs); });
  const options = element("div", null, "cb-filter-packs");
  body.append(options);
  const toggle = (set, key) => set.has(key) ? set.delete(key) : set.add(key);
  for (const id of packs) {
    const pack = game.packs.get(id);
    const info = pack && Sources.describePack(pack);
    const label = info ? [...new Set([info.label, info.packLabel])].join(" · ") : id;
    const node = check(options, label, () => toggle(state.hidden, id), () => !state.hidden.has(id));
    node.dataset.cbPack = node.title = id;
  }
  const types = group(t("CB.NativeFeatFilters.Category"));
  for (const key of [...new Set(docs.map(category))].sort()) {
    const label = categories[key] ?? CONFIG.DND5E?.featureTypes?.feat?.subtypes?.[key]?.label ?? key;
    check(types, label, () => toggle(state.excluded, key), () => !state.excluded.has(key)).dataset.cbCategory = key;
  }
  const scores = group(t("CB.NativeFeatFilters.AbilityIncreases"));
  check(scores, t("CB.NativeFeatFilters.AnyASI"), () => { state.any = !state.any; }, () => state.any).dataset.cbAnyAsi = "";
  for (const key of abilities) {
    const node = button(scores, "", () => {
      const previous = state.scores.get(key);
      if (previous === -1) state.scores.delete(key);
      else state.scores.set(key, previous ? -1 : 1);
    });
    node.dataset.cbScore = key;
    redraw.push(() => {
      const mode = state.scores.get(key) ?? 0;
      node.dataset.mode = String(mode);
      node.textContent = (mode > 0 ? "+ " : mode < 0 ? "− " : "") + key.toUpperCase();
      node.title = t(mode > 0 ? "CB.FeatFilter.Included" : mode < 0 ? "CB.FeatFilter.Excluded" : "CB.FeatFilter.Neutral", { ability: key.toUpperCase() });
      node.setAttribute("aria-label", node.title);
    });
  }
  const end = group(t("CB.NativeFeatFilters.MatchAnyAbilityAAbilityAlways"));
  button(end, t("CB.NativeFeatFilters.ResetFilters"), () => {
    state.hidden.clear();
    state.excluded.clear();
    state.scores.clear();
    state.any = false;
  });
  update();
  anchor.before(panel);
  return { panel, accepts: doc => featMatches(doc, state) };
}
