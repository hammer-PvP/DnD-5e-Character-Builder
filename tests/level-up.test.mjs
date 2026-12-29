import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

const abilityNames = { str: "Strength", dex: "Dexterity", con: "Constitution", wis: "Wisdom" };
CONFIG.DND5E.abilities = Object.fromEntries(Object.entries(abilityNames).map(([key, label]) => [key, { label }]));
CONFIG.DND5E.featureTypes = { feat: { subtypes: { general: "General Feat", epicBoon: "Epic Boon" } } };
globalThis.dnd5e = { documents: { Trait: { keyLabel: key => key, traitLabel: type => type } }, registry: { spellLists: { forType: () => null } } };
let settings = {};
game.settings.get = () => settings;

const { SpellcastingRulesService: Rules } = await import("../scripts/services/spellcasting-rules-service.mjs");
const { LevelUpService } = await import("../scripts/services/level-up-service.mjs");
const { MetamagicService } = await import("../scripts/services/metamagic-service.mjs");
const { aheadOfClass, CreationChoiceSession } = await import("../scripts/services/creation-choice-service.mjs");
const { featChoiceOptions, ABILITY_SCORES } = await import("../scripts/services/feat-choice-options.mjs");
const { LevelUpChoiceReader, assertAnswered } = await import("../scripts/services/level-up-choice-service.mjs");
const { LevelUpAdvancementService } = await import("../scripts/services/level-up-advancement-service.mjs");
const { gainedSlotUpdate, spellSlots, withoutLiveValues } = await import("../scripts/utils/live-actor-values.mjs");
const { abilityRows, progressionView } = await import("../scripts/utils/level-up-choice-view.mjs");

/* ---------------- Rules read from the class ---------------- */

/** An invented caster whose spellcasting feature says `text`. */
function caster(text, identifier = "inkmage", progression = "full") {
  const cls = item({ id: "ink", type: "class", name: "Inkmage", system: { identifier, spellcasting: { progression } } });
  const feature = item({ id: "casting", type: "feat", system: { description: { value: text } }, flags: { dnd5e: { advancementOrigin: "ink.grant" } } });
  actor([cls, feature]);
  return cls;
}

test("the class text says when prepared spells change and which list the class receives", () => {
  const read = text => { const { cadence, access, source } = Rules.forClass(caster(text)); return [cadence, access, source]; };
  const whole = read("<p>Whenever you finish a Long Rest, you can change your list of prepared spells.</p>");
  const single = read("<p>Whenever you finish a &amp;Reference[longrest]{Long Rest}, you can replace one spell on your list.</p>");
  const level = read("<p>Whenever you gain an Inkmage level, you can replace one spell on your list.</p>");
  assert.deepEqual([whole[1], single[1], level[1]], ["fullList", "fullList", "limited"]);
  assert.equal(new Set([whole[0], single[0], level[0]]).size, 3);
  assert.deepEqual([whole[2], single[2], level[2]], ["book", "book", "book"]);
  assert.equal(Rules.swapsCantrip(caster("Whenever you gain an Inkmage level, you can replace one of your cantrips.")), true);
  assert.equal(Rules.swapsCantrip(caster("You know two cantrips.")), false);
});

test("a class without a readable rule has a default, a notice and a GM setting", () => {
  const unclear = caster("Ink holds your spells.");
  assert.equal(Rules.forClass(unclear).source, "default");
  assert.match(Rules.notice(unclear), /Inkmage/);
  const [, , whole] = Rules.settingRows([unclear])[0].options;
  settings = { spellcastingRules: { inkmage: whole.id } };
  try {
    assert.deepEqual(Rules.forClass(unclear), { cadence: whole.id, access: "fullList", source: "gm" });
    assert.equal(Rules.notice(unclear), "");
  } finally { settings = {}; }
  assert.equal(Rules.forClass(caster("No spells.", "bruiser", "none")), null);
});

