import { assignPlaces } from "./icon-picker.mjs";
import { t } from "./i18n.mjs";
import { systemText } from "./system-text.mjs";

/** Turns the questions of a background, species or class into the groups of the Features screens. */
const SUMMARY_LENGTH = 230;
const STAGE_ROOT = Object.freeze({ get background() { return t("CB.CreationChoiceView.Proficiencies"); }, species: null, get class() { return t("CB.CreationChoiceView.Proficiencies"); } });
const TRAIT_ORDER = ["saves", "skills", "tool", "languages", "armor", "weapon"];

/** First sentences of a rules text, without markup. The full text opens in its own window. */
export function plainSummary(html, limit = SUMMARY_LENGTH) {
  const text = String(html ?? "")
    .replace(/<(h[1-6]|table|figure|figcaption|aside)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    // Enrichers: keep the label of a link, and the readable part of a reference.
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1").replace(/@\w+\[[^\]]*\](?!\{)/g, "")
    .replace(/&(?:amp;)?Reference\[([^\]=]+?)(?:\s+apply=\w+)?\](?:\{([^}]*)\})?/gi, (match, key, label) => label ?? key)
    .replace(/\[\[[^\]]*\]\](?:\{([^}]*)\})?/g, "$1")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&(?:rsquo|lsquo|#39|apos);/g, "'").replace(/&quot;|&[lr]dquo;/g, "\"")
    .replace(/\s+/g, " ").replace(/ ([.,;:])/g, "$1").trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "));
  return sentence > limit / 2 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

async function describe(uuid) {
  const document = uuid ? await fromUuid(uuid) : null;
  return document ? { uuid, name: document.name, img: document.img, text: plainSummary(document.system?.description?.value) } : null;
}

function groupOptions(options, selected, own) {
  const groups = new Map();
  for (const option of options) {
    const taken = !option.reason && option.value !== own && selected.includes(option.value);
    const rows = groups.get(option.group ?? "") ?? groups.set(option.group ?? "", []).get(option.group ?? "");
    rows.push({ ...option, selected: option.value === own, disabled: Boolean(option.reason) || taken,
      label: option.reason || option.note ? `${option.label} — ${option.reason || option.note}` : option.label });
  }
  return [...groups].map(([label, items]) => ({ label, items }));
}

export async function choiceField(question) {
  const labels = new Map(question.options.map(option => [option.value, option.label]));
  const places = assignPlaces(question.places ?? question.selected, question.count, question.selected);
  // A skill or a tool has a picture in D&D5e. What has none shows the feature that asks.
  const picture = question.owners.at(-1)?.img ?? "";
  const selects = Array.from({ length: question.count }, (_, index) => ({ index,
    label: question.count > 1 ? `${question.title} ${index + 1}` : question.title,
    options: groupOptions(question.options.map(option => ({ ...option, img: option.img || picture })), question.selected, places[index]) }));
  const details = question.kind === "item"
    ? (await Promise.all(question.selected.map(value => describe(question.options.find(option => option.value === value)?.uuid)))).filter(Boolean) : [];
  return { key: question.key, title: question.title, hint: plainSummary(question.hint, 160), count: question.count, optional: question.optional,
    chosen: question.selected.length, complete: question.complete, error: question.error, native: question.kind === "native",
    selects, details, summary: question.selected.map(value => labels.get(value)).filter(Boolean).join(", ") };
}

/**
 * `questions` may come from two readings: the source itself and the first character level.
 * Without a `kind`, as in Level Up, every root names its own group.
 */
export async function choiceGroups(kind, questions, rootName) {
  const map = new Map();
  const roots = questions.filter(question => question.owners.length === 1);
  for (const question of questions) {
    const [root, feature] = question.owners;
    // A chosen feat or feature stays with the question that offered it.
    const parent = feature && roots.find(row => row.kind === "item" && feature.via === (row.origin ?? row.key).split("/").slice(0, -2).join("/") + "/");
    const holder = question.owners.length === 1 ? (question.kind === "item" ? question : null) : parent;
    const id = holder ? holder.key : feature ? `${feature.via}${feature.uuid}` : `${question.origin ? root.type : root.uuid ?? kind}/own`;
    if (!map.has(id)) map.set(id, { id, holder, feature: holder ? null : feature, img: holder ? root.img : (feature ?? root).img,
      title: holder ? holder.title : feature?.name ?? (question.origin ? null : STAGE_ROOT[kind ?? root.type])
        ?? t("CB.CreationChoiceView.Traits", { rootName: (question.origin ? null : rootName) ?? root.name }), questions: [] });
    map.get(id).questions.push(question);
  }
  return Promise.all([...map.values()].map(async group => {
    const fields = await Promise.all(group.questions.map(choiceField));
    // Questions that only exist because of an answer above them.
    const below = question => group.holder ? question !== group.holder : question.owners.length > 2;
    // A lineage that only asks for its spellcasting ability shows it on the same line.
    const inline = group.questions.some(below) && group.questions.filter(below).every(question => question.kind === "ability");
    const nested = index => !inline && below(group.questions[index]);
    const total = group.questions.reduce((sum, question) => sum + (question.optional ? 0 : question.count), 0);
    const done = group.questions.reduce((sum, question) => sum + (question.optional ? 0 : question.selected.length), 0);
    const details = group.feature ? await describe(group.feature.uuid) : null;
    // The group already shows this text.
    for (const row of fields) if (details?.text && row.hint && details.text.startsWith(row.hint.replace(/…$/, ""))) row.hint = "";
    // A list is half of the width, and a question with its own text or with more lists uses a whole line.
    for (const row of fields) {
      row.span = row.hint || row.optional || row.count > 1 ? 6 : 3;
      if (inline && fields.length > 1) row.span = row === fields[0] && fields.length === 2 ? 4 : 2;
      row.columns = row.span === 6 ? Math.min(Math.max(row.count, 2), 3) : Math.floor(row.span / 2);
    }
    const from = group.questions.find((question, index) => nested(index))?.owners.at(-1);
    const detailsOf = inside => fields.filter((row, index) => nested(index) === inside).flatMap(row => row.details);
    return { id: group.id, title: group.title, img: group.img, uuid: details?.uuid ?? null, text: details?.text ?? "",
      fields: fields.filter((row, index) => !nested(index)), nested: fields.filter((row, index) => nested(index)),
      details: detailsOf(false), nestedDetails: detailsOf(true),
      nestedTitle: from?.name ?? "", nestedImg: from?.img ?? "",
      total, done, complete: group.questions.every(question => question.complete), native: fields.some(row => row.native),
      summary: fields.map(row => row.summary).filter(Boolean).join(" · ") || t("CB.CreationChoiceView.NothingChosenYet") };
  }));
}

export function traitRows(traits) {
  const { Trait } = globalThis.dnd5e.documents;
  const byType = new Map();
  for (const { keys, mode } of traits) for (const key of keys) {
    const type = mode === "mastery" ? "mastery" : key.split(":")[0];
    const labels = byType.get(type) ?? byType.set(type, new Set()).get(type);
    labels.add(systemText(Trait.keyLabel(key)) || key);
  }
  const order = type => (TRAIT_ORDER.indexOf(type) + 1) || TRAIT_ORDER.length + 1;
  return [...byType].sort(([left], [right]) => order(left) - order(right)).map(([type, labels]) => ({
    label: type === "mastery" ? t("CB.Common.WeaponMastery") : systemText(Trait.traitLabel(type)) || type, text: [...labels].join(", ") }));
}

/** One column of a Features screen: what the player chooses, and what arrives without a choice. */
export async function choiceColumn(reading, { extra = null, img = null, name = null } = {}) {
  if (!reading) return null;
  const mine = question => question.key.startsWith(`${reading.kind}:`);
  const questions = [...reading.questions, ...(reading.firstLevel?.questions ?? []), ...(extra?.questions ?? [])]
    .filter(question => question.kind !== "asi" || reading.kind !== "background").filter(mine);
  const rootName = name ?? reading.root?.name ?? "";
  const list = await choiceGroups(reading.kind, questions, rootName);
  const chosen = new Set(questions.filter(question => question.kind === "item").flatMap(question => question.selected));
  const items = [...reading.items, ...(reading.firstLevel?.items ?? [])].filter(item => item.owners[0].type === reading.root?.type);
  const titles = new Set(list.map(group => group.id));
  const gives = await Promise.all(items.filter(item => !chosen.has(item.uuid) && item.owners.length === 2
    && !titles.has(`${item.owners.at(-1).via}${item.uuid}`)).map(async item => ({ ...await describe(item.uuid), name: item.name, img: item.img })));
  return { kind: reading.kind, name: rootName, img: img ?? reading.root?.img ?? "", groups: list, gives,
    traits: traitRows([...reading.traits, ...(reading.firstLevel?.traits ?? [])].filter(row => row.owners[0].type === reading.root?.type)),
    left: list.reduce((sum, group) => sum + group.total - group.done, 0), complete: list.every(group => group.complete) };
}

/** The tiles on the ability screen: what the selected background brings. */
export function backgroundTiles(reading) {
  if (!reading) return [];
  const picks = reading.questions.filter(question => question.owners.length === 1 && question.kind !== "asi");
  return [
    ...traitRows(reading.traits.filter(row => row.owners.length === 1)).map(row => ({ icon: "fa-circle-check", ...row })),
    ...reading.items.filter(item => item.owners.length === 2).map(item => ({ img: item.img, label: item.name, text: t("CB.CreationChoiceView.GrantedByThisBackground"), uuid: item.uuid })),
    ...picks.map(question => ({ icon: "fa-hand-pointer", label: question.count > 1 ? `${question.count} × ${question.title}` : question.title, text: t("CB.CreationChoiceView.YouChooseInOriginFeatures") }))
  ];
}
