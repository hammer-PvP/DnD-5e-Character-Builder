import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

const { captureForm, formSource, restoreForm } = await import("../scripts/utils/level-up-form.mjs");
const { LevelUpStageService, isSpellQuestion } = await import("../scripts/services/level-up-stage-service.mjs");
const { InvocationChoiceService } = await import("../scripts/services/invocation-choice-service.mjs");
const { LevelUpAdvancementService } = await import("../scripts/services/level-up-advancement-service.mjs");
const { choiceGroups } = await import("../scripts/utils/creation-choice-view.mjs");
const { bindLevelUpSearch } = await import("../scripts/utils/level-up-search.mjs");

/* ---------------- What is marked survives every render ---------------- */

const box = (name, value, checked = false, disabled = false) => ({ name, value, type: "checkbox", checked, disabled });
function list(name, values, value = "", blocked = []) {
  return { name, type: "select-one", value, disabled: false, options: ["", ...values].map(entry => ({ value: entry })),
    get selectedOptions() { return [{ value: this.value, disabled: blocked.includes(this.value) }]; } };
}
const screen = controls => ({ querySelectorAll: () => controls });

test("the marks of both screens come back after a render, and only what is still offered stays", () => {
  const form = captureForm(screen([box("levelUp.wildShapeForms", "Otter", true), box("levelUp.wildShapeForms", "Heron"), box("levelUp.spells", "tide", true),
    list("levelUp.land", ["marsh", "dune"], "dune"), list("levelUp.replaceSpell.add", ["gale"], "gale", ["gale"]), box("somewhere.else", "x", true)]));
  assert.deepEqual([...form], [["levelUp.wildShapeForms", ["Otter"]], ["levelUp.spells", ["tide"]], ["levelUp.land", ["dune"]], ["levelUp.replaceSpell.add", []]]);

  const next = [box("levelUp.wildShapeForms", "Otter"), box("levelUp.wildShapeForms", "Heron", true), box("levelUp.spells", "gale"),
    list("levelUp.land", ["marsh"], "marsh"), box("levelUp.cantrips", "spark", true)];
  restoreForm(screen(next), form);
  assert.deepEqual(next.map(control => control.checked ?? control.value), [true, false, false, "", true]);
});

test("the rules read the kept marks as they read the form of the window", () => {
  // Beast forms go to the same code that writes them on the sheet, in the same order.
  const source = formSource(new Map([["levelUp.wildShapeForms", ["Otter", "Heron"]], ["levelUp.land", ["dune"]]]));
  assert.deepEqual(source.getAll("levelUp.wildShapeForms"), ["Otter", "Heron"]);
  assert.equal(source.get("levelUp.land"), "dune");
  assert.deepEqual([source.get("levelUp.none"), source.getAll("levelUp.none")], [null, []]);
  assert.deepEqual([formSource(null).get("x"), formSource(null).getAll("x")], [null, []]);
});

/* ---------------- Which screens a level has ---------------- */

const quiet = () => ({ sourceFeats: {}, metamagic: {}, invocations: { count: 0, replacement: {} }, savant: {}, preparation: {}, replacement: {}, pactOfTheTome: {},
  nativeChoices: { sections: [], otherSwaps: [] },
  features: { optionSections: [], wildShape: { count: 0 }, land: {}, spellSections: [], targetSpellSections: [], replacementSections: [] } });
const screensOf = change => { const rules = quiet(); change(rules); const { features, spells } = LevelUpStageService.views(rules); return [features, spells]; };

test("a level shows Class Features and Spells only when it has something for them", () => {
  assert.deepEqual(screensOf(() => {}), [false, false]);
  assert.deepEqual(screensOf(rules => { rules.features.wildShape.count = 2; }), [true, false]);
  assert.deepEqual(screensOf(rules => { rules.features.land.required = true; }), [true, false]);
  assert.deepEqual(screensOf(rules => { rules.invocations.count = 1; }), [true, false]);
  assert.deepEqual(screensOf(rules => { rules.cantripCount = 1; }), [false, true]);
  const rows = rules => { rules.nativeChoices = { sections: [{ key: "a", spell: false }], otherSwaps: [{ id: "b", spell: true }] }; };
  assert.deepEqual(screensOf(rows), [true, true]);
  const rules = quiet(); rows(rules);
  const { native } = LevelUpStageService.views(rules);
  assert.deepEqual([native.features.sections.length, native.spells.sections.length, native.features.otherSwaps.length, native.spells.otherSwaps.length], [1, 0, 0, 1]);
});

