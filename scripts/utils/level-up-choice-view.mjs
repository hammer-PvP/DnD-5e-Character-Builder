import { choiceField, choiceGroups, traitRows } from "./creation-choice-view.mjs";

/** Long lists with their text beside them. Every other question is a dropdown, a stepper or two cards. */
const isBrowser = question => question.kind === "item" && ["subclass", "feat"].includes(question.itemType) && question.owners.length === 1;
const left = questions => questions.filter(question => !question.complete).length;

function listGroups(question, previewed) {
  const groups = new Map();
  for (const option of question.options) {
    const label = option.group || "";
    (groups.get(label) ?? groups.set(label, []).get(label)).push({ value: option.value, name: option.label, img: option.img,
      selected: question.selected.includes(option.value), blocked: Boolean(option.reason), previewed: option.value === previewed,
      detail: option.reason || option.requirements || "", recommended: option.recommended });
  }
  return [...groups].map(([label, items]) => ({ label, items }));
}

/** One row per ability, with + and − only where the answer can still change. */
export function abilityRows(question) {
  const spent = question.selected.length;
  return question.options.map(option => {
    const added = question.selected.filter(value => value === option.value).length;
    const fixed = Number(question.fixed?.[option.value] ?? 0);
    const final = option.current + fixed + added;
    return { key: option.value, label: option.label, current: option.current, added, total: fixed + added, final, reason: option.reason,
      canAdd: !option.reason && spent < question.count && added < question.cap && final < question.maximum[option.value], canRemove: added > 0 };
  }).filter(row => !row.reason || row.reason !== "Not offered here");
}

function abilityBlock(question) {
  return { key: question.key, title: question.title === question.owners[0].name ? "Ability Score Improvement" : `${question.title} — Ability Score`,
    left: question.count - question.selected.length, count: question.count, complete: question.complete, rows: abilityRows(question) };
}

/** Class Progression: what the player decides, and what the level brings on its own. */
export async function progressionView(reading, registry, previews = new Map()) {
  const { questions } = reading;
  const browsers = await Promise.all(questions.filter(isBrowser).map(async question => {
    const [selected] = question.selected;
    const value = previews.get(question.key) ?? selected ?? null;
    const option = question.options.find(row => row.value === value) ?? null;
    return { key: question.key, title: question.itemType === "subclass" ? "Subclass" : question.title, itemType: question.itemType,
      groups: listGroups(question, value), complete: question.complete, error: question.error,
      selectedName: question.options.find(row => row.value === selected)?.label ?? "",
      option: option && { ...option, chosen: option.value === selected },
      preview: option?.uuid ? { ...await registry.enrichDocument(option.uuid), advancements: [] } : null };
  }));
  const abilities = questions.filter(question => question.kind === "asi").map(abilityBlock);
  const decisions = questions.filter(question => question.kind === "decision").map(question => ({ key: question.key, title: question.title,
    hint: question.hint, complete: question.complete,
    options: question.options.map(option => ({ ...option, selected: question.selected.includes(option.value) })) }));
  const fields = await Promise.all(questions.filter(question => !isBrowser(question) && !["asi", "decision"].includes(question.kind)).map(choiceField));
  const chosen = new Set(questions.filter(question => question.kind === "item").flatMap(question => question.selected));
  const gives = reading.items.filter(item => !chosen.has(item.uuid)).map(item => ({ uuid: item.uuid, name: item.name, img: item.img,
    text: item.type === "spell" ? `${item.owners.at(-2).name} — Spell` : item.owners.at(-2).name }));
  const open = left(questions);
  return { browsers, abilities, decisions, fields, gives, traits: traitRows(reading.traits), later: reading.laterCount, left: open, complete: !open,
    empty: !questions.length };
}

/** Spells & Features, first part: the groups of everything else that the level asks. */
export async function featuresView(reading) {
  const groups = await choiceGroups(null, reading.questions);
  const open = left(reading.questions);
  return { groups, traits: traitRows(reading.traits), left: open, complete: !open };
}