test("a class with its own registered progression prepares from its whole list after a Long Rest", () => {
  CONFIG.DND5E.spellcasting = { essence: { slots: false, prepares: true, getAvailableLevels: () => [1] } };
  CONFIG.DND5E.spellProgression = { essence: { type: "essence" } };
  assert.equal(Rules.isOrdinaryCaster(caster("", "spirit", "essence")), false);
  assert.deepEqual(Rules.settingRows([caster("", "spirit", "essence")]), []);
  const prepared = text => { const cls = caster(text, "spirit", "essence"); cls.system.spellcasting.preparation = { formula: "4" }; return cls; };
  // The book may be in any language.
  assert.deepEqual(Rules.forClass(prepared("A tinta guarda as magias.")), { cadence: "longRest", access: "fullList", source: "registered" });
  assert.equal(Rules.notice(prepared("")), "");
});

test("the multiclass requirement comes from the class itself", () => {
  settings = { enforceMulticlassRequirements: true };
  try {
    const hero = scores => Object.assign(actor([item({ id: "a", type: "class", name: "Lancer", system: { identifier: "lancer", primaryAbility: { value: ["str"], all: true } } })]),
      { system: { abilities: Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, { value }])) } });
    const either = { identifier: "piper", name: "Piper", system: { identifier: "piper", primaryAbility: { value: ["dex", "wis"], all: false } } };
    const both = { identifier: "piper", name: "Piper", system: { identifier: "piper", primaryAbility: { value: ["dex", "wis"], all: true } } };
    const qualified = (scores, cls) => LevelUpService.multiclassPrerequisite(hero(scores), cls).qualified;
    assert.equal(qualified({ str: 13, dex: 8, wis: 13 }, either), true);
    assert.equal(qualified({ str: 13, dex: 8, wis: 13 }, both), false);
    assert.equal(qualified({ str: 12, dex: 13, wis: 13 }, both), false);
  } finally { settings = {}; }
});

/* ---------------- Values of the live character ---------------- */

test("only the slots that the level brings enter ready to use", () => {
  const sheet = spells => ({ system: { spells } });
  const before = spellSlots(sheet({ spell1: { value: 0, max: 4 }, spell2: { value: 1, max: 2 }, pact: { value: 0, max: 2 }, essence: { value: 1, max: 5 } }));
  const after = sheet({ spell1: { value: 0, max: 4 }, spell2: { value: 1, max: 3 }, spell3: { value: 0, max: 2 }, pact: { value: 0, max: 2 }, essence: { value: 1, max: 9 } });
  assert.deepEqual(gainedSlotUpdate(after, before), { "system.spells.spell2.value": 2, "system.spells.spell3.value": 2 });
});

test("the commit does not take back what changed on the sheet while the window was open", () => {
  const kept = withoutLiveValues({ "system.attributes.hp.value": 3, "system.attributes.hp.max": 20, "system.currency.gp": 1, "system.spells.spell1.value": 4,
    "system.details.xp.value": 0, "system.abilities.str.value": 16 });
  assert.deepEqual(Object.keys(kept), ["system.attributes.hp.max", "system.abilities.str.value"]);
});

/* ---------------- Options of the enabled sources ---------------- */

const FEATS = new Map();
const feat = (id, { type = "feat", subtype = "general", level = 0, reason = true, repeatable = false } = {}) => {
  const document = { uuid: id, id, type: "feat", name: id, img: "", getFlag: () => undefined,
    system: { identifier: id, type: { value: type, subtype }, prerequisites: { level, repeatable }, properties: new Set(), assertPrerequisites: () => reason } };
  FEATS.set(id, document);
  return document;
};
globalThis.fromUuid = async uuid => FEATS.get(uuid) ?? null;
const registry = { allOptionsByType: type => [...FEATS.values()].filter(row => row.type === type), preferOptions: rows => rows, isUuidAllowed: () => true,
  findOption: uuid => FEATS.get(uuid) ?? null, sourceForUuid: () => null, sourceRankForUuid: () => 0, spellListCandidates: () => [], groupOptions: rows => [{ options: rows }], enrichDocument: async () => ({}) };
const hero = (items = []) => Object.assign(actor(items), { system: { abilities: {} } });