test("spells and their ability are asked on Spells, everything else on Class Features", () => {
  assert.deepEqual([{ kind: "ability" }, { kind: "item", itemType: "spell" }, { kind: "item", itemType: "feat" }, { kind: "trait" }].map(isSpellQuestion), [true, true, false, false]);
});

test("Spells names what the level brought, without choices and hidden copies", () => {
  const gift = (id, extra = {}, flags = {}) => item({ id, type: "spell", system: { level: 1, prepared: 2, uses: { max: "1" }, ...extra }, flags: { dnd5e: { advancementOrigin: "f.a", ...flags } } });
  const draft = actor([gift("Old"), gift("Tide"), gift("Copy", {}, { cachedFor: "x" }), gift("Picked", {}, { sourceId: "uuid.picked" }), item({ id: "Learned", type: "spell", system: { level: 1 } })]);
  assert.deepEqual(LevelUpStageService.gainedSpells(draft, { items: [{ _id: "Old" }] }, new Set(["uuid.picked"])).map(row => row.name), ["Tide"]);
  assert.match(LevelUpStageService.gainedSpells(draft, { items: [] })[1].text, /Always Prepared · 1 free use/);
});

/* ---------------- Going back ---------------- */

test("going back before anything was applied only changes the screen", async () => {
  const state = { step: "choices", screen: "spells", featuresApplied: false, spellsRecorded: false, choiceForm: [["levelUp.spells", ["tide"]]] };
  const draft = Object.assign(actor([], { [MODULE_ID]: { isLevelUpDraft: true, levelUpState: state } }), {
    updates: [], async update(data) { this.updates.push(data); }, async setFlag(scope, key, value) { this.flags[scope][key] = value; } });
  await LevelUpAdvancementService.reopen(draft, "features");
  const after = JSON.stringify([draft.updates, draft.flags]);
  assert.match(after, /"screen":"features"/);
  assert.match(after, /tide/);
});

test("the same Invocation taken twice keeps separate answers", () => {
  assert.notEqual(InvocationChoiceService.root("0", "Compendium.x.Item.lesson"), InvocationChoiceService.root("1", "Compendium.x.Item.lesson"));
  assert.equal(InvocationChoiceService.asks({ system: { advancement: { a: {} } } }), true);
  assert.equal(InvocationChoiceService.asks({ system: { advancement: {} } }), false);
});

/* ---------------- Ability beside the lineage, and filters ---------------- */

test("a lineage shows its spellcasting ability on its own line of choices", async () => {
  globalThis.fromUuid = async uuid => ({ uuid, name: uuid, img: "", system: { description: { value: "" } } });
  const [folk, line, reed] = [{ type: "race", name: "Marshfolk" }, { type: "feat", name: "Marsh Line", uuid: "line", via: "s/" }, { type: "feat", name: "Reed", uuid: "reed", via: "s/line/" }];
  const ask = (key, kind, title, owners) => ({ key, kind, title, owners, hint: "", count: 1, optional: false, options: [{ value: "a", label: "A" }], selected: [], complete: false });
  const lineage = ask("k1", "item", "Lineage", [folk, line]);
  const [plain] = await choiceGroups("species", [lineage, ask("k2", "ability", "Spellcasting Ability", [folk, line, reed])]);
  assert.deepEqual([plain.fields.map(row => row.title), plain.nested.length], [["Lineage", "Spellcasting Ability"], 0]);
  const [mixed] = await choiceGroups("species", [lineage, ask("k2", "ability", "Spellcasting Ability", [folk, line, reed]), ask("k3", "item", "Cantrip", [folk, line, reed])]);
  assert.deepEqual([mixed.fields.length, mixed.nested.length], [1, 2]);
});

