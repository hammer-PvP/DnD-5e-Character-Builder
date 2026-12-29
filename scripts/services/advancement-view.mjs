import { mundaneStock } from "./starting-shop-catalog.mjs";
import { t } from "../utils/i18n.mjs";

const scrollRegions = [".step",".cb-native-trait-choices",".cb-native-candidates-grid",".item-list"];
const targets = "[data-cb-trait-select],[data-cb-candidate-select],li[data-uuid],li[data-key]";
const key = el=>el?.dataset.cbTraitSelect || el?.dataset.cbCandidateSelect || el?.dataset.uuid || el?.dataset.key;
export function rememberView(state,event) {
  const row = event.target.closest?.(targets);
  if (!row || !row.closest(".step")) return;
  const saved = [];
  for (const selector of scrollRegions) {
    const box = row.closest(selector);
    if (!box) continue;
    const top = box.getBoundingClientRect().top;
    const anchors = [...box.querySelectorAll(targets)].filter(el=>el.offsetHeight && el.getBoundingClientRect().bottom>top)
      .slice(0,5).map(el=>[key(el),el.getBoundingClientRect().top-top]);
    saved.push({selector,anchors,y:box.scrollTop});
  }
  state.view={saved,focus:key(row),row};
}

export function restoreView(state) {
  const view = state.view;
  if (!view || view.row.isConnected) return;
  const root = state.root;
  const candidates = [...root.querySelectorAll(targets)].filter(el=>el.offsetHeight);
  if (!candidates.length) return;
  const focus = candidates.find(el=>key(el)===view.focus);
  if (focus && !root.contains(document.activeElement)) focus.focus({preventScroll:true});
  for (const {selector,anchors,y} of [...view.saved].reverse()) {
    const box = root.querySelector(selector);
    if (!box) continue;
    box.scrollTop=y;
    for (const [id,offset] of anchors) {
      const anchor=candidates.find(el=>key(el)===id && box.contains(el));
      if (!anchor) continue;
      box.scrollTop+=anchor.getBoundingClientRect().top-box.getBoundingClientRect().top-offset;
      break;
    }
  }
  state.view=null;
}

/** Preserve native card geometry when its selected option moves into the
 * native removal list. The normal and selected cards have identical three-
 * column children: checkbox, icon and label. */
function masteryCardContent(card, {label,icon}, selected=false) {
  const mark=document.createElement("span");
  mark.className=selected?"cb-native-square checked":"cb-native-square";
  mark.setAttribute("aria-hidden","true");
  mark.textContent=selected?"✓":"";
  const artwork=icon?.cloneNode(true)??document.createElement("i");
  artwork.classList.add("cb-native-trait-icon");
  if (!icon) artwork.classList.add("fa-solid","fa-dice-d20");
  artwork.setAttribute("aria-hidden","true");
  const title=document.createElement("span");
  title.className="cb-native-trait-label";
  title.textContent=label;
  card.append(mark,artwork,title);
}