test("feats come from the enabled sources, with what is owned or not allowed marked", async () => {
  FEATS.clear();
  feat("Nimble Cook"); feat("Loud Singer"); feat("Heavy Boots", { reason: ["Requires Strength 13+"] }); feat("Late Bloomer", { level: 8 });
  feat("Boon of Naps", { subtype: "epicBoon", level: 19 });
  const owned = hero([item({ id: "x", type: "feat", name: "Loud Singer", system: FEATS.get("Loud Singer").system })]);
  const every = { enableFeats: true, enableAbilityScoreImprovement: true, enableEpicBoons: true };
  const read = async (level, over = {}) => (await featChoiceOptions(owned, { registry, settings: { ...every, ...over }, level })).map(row => [row.label, row.reason]);
  assert.deepEqual(await read(4), [["Ability Score Improvement", ""], ["Heavy Boots", "Requires Strength 13+"], ["Loud Singer", "You already have it"], ["Nimble Cook", ""]]);
  assert.equal((await read(19)).some(([label]) => label === "Boon of Naps"), true);
  assert.deepEqual(await read(4, { enableFeats: false }), [["Ability Score Improvement", ""]]);
  assert.equal((await read(4, { enableAbilityScoreImprovement: false }))[0][0], "Heavy Boots");
});

test("Metamagic of another book joins the ones that the class lists", async () => {
  FEATS.clear();
  feat("Quiet Spell", { type: "class", subtype: "metamagic" }); feat("Folded Spell", { type: "class", subtype: "metamagic" }); feat("War Cry", { type: "class", subtype: "shout" });
  const read = async allowDrops => {
    const cls = item({ id: "s", type: "class", name: "Sorcerer", system: { identifier: "sorcerer", levels: 2, advancement: { meta: { _id: "meta", type: "ItemChoice", title: "Metamagic",
      configuration: { choices: { 2: { count: 2 } }, pool: [{ uuid: "Quiet Spell" }], allowDrops, type: "feat", restriction: { type: "class", subtype: "metamagic" } }, value: {} } } } });
    const context = await MetamagicService.buildContext(hero([cls]), cls, registry, { oldLevel: 1, newLevel: 2 });
    return context.options.map(option => option.name);
  };
  assert.deepEqual(await read(true), ["Folded Spell", "Quiet Spell"]);
  assert.deepEqual(await read(false), ["Quiet Spell"]);
});

/* ---------------- Questions of a level ---------------- */

const owner = { id: "cls", type: "class", name: "Lancer", img: "", system: { identifier: "lancer" }, advancement: [], getFlag: () => undefined };
const session = (clone, options = {}) => new CreationChoiceSession({ clone, step: {} }, { kind: null, registry, dry: true, ...options });

test("an owned feature is shown and refused, and a repeatable one stays open", async () => {
  FEATS.clear();
  for (const [id, repeatable] of [["Spin", false], ["Leap", false], ["Drill", true]]) feat(id, { type: "class", subtype: "trick", repeatable });
  const owned = hero(["Spin", "Drill"].map(id => item({ id, type: "feat", name: id, system: FEATS.get(id).system })));
  const reading = session(owned, { answers: new Map() });
  const configuration = { type: "feat", pool: ["Spin", "Leap", "Drill"].map(uuid => ({ uuid })), choices: { 3: { count: 1 } }, restriction: {}, allowDrops: false };
  await reading._ItemChoice({ advancement: { id: "tricks", item: owner, configuration, _source: { type: "ItemChoice" }, value: {} }, level: 3, base: "tricks" });
  const [question] = reading.questions.values();
  assert.deepEqual(Object.fromEntries(question.options.map(option => [option.label, Boolean(option.reason)])), { Spin: true, Leap: false, Drill: false });
});

test("a cantrip or an Always Prepared spell of the character is not offered again", async () => {
  FEATS.clear();
  const spells = [["Spark", 0, 0], ["Tide", 1, 2], ["Gale", 1, 1]].map(([id, level, prepared]) => {
    const document = Object.assign(feat(id), { type: "spell" });
    Object.assign(document.system, { level, prepared, school: "evo" });
    return item({ id, type: "spell", name: id, system: document.system });
  });
  const reading = session(hero(spells), { answers: new Map() });
  const configuration = { type: "spell", pool: ["Spark", "Tide", "Gale"].map(uuid => ({ uuid })), choices: { 3: { count: 1 } }, restriction: {}, allowDrops: false };
  await reading._ItemChoice({ advancement: { id: "gift", item: owner, configuration, _source: { type: "ItemChoice" }, value: {} }, level: 3, base: "gift" });
  const [question] = reading.questions.values();
  assert.deepEqual(Object.fromEntries(question.options.map(option => [option.label, Boolean(option.reason)])), { Spark: true, Tide: true, Gale: false });
});