test("a spell list can be filtered by level and by school, and keeps the filter", () => {
  CONFIG.DND5E.spellSchools = { evo: { label: "Evocation" }, abj: { label: "Abjuration" } };
  const control = () => ({ value: "", options: [], hidden: true, on: {}, append(option) { this.options.push(option); }, ownerDocument: { createElement: () => ({ dataset: {} }) }, addEventListener(name, call) { this.on[name] = call; } });
  const build = memory => {
    const [input, level, school, status] = [control(), control(), control(), { textContent: "" }];
    const cards = [["Spark", 0, "evo"], ["Tide", 1, "abj"], ["Gale", 1, "evo"]].map(([choiceName, at, of]) => ({ hidden: false, dataset: { choiceName, level: String(at), school: of } }));
    const found = { "[data-choice-search]": input, "[data-choice-level]": level, "[data-choice-school]": school, ".cb-choice-search [role=status]": status, h3: { textContent: "Learn" } };
    const panel = { querySelector: query => found[query] ?? null, querySelectorAll: query => query === "[data-choice-name]" ? cards : [], closest: () => null };
    bindLevelUpSearch({ querySelectorAll: () => [panel] }, memory);
    return { input, level, school, shown: () => cards.filter(card => !card.hidden).map(card => card.dataset.choiceName) };
  };
  const memory = new Map();
  const first = build(memory);
  assert.deepEqual([first.level.options.map(row => row.textContent), first.school.options.map(row => row.textContent), first.level.hidden], [["Cantrips", "Level 1"], ["Abjuration", "Evocation"], false]);
  first.level.value = "1"; first.level.on.change();
  assert.deepEqual(first.shown(), ["Tide", "Gale"]);
  first.school.value = "evo"; first.school.on.change();
  assert.deepEqual(first.shown(), ["Gale"]);
  assert.deepEqual(build(memory).shown(), ["Gale"]);
});

test("the menu names Class Features when a level only offers the swap of an Invocation or a Metamagic option", () => {
  const own = (identifier, items, level = 3) => {
    const cls = item({ id: "cls", type: "class", name: "C", system: { identifier, levels: level, spellcasting: { progression: "none" }, advancement: {} } });
    return LevelUpStageService.upcoming(actor([cls, ...items]), cls, level, [], new Set()).features;
  };
  const option = subtype => item({ id: "opt", type: "feat", name: "Opt", system: { identifier: "opt", type: { value: "class", subtype } } });
  assert.deepEqual([own("sorcerer", [option("metamagic")]), own("warlock", [option("eldritchInvocation")]), own("warlock", []), own("lancer", [option("metamagic")])], [true, true, false, false]);
});

test("a weapon that a feature gives is not a repeated choice, and a chosen one still is", async () => {
  const { NativeAdvancementSupportService } = await import("../scripts/services/native-advancement-support-service.mjs");
  const check = record => {
    const fist = (id, flags) => item({ id, type: "weapon", name: "Bare Fist", system: { identifier: "bare-fist" }, flags });
    const dance = item({ id: "dance", type: "feat", name: "Reed Dance", system: { identifier: "reed-dance", type: { value: "class" }, advancement: { give: { _id: "give", ...record } } } });
    const draft = actor([dance, fist("common"), fist("own", { dnd5e: { advancementOrigin: "dance.give", sourceId: "uuid.fist" } })]);
    return NativeAdvancementSupportService.validate(draft, { state: {}, beforeItemIds: new Set(["dance", "common"]) });
  };
  assert.deepEqual((await check({ type: "ItemGrant", configuration: { items: [], optional: false } })).addedItemIds, ["own"]);
  await assert.rejects(check({ type: "ItemChoice", configuration: { choices: {} } }), /Bare Fist/);
});

/* ---------------- One spellcasting ability for a whole lineage ---------------- */

test("a lineage that names its ability only at a later level is asked with the species, and all its spells follow", async () => {
  const { CreationChoiceService, CreationChoiceSession } = await import("../scripts/services/creation-choice-service.mjs");
  CONFIG.DND5E.abilities = { int: { label: "Intelligence" }, wis: { label: "Wisdom" } };
  const grant = (id, level, ability) => ({ id, level, configuration: { items: [], spell: { ability: new Set(ability) } }, value: {} });
  const build = later => {
    const lineage = item({ id: "line", type: "feat", name: "Marsh Line", flags: { dnd5e: { advancementOrigin: "folk.pick", sourceId: "uuid.line" } } });
    lineage.advancement = { byId: { first: grant("first", 1, []), third: grant("third", later, ["int", "wis"]) } };
    for (const row of Object.values(lineage.advancement.byId)) row.item = lineage;
    const spell = (id, ability = "", origin = "line.third") => item({ id, type: "spell", name: id, system: { ability }, flags: { dnd5e: { advancementOrigin: origin } } });
    const draft = actor([item({ id: "folk", type: "race", name: "Marshfolk", flags: { dnd5e: { sourceId: "uuid.folk" } } }), lineage,
      spell("old"), spell("blank"), spell("written", "cha"), spell("other", "", "folk.pick")]);
    draft.updateEmbeddedDocuments = async (type, rows) => {
      for (const row of rows) for (const [path, value] of Object.entries(row)) {
        if (path === "_id") continue;
        const target = draft.items.get(row._id), keys = path.split("."), last = keys.pop();
        keys.reduce((object, key) => object[key] ??= {}, target)[last] = value;
      }
    };
    return { draft, lineage };
  };
  const ask = (draft, answers) => { const session = new CreationChoiceSession({ clone: draft }, { kind: "class", firstLevel: true, dry: true, answers }); session.laterAbilities(); return [...session.questions.values()]; };
  const { draft, lineage } = build(3);
  const [question, ...rest] = ask(draft, new Map());
  assert.deepEqual([question.kind, question.owners.map(row => row.name), rest.length], ["ability", ["Marshfolk", "Marsh Line"], 0]);
  // D&D5e asks on its own for the first level, so nothing is asked twice.
  assert.equal(ask(build(1).draft, new Map()).length, 0);

  const answers = new Map([[question.key, ["wis"]]]);
  await CreationChoiceService.recordLaterAbilities(draft, { answers });
  assert.equal(lineage.getFlag(MODULE_ID, "chosenSpellAbility"), "wis");
  await CreationChoiceService.alignSpellAbilities(draft, new Set(["old"]));
  assert.deepEqual(["old", "blank", "written", "other"].map(id => draft.items.get(id).system.ability), ["", "wis", "cha", ""]);
  // Level Up finds the answer and asks nothing.
  assert.equal(ask(draft, new Map()).length, 0);
});

