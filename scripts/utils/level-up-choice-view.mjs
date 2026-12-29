import { reasonTag } from "./block-reason.mjs";
import { SourceResolver } from "../services/source-resolver.mjs";
import { advancementName } from "./advancement-utils.mjs";
import { choiceField, choiceGroups, traitRows } from "./creation-choice-view.mjs";
import { t } from "./i18n.mjs";
import { advancementTypeText, systemText } from "./system-text.mjs";

/** Long lists with their text beside them. Every other question is a dropdown, a stepper or two cards. */
const isBrowser = question => question.kind === "item" && ["subclass", "feat"].includes(question.itemType) && question.owners.length === 1;
const left = questions => questions.filter(question => !question.complete).length;

function listGroups(question, previewed) {
  const groups = new Map();
  for (const option of question.options) {
    const label = option.group || "";
    (groups.get(label) ?? groups.set(label, []).get(label)).push({ value: option.value, name: option.label, img: option.img,
      selected: question.selected.includes(option.value), blocked: Boolean(option.reason), previewed: option.value === previewed,
      reason: option.reason, detail: option.reason ? reasonTag(option.reason) : option.requirements || "", recommended: option.recommended });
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
    return { key: option.value, label: option.label, current: option.current, added, total: fixed + added, final, reason: option.reason, notOffered: Boolean(option.notOffered),
      canAdd: !option.reason && spent < question.count && added < question.cap && final < question.maximum[option.value], canRemove: added > 0 };
  }).filter(row => !row.notOffered);
}

function abilityBlock(question) {
  return { key: question.key, title: question.title === question.owners[0].name ? t("CB.Common.AbilityScoreImprovement") : t("CB.LevelUpChoiceView.AbilityScore", { title: question.title }),
    left: question.count - question.selected.length, count: question.count, complete: question.complete, rows: abilityRows(question) };
}

/** What a subclass brings at the class levels that are still ahead. */
async function laterLevels(document, level) {
  const rows = new Map();
  for (const advancement of Object.values(document?.toObject().system?.advancement ?? {})) {
    if (Number(advancement.level) > level) (rows.get(advancement.level) ?? rows.set(advancement.level, []).get(advancement.level)).push(advancement);
  }
  return Promise.all([...rows].sort(([left], [right]) => left - right).map(async ([at, list]) => ({ level: at,
    entries: await Promise.all(list.map(async advancement => ({ title: systemText(advancementName(advancement) || advancementTypeText(advancement.type)),
      items: (await Promise.all(Object.values(advancement.type === "ItemGrant" ? advancement.configuration?.items ?? {} : {}).map(async row => {
        const item = await SourceResolver.linkedDocument(String(row?.uuid ?? row), document).catch(() => null);
        return item && { uuid: item.uuid, name: item.name, img: item.img };
      }))).filter(Boolean) }))) })));
}

/** Class Progression: what the player decides, and what the level brings on its own. */
export async function progressionView(reading, registry, previews = new Map(), level = 0) {
  const { questions } = reading;
  const browsers = await Promise.all(questions.filter(isBrowser).map(async question => {
    const [selected] = question.selected;
    const value = previews.get(question.key) ?? selected ?? null;
    const option = question.options.find(row => row.value === value) ?? null;
    const preview = option?.uuid ? { ...await registry.enrichDocument(option.uuid), advancements: [] } : null;
    return { key: question.key, title: question.itemType === "subclass" ? t("CB.Common.Subclass") : question.title, img: question.owners.at(-1).img, itemType: question.itemType,
      groups: listGroups(question, value), complete: question.complete, error: question.error,
      selectedName: question.options.find(row => row.value === selected)?.label ?? "",
      option: option && { ...option, chosen: option.value === selected },
      preview, later: question.itemType === "subclass" && preview ? await laterLevels(preview.document, level) : [] };
  }));
  const abilities = questions.filter(question => question.kind === "asi").map(abilityBlock);
  const decisions = questions.filter(question => question.kind === "decision").map(question => ({ key: question.key, title: question.title, img: question.owners.at(-1).img,
    hint: question.hint, complete: question.complete,
    options: question.options.map(option => ({ ...option, selected: question.selected.includes(option.value) })) }));
  const fields = await Promise.all(questions.filter(question => !question.beside && !isBrowser(question) && !["asi", "decision"].includes(question.kind)).map(choiceField));
  // What the chosen feat asks stays with the feat.
  const asks = (await choiceGroups(null, questions.filter(question => question.beside && question.kind !== "asi")))
    .map(group => ({ name: group.title, img: group.img, groups: [group] }));
  const chosen = new Set(questions.filter(question => question.kind === "item").flatMap(question => question.selected));
  const gives = reading.items.filter(item => !chosen.has(item.uuid)).map(item => ({ uuid: item.uuid, name: item.name, img: item.img,
    text: item.type === "spell" ? t("CB.LevelUpChoiceView.Spell", { name: item.owners.at(-2).name }) : item.owners.at(-2).name }));
  // One list has everything of the level beside it. When there is nothing, the screen says so.
  const quiet = browsers.length === 1 && browsers[0].preview && ![abilities, fields, asks, gives, browsers[0].later].some(list => list.length);
  const open = left(questions);
  return { quiet, browsers, abilities, decisions, fields, asks, gives, traits: traitRows(reading.traits), screens: reading.screens, left: open, complete: !open,
    empty: !questions.length, level, classImg: questions[0]?.owners[0].img };
}

/** The questions that D&D5e asks on Class Features or on Spells, in groups. */
export async function pendingView(questions) {
  const groups = await choiceGroups(null, questions);
  return { groups, left: left(questions), complete: !left(questions) };
}

/** What one Invocation asks, below the place where it is chosen. */
export async function invocationAsks(questions, root) {
  const own = questions.filter(question => question.key.startsWith(root));
  return own.length ? { name: own[0].owners[0].name, img: own[0].owners[0].img, groups: await choiceGroups(null, own) } : null;
}