/** The parts of the D&D5e manager that the reader uses. `ask` runs in place of the native window. */
function managerOf(clone, steps) {
  return { clone, index: 0, steps: steps.map(advancement => ({ type: "forward", flow: { level: 4, advancement: { item: owner, _source: { type: advancement.type }, ...advancement },
    getAutomaticApplicationValue: async () => false } })),
  get step() { return this.steps[this.index]; },
  async render() {
    if (Hooks.call("dnd5e.preAdvancementManagerRender", this) === false) return;
    if (this.step.flow) await this.step.flow.getAutomaticApplicationValue();
    this.index += 1;
    return this.step ? this.render() : void Hooks.call("dnd5e.preAdvancementManagerComplete", this, {}, [], [], []);
  },
  async close() {} };
}

test("Class Progression asks for the feat or the scores and leaves the rest for the next screens", async () => {
  FEATS.clear(); feat("Nimble Cook");
  const { Hooks: before } = globalThis;
  const { createManager } = LevelUpAdvancementService;
  const listeners = new Map();
  let next = 0;
  globalThis.Hooks = { on: (name, call) => { listeners.set(++next, { name, call }); return next; }, off: (name, id) => listeners.delete(id),
    call: (name, ...args) => [...listeners.values()].filter(row => row.name === name).every(row => row.call(...args) !== false) };
  settings = { enableFeats: true, enableAbilityScoreImprovement: true };
  const clone = Object.assign(hero([owner]), { system: { abilities: { str: { value: 19, max: 20 }, dex: { value: 14, max: 20 }, con: { value: 20, max: 20 }, wis: { value: 10, max: 20 } } } });
  owner.advancement = { byId: { skills: { _source: { type: "Trait" } } } };
  const improvement = { id: "asi", type: "AbilityScoreImprovement", allowFeat: true, isEpicBoon: false, canImprove: () => true,
    configuration: { points: 2, cap: 2, fixed: {}, locked: [] } };
  LevelUpAdvancementService.createManager = async () => ({ manager: managerOf(clone, [improvement, { id: "skills", type: "Oddity" }]), classIdentifier: "lancer", hero: null });
  try {
    const reader = new LevelUpChoiceReader();
    const state = { hpResult: {}, transactionId: "t", targetClassLevel: 4, targetCharacterLevel: 4, multiclass: true };
    const read = choiceAnswers => reader.progression(clone, registry, { ...state, choiceAnswers }, null);
    const open = await read([]);
    assert.deepEqual(open.questions.map(row => row.itemType), ["feat"]);
    // The menu already names the screen of the choice that waits.
    assert.deepEqual(open.screens, { features: true, spells: false });
    assert.throws(() => assertAnswered(open), /Complete this choice/);
    const [question] = open.questions;
    assert.deepEqual((await read([[question.key, ["Nimble Cook"]]])).questions.map(row => row.complete), [true]);

    const scores = await read([[question.key, [ABILITY_SCORES]]]);
    const points = scores.questions.at(-1);
    assert.equal(points.kind, "asi");
    const rows = Object.fromEntries(abilityRows(points).map(row => [row.key, row]));
    assert.equal(rows.con.canAdd, false);
    const chosen = await read([[question.key, [ABILITY_SCORES]], [points.key, ["str", "str"]]]);
    // Strength 19 takes one point only; the second one stays open.
    assert.deepEqual(chosen.questions.at(-1).selected, ["str"]);
    const view = await progressionView(chosen, registry);
    assert.deepEqual([view.browsers.length, view.abilities[0].left, view.complete], [1, 1, false]);
    // A spell that the level brings asks for its ability beside the spells, so only the menu knows about it here.
    const gift = { id: "gift", type: "ItemGrant", configuration: { items: [], spell: { ability: new Set(["dex", "wis"]) } } };
    owner.advancement.byId.gift = { _source: gift };
    LevelUpAdvancementService.createManager = async () => ({ manager: managerOf(clone, [gift]), classIdentifier: "lancer", hero: null });
    const gained = await read([]);
    assert.deepEqual([gained.questions.length, gained.screens.spells], [0, true]);
    assert.equal(listeners.size, 0);
  } finally {
    delete owner.advancement;
    LevelUpAdvancementService.createManager = createManager;
    globalThis.Hooks = before;
    settings = {};
  }
});