/* ---------------- Titles and fixed headers ---------------- */

test("every block with a counter keeps its header in sight, and no list of the screen scrolls inside it", async () => {
  const { readFile } = await import("node:fs/promises");
  const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const [css, levelUp, keeper] = await Promise.all(["styles/character-builder.css", "templates/level-up.hbs", "templates/rest-management.hbs"].map(read));
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector, body }));
  const sticky = rules.filter(rule => /position:\s*sticky/.test(rule.body) && /cb-choice-section-header/.test(rule.selector));
  assert.equal(sticky.length, 1);
  // The two screens keep their blocks inside an element of their own.
  assert.match(sticky[0].selector, /\.cb-level-up-choices-scroll \.cb-choice-section > \.cb-choice-section-header/);
  assert.match(sticky[0].selector, /\.cb-keeper-scroll \.cb-keeper-two-column > div > \.cb-choice-section-header/);
  // A sticky header stops below the padding, and what scrolls would show in that strip.
  for (const rule of rules.filter(row => /\.cb-(keeper|level-up-choices)-scroll[\w-]*$/.test(row.selector.trim()))) {
    assert.doesNotMatch(rule.body, /padding(-top)?:\s*[1-9]/, rule.selector);
  }
  assert.doesNotMatch(keeper, /cb-keeper-card-list tall/);
  // One piece draws the titles of the Level Up blocks.
  assert.equal(levelUp.match(/<div class="cb-block-title">\{\{#if img\}\}/g).length, 1);
  assert.doesNotMatch(levelUp, /cb-choice-section-header">\s*<div>/);
});

test("the title of a block shows the item that gives its choice", async () => {
  globalThis.dnd5e = { documents: { Trait: {} } };
  const { progressionView } = await import("../scripts/utils/level-up-choice-view.mjs");
  const owners = [{ name: "Lancer", img: "class.webp" }, { name: "Reed Stance", img: "stance.webp" }];
  const question = { key: "k", kind: "decision", title: "Stance", owners, options: [], selected: [] };
  const view = await progressionView({ questions: [question], items: [], traits: [], screens: {} }, {});
  assert.deepEqual([view.decisions[0].img, view.classImg], ["stance.webp", "class.webp"]);
});

/* ---------------- What stacks ---------------- */

test("a weapon is one item of its own, and only what is thrown and spent stays together", async () => {
  const { inventoryCopies } = await import("../scripts/services/shop-service.mjs");
  const copies = (type, properties, units) => inventoryCopies({ type, system: { properties: new Set(properties) } }, units);
  assert.deepEqual(copies("weapon", ["fin", "lgt", "thr"], 2), [1, 1]);
  assert.deepEqual(copies("weapon", ["ver"], 3), [1, 1, 1]);
  assert.deepEqual(copies("weapon", ["thr"], 8), [8]);
  assert.deepEqual(copies("weapon", ["thr", "ret"], 2), [1, 1]);
  assert.deepEqual(copies("consumable", [], 20), [20]);
  assert.deepEqual(copies("container", [], 2), [1, 1]);
});
