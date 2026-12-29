import { t, tn } from "../utils/i18n.mjs";

const nouns = {
  skills: "Skill", skill: "Skill", languages: "Language", language: "Language",
  tools: "Tool", tool: "Tool", weapon: "Weapon", armor: "Armor", saves: "Save"
};
const subtypes = { eldritchInvocation: "Invocation", invocation: "Invocation", fightingStyle: "FightingStyle", origin: "OriginFeat", maneuver: "Maneuver" };
const PREFIX = "CB.ChoiceInstructions";

/** `[sentence, number, status]`. The sentence keeps `{count}`, so that the number can be drawn in bold. */
function summary(flow, tab) {
  const a = flow.advancement, config = a.configuration, value = a.value ?? {};
  const type = a.type ?? a.constructor.typeName ?? a.constructor.name.replace(/Advancement$/, "");
  const pick = (n, count, noun, frame = "Choose") => {
    if (!Number.isInteger(n) || n <= 0) return null;
    const status = Number.isInteger(count) ? t(`${PREFIX}.${frame === "Assign" ? "Assigned" : "Selected"}`, { count, total: n }) : "";
    return [t(`${PREFIX}.${frame}`, { count: "{count}", noun: tn(`${PREFIX}.Noun.${noun}`, n) }), n, status];
  };
  const gain = (n, noun, status) => [t(`${PREFIX}.Gain`, { count: "{count}", noun: tn(`${PREFIX}.Noun.${noun}`, n) }), n, t(`${PREFIX}.${status}`)];
  if (type === "Trait" && Array.isArray(config.choices)) {
    const grants = new Set(config.grants ?? []);
    const pools = new Set(config.choices.flatMap(c => Array.from(c.pool ?? [], key => key.split(":")[0])));
    const group = pools.size === 1 ? [...pools][0] : config.type;
    const n = config.choices.reduce((total, choice) => total + Number(choice.count), 0);
    const count = Array.from(value.chosen ?? []).filter(k => !grants.has(k)).length;
    if (!n && grants.size) return gain(grants.size, "Proficiency", "Automatic");
    return pick(n, count, config.mode === "mastery" ? "WeaponMastery" : (nouns[group] ?? "Option"),
      config.mode === "expertise" ? "ChooseExpertise" : "Choose");
  }
  if (type === "Size") return pick(1, value.size ? 1 : 0, "Size");
  if (type === "Subclass") return pick(1, value.uuid ? 1 : 0, "Subclass");
  if (type === "AbilityScoreImprovement") {
    if (a.allowFeat && value.type !== "asi" && (a.isEpicBoon || tab === "feats")) return pick(1, flow.feat?.item ? 1 : 0, "Feat");
    return pick(flow.points?.total, flow.points?.assigned, "AbilityPoint", "Assign");
  }
  if (type === "ItemChoice") {
    const counts = flow.counts;
    const noun = subtypes[config.restriction?.subtype]
      ?? (config.type === "spell" ? "Spell" : config.restriction?.type === "feat" ? "Feat" : "Option");
    return pick(counts?.max, counts?.current, noun, config.optional ? "ChooseOptional" : "Choose");
  }
  if (type === "ItemGrant" && config.items?.length) {
    const optional = config.optional ? config.items.length : config.items.filter(i => i.optional).length;
    if (optional) return pick(optional, null, "AdditionalItem", "ChooseOptional");
    return gain(config.items.length, "Item", "AutomaticGrant");
  }
  return null;
}

export function showChoiceInstruction(step, flow, tab) {
  const header = step.querySelector(".cb-native-instruction");
  const data = summary(flow, tab);
  if (!data) { header?.remove(); return; }
  if (header?.dataset.signature === JSON.stringify(data)) return;
  const line = header ?? document.createElement("div");
  line.className = "cb-native-instruction";
  line.setAttribute("role", "status");
  const [sentence, n, status] = data;
  const amount = document.createElement("strong");
  amount.textContent = n;
  const progress = document.createElement("span");
  progress.textContent = status;
  const text = document.createElement("div");
  const [before, after = ""] = sentence.split("{count}");
  text.append(before, amount, after);
  line.replaceChildren(text, progress);
  line.dataset.signature = JSON.stringify(data);
  if (!header) step.prepend(line);
}