/* ---------------- A class feature of a new multiclass ---------------- */

/** D&D5e adds the steps of a new feature up to the level before the next step, here the one of the species at character level 5. */
function newFeature({ classLevel = 1, chosen = [] } = {}) {
  const root = { id: "cls", type: "class", system: { levels: classLevel } };
  const linked = { identifier: "stances", advancementClassLinked: true, advancementRootItem: root, advancementLevel: classLevel };
  const feature = { id: "stances", type: "feat", name: "Stances", img: "", system: linked, advancement: { byId: {} }, getFlag: () => undefined };
  const lineage = { id: "line", type: "feat", name: "Lineage", img: "", advancement: { byId: {} }, getFlag: () => undefined,
    system: { advancementClassLinked: true, advancementRootItem: { type: "race" }, advancementLevel: 5 } };
  const applied = [];
  const step = (item, level, synthetic) => ({ type: "forward", synthetic, flow: { level, advancement: { id: `${item.id}${level}`, item, _source: { type: "Oddity" }, value: { chosen } },
    getAutomaticApplicationValue: async () => { applied.push(`${item.id} ${level}`); return {}; } } });
  return { feature, lineage, applied, step };
}

async function runSteps(steps) {
  const { Hooks: before } = globalThis;
  let listener = null;
  globalThis.Hooks = { on: (name, call) => { listener = call; return 1; }, off: () => { listener = null; } };
  const manager = { clone: hero([]), index: 0, steps, get step() { return this.steps[this.index]; } };
  const reading = new CreationChoiceSession(manager, { kind: null, registry, answers: new Map() }).attach();
  try {
    for (; manager.step; manager.index += 1) {
      if (manager.step.automatic) continue;
      listener(manager);
      await manager.step.flow?.getAutomaticApplicationValue();
    }
  } finally {
    reading.detach();
    globalThis.Hooks = before;
  }
}

test("a feature of a new multiclass gives only what the level of the class gives", async () => {
  const { feature, lineage, applied, step } = newFeature();
  await runSteps([step(feature, 1, true), step(feature, 4, true), step(lineage, 5)]);
  assert.deepEqual(applied, ["stances 1", "line 5"]);
  // The manager can already stand on the early step.
  applied.length = 0;
  await runSteps([step(feature, 4, true), step(lineage, 5)]);
  assert.deepEqual(applied, ["line 5"]);
  // At its own level it arrives.
  const fourth = newFeature({ classLevel: 4 });
  await runSteps([fourth.step(fourth.feature, 4)]);
  assert.deepEqual(fourth.applied, ["stances 4"]);
  // What counts character levels keeps counting them.
  assert.equal(aheadOfClass({ system: { advancementClassLinked: false, advancementRootItem: { type: "class" }, advancementLevel: 1 } }, 5), false);
  assert.equal(aheadOfClass({ system: { advancementClassLinked: true, advancementRootItem: undefined, advancementLevel: 5 } }, 5), false);
});

test("a choice that an older version gave too early is not asked again at its level", async () => {
  const reading = session(hero([]), { answers: new Map() });
  const advancement = { id: "stance4", item: owner, maxTraits: 1, value: { chosen: new Set(["weapon:mar:pike"]) }, _source: { type: "Trait" },
    configuration: { mode: "mastery", choices: [{ count: 1, pool: new Set() }], grants: new Set() },
    actorSelected: async () => assert.fail("it was asked again") };
  assert.deepEqual(await reading._Trait({ advancement, level: 4, base: "stance4" }), { chosen: [] });
  assert.equal(reading.questions.size, 0);
  // The same for what was granted: no second copy of the spell.
  const holder = session(hero([item({ id: "had", type: "spell", name: "Spark", system: {} })]), { answers: new Map() });
  const grant = { id: "gift", item: owner, value: { added: { had: "Spark" } }, _source: { type: "ItemGrant" }, configuration: { items: [{ uuid: "Spark" }, { uuid: "Tide" }] } };
  assert.deepEqual((await holder._ItemGrant({ advancement: grant, level: 5, base: "gift" })).selected, ["Tide"]);
});
