const labels = {
  skills: "skill", skill: "skill", languages: "language", language: "language",
  tools: "tool proficiency", tool: "tool proficiency", weapon: "weapon proficiency",
  armor: "armor proficiency", saves: "saving throw"
};
function summary(flow, tab) {
  const a = flow.advancement, config = a.configuration, value = a.value ?? {};
  const type = a.type ?? a.constructor.typeName ?? a.constructor.name.replace(/Advancement$/, "");
  const pick = (n, count, noun, {verb = "Choose", suffix = "", optional = false} = {}) => {
    if (!Number.isInteger(n) || n <= 0) return null;
    const plural = n === 1 ? noun : noun.endsWith("y") ? noun.slice(0,-1) + "ies" : noun + "s";
    const status = Number.isInteger(count) ? count + " / " + n + (verb === "Assign" ? " assigned" : " selected") : "";
    return [optional ? "Optional · " + verb + " up to" : verb, n, plural + suffix, status];
  };
  if (type === "Trait" && Array.isArray(config.choices)) {
    const grants = new Set(config.grants ?? []);
    const pools = new Set(config.choices.flatMap(c => Array.from(c.pool ?? [], key => key.split(":")[0])));
    const group = pools.size === 1 ? [...pools][0] : config.type;
    const n = config.choices.reduce((total, choice) => total + Number(choice.count), 0);
    const count = Array.from(value.chosen ?? []).filter(k => !grants.has(k)).length;
    if (!n && grants.size) return ["You gain", grants.size, grants.size === 1 ? "proficiency" : "proficiencies", "Automatic"];
    return pick(n, count, config.mode === "mastery" ? "weapon mastery" : (labels[group] ?? "option"),
      {suffix: config.mode === "expertise" ? " for Expertise" : ""});
  }
  if (type === "Size") return pick(1, value.size ? 1 : 0, "size");
  if (type === "Subclass") return pick(1, value.uuid ? 1 : 0, "subclass");
  if (type === "AbilityScoreImprovement") {
    if (a.allowFeat && value.type !== "asi" && (a.isEpicBoon || tab === "feats")) return pick(1, flow.feat?.item ? 1 : 0, "feat");
    return pick(flow.points?.total, flow.points?.assigned, "ability point", {verb:"Assign"});
  }
  if (type === "ItemChoice") {
    const counts = flow.counts;
    const sub = config.restriction?.subtype;
    let noun = {eldritchInvocation:"invocation", invocation:"invocation", fightingStyle:"fighting style",
      origin:"Origin feat", maneuver:"maneuver"}[sub];
    noun ??= config.type === "spell" ? "spell" : config.restriction?.type === "feat" ? "feat" : "option";
    return pick(counts?.max, counts?.current, noun, {optional:!!config.optional});
  }
  if (type === "ItemGrant" && config.items?.length) {
    const optional = config.optional ? config.items.length : config.items.filter(i => i.optional).length;
    if (optional) return pick(optional, null, "additional item", {optional:true});
    return ["You gain", config.items.length, config.items.length === 1 ? "item" : "items", "Automatic grant"];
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
  const [verb, n, noun, status] = data;
  const amount = document.createElement("strong");
  amount.textContent = n;
  const progress = document.createElement("span");
  progress.textContent = status;
  const text = document.createElement("div");
  text.append(verb + " ", amount, " " + noun);
  line.replaceChildren(text, progress);
  line.dataset.signature = JSON.stringify(data);
  if (!header) step.prepend(line);
}