function weaponTags(value) {
  const [,category,id] = value.split(":");
  const slug=String(id ?? "").replace(/^(hand|heavy|light)(crossbow|hammer)$/,"$1-$2").replace("warpick","war-pick");
  const stock=mundaneStock({type:"weapon",system:{identifier:slug}});
  const tags=new Set(stock?.categoryIds.flatMap(c=>c.split("-")) ?? []);
  if (category==="sim") tags.add("simple");
  if (category==="mar") tags.add("martial");
  return tags;
}
export function masteryTools(step,flow,state) {
  if (flow.advancement.configuration?.mode!=="mastery") return;
  let grid=step.querySelector(".cb-native-trait-choices");
  // The native form drops its select when all choices are taken. Keep the
  // selected cards removable through the original removeTrait controls.
  if (!grid && state.mastery?.order.size && step.querySelector("li[data-key] [data-action=removeTrait]")) {
    grid=document.createElement("div");
    grid.className="cb-native-trait-choices";
    step.querySelector("li[data-key]").closest(".items-section")?.before(grid);
    for (const [id,known] of state.mastery.order) {
      if ([...step.querySelectorAll("li[data-key]")].some(el=>key(el)===id)) continue;
      const card=document.createElement("button");
      card.type="button";card.disabled=true;card.className="cb-native-trait-choice";
      card.dataset.cbTraitSelect=id;
      masteryCardContent(card,known);
      grid.append(card);
    }
  }
  const existing=step.querySelector(".cb-mastery-tools");
  if (!grid) {existing?.remove(); return;}
  if (existing?.nextElementSibling===grid) return;
  existing?.remove();
  const prefs=state.mastery ??= {query:"",filters:new Set(),order:new Map()};
  const tools=document.createElement("div");
  tools.className="cb-mastery-tools";
  const search=document.createElement("input");
  search.type="search";
  search.placeholder=t("CB.AdvancementView.SearchWeapons");
  search.setAttribute("aria-label",t("CB.Common.SearchWeapons"));
  search.value=prefs.query;
  const count=document.createElement("small");
  count.setAttribute("role","status");
  tools.append(search);
  const cards=[...grid.querySelectorAll("[data-cb-trait-select]")];
  // Keep a place for the chosen weapon until the native flow is complete.
  for (const card of cards) {
    const id=key(card);
    if (!prefs.order.has(id)) prefs.order.set(id,{
      index:prefs.order.size,
      label:card.lastElementChild?.textContent ?? card.textContent,
      icon:card.querySelector(".cb-native-trait-icon")?.cloneNode(true)
    });
    card.style.order=prefs.order.get(id).index;
  }
  for (const row of step.querySelectorAll("li[data-key]")) {
    const id=key(row), known=prefs.order.get(id);
    const remove=row.querySelector('[data-action="removeTrait"]');
    if (!known || !remove || cards.some(c=>key(c)===id)) continue;
    const card=document.createElement("button");
    card.type="button";
    card.className="cb-native-trait-choice cb-mastery-selected";
    card.setAttribute("aria-pressed","true");
    card.dataset.cbTraitSelect=id;
    card.style.order=known.index;
    masteryCardContent(card,known,true);
    card.addEventListener("click",()=>remove.click());
    grid.append(card);
    cards.push(card);
  }
  const refresh=()=>{
    let visible=0;
    for (const card of cards) {
      const tags=weaponTags(key(card));
      const match=group=>!group.some(k=>prefs.filters.has(k)) || group.some(k=>prefs.filters.has(k)&&tags.has(k));
      card.hidden=!card.textContent.toLowerCase().includes(prefs.query.trim().toLowerCase())
        || !match(["melee","ranged"]) || !match(["simple","martial"]);
      if (!card.hidden) visible++;
    }
    count.textContent=t("CB.WeaponFilter.Shown",{visible,total:cards.length});
    for (const b of tools.querySelectorAll("[data-category]")) b.setAttribute("aria-pressed",String(prefs.filters.has(b.dataset.category)));
  };
  for (const [category,label] of [["melee",t("CB.WeaponFilter.Melee")],["ranged",t("CB.WeaponFilter.Ranged")],
    ["simple",t("CB.WeaponFilter.Simple")],["martial",t("CB.WeaponFilter.Martial")],["",t("CB.WeaponFilter.Clear")]]) {
    const button=document.createElement("button");
    button.type="button";button.textContent=label;
    if (category) button.dataset.category=category;
    button.onclick=()=>{
      if (!category) {prefs.filters.clear();prefs.query=search.value="";}
      else if (!prefs.filters.delete(category)) prefs.filters.add(category);
      refresh();
    };
    tools.append(button);
  }
  tools.append(count);
  search.oninput=event=>{event.stopPropagation();prefs.query=search.value;refresh();};
  search.onchange=event=>event.stopPropagation();
  search.onkeydown=event=>{if(event.key==="Enter"){event.preventDefault();event.stopPropagation();}};
  grid.before(tools);
  grid.classList.add("cb-mastery-grid");
  refresh();
}
