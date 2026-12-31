import assert from "node:assert/strict";
import test from "node:test";
import "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

const clone = structuredClone;
const setPath = (target, path, value) => {
  const parts = path.split(".");
  const last = parts.pop();
  parts.reduce((object, part) => object[part] ??= {}, target)[last] = value;
};
CONFIG.DND5E.damageTypes = { ember: {}, frost: {} };
globalThis.dnd5e = { documents: { Trait: { keyLabel: key => key.split(":").at(-1).toUpperCase(), traitLabel: type => `${type} label` } },
  registry: { spellLists: { ready: true, forType: () => null } } };

const { CreationPlanService: Plan } = await import("../scripts/services/creation-plan-service.mjs");
const { CreationStepGateService: Gate } = await import("../scripts/services/creation-step-gate-service.mjs");
const { CreationBuildService: Build, CreationReader } = await import("../scripts/services/creation-build-service.mjs");
const { CreationChoiceService: Choices, CreationChoiceSession: Session } = await import("../scripts/services/creation-choice-service.mjs");
const { AdvancementService } = await import("../scripts/services/advancement-service.mjs");
const { AdvancementCompletionProjectionService: Projection } = await import("../scripts/services/advancement-completion-projection-service.mjs");
const { DraftManager } = await import("../scripts/services/draft-manager.mjs");
const { choiceColumn, plainSummary } = await import("../scripts/utils/creation-choice-view.mjs");

/* ---------------- A draft with invented sources ---------------- */

const source = (id, type, name) => [`Compendium.test.content.Item.${id}`, { type, name, system: { identifier: id } }];
const SOURCES = new Map([source("baker", "background", "Baker"), source("sailmaker", "background", "Sailmaker"),
  source("rock", "race", "Rockfolk"), source("moss", "race", "Mossfolk"),
  source("lancer", "class", "Lancer"), source("piper", "class", "Piper")]);
const uuid = id => `Compendium.test.content.Item.${id}`;
globalThis.fromUuid = async id => SOURCES.has(id) ? { uuid: id, ...SOURCES.get(id), toObject: () => clone(SOURCES.get(id)) } : null;

let nextId = 0;
class Item {
  constructor(data, parent) { this._source = clone(data); this._source._id ??= `item${String(++nextId).padStart(12, "0")}`; this.parent = this.actor = parent; }
  get id() { return this._source._id; }
  get type() { return this._source.type; }
  get name() { return this._source.name; }
  get flags() { return this._source.flags ?? {}; }
  get system() { return this._source.system ?? {}; }
  get effects() { return []; }
  getFlag(scope, key) { return this.flags[scope]?.[key]; }
  toObject() { return clone(this._source); }
}
class Draft {
  constructor() {
    this.id = "draft";
    this._source = { system: { abilities: {}, currency: { gp: 0 }, traits: {} }, flags: { [MODULE_ID]: { isDraft: true, buildState: {} } } };
    this.items = Object.assign([], { get: id => this.items.find(item => item.id === id) });
    this.effects = [];
  }
  get system() { return this._source.system; }
  get flags() { return this._source.flags; }
  getFlag(scope, key) { return this.flags[scope]?.[key]; }
  async setFlag(scope, key, value) { (this.flags[scope] ??= {})[key] = clone(value); }
  toObject() { return { ...clone(this._source), items: this.items.map(item => item.toObject()) }; }
  // As in Foundry, each call writes into the options that it receives: a shared frozen object fails.
  async update(changes, options = {}) {
    options.parent = null;
    for (const [path, value] of Object.entries(changes)) setPath(this._source, path, clone(value));
    this.onUpdate?.(changes);
    return this;
  }
  async createEmbeddedDocuments(type, rows, options = {}) {
    options.parent = this;
    const created = rows.map(row => new Item(row, this));
    (type === "ActiveEffect" ? this.effects : this.items).push(...created);
    return created;
  }
  async deleteEmbeddedDocuments(type, ids, options = {}) {
    options.parent = this;
    const list = type === "ActiveEffect" ? this.effects : this.items;
    for (const id of ids) list.splice(list.findIndex(document => document.id === id), 1);
  }
}

// D&D5e applies the source in Foundry. Here each source adds itself and one mark on the sheet.
AdvancementService.addItem = async (draft, document, type) => {
  if (document.name === "Mossfolk" && draft.failOnMoss) throw new Error("Refused by the stand-in.");
  await draft.createEmbeddedDocuments("Item", [{ type, name: document.name, system: document.system, flags: { [MODULE_ID]: { sourceSnapshot: { uuid: document.uuid } } } }]);
  await draft.update({ [`system.traits.${document.system.identifier}`]: true });
  return true;
};
const none = { questions: [] };
const reader = (over = {}) => ({ background: async () => none, species: async () => none, class: async () => none, ...over });
const registry = { load() {}, groups: [], findOption: () => null, isUuidAllowed: () => true, optionsByType: () => [], preferOptions: rows => rows };
const state = draft => DraftManager.getBuildState(draft);
const names = draft => draft.items.map(item => item.name).sort();
const set = (draft, changes) => DraftManager.setBuildState(draft, changes);

async function built() {
  const draft = new Draft();
  await Build.prepare({ uuid: "Actor.live" }, draft);
  await set(draft, { baseAbilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, abilitiesSaved: true, speciesSaved: true, classSaved: true,
    selectedBackgroundUuid: uuid("baker"), selectedSpeciesUuid: uuid("rock"), selectedClassUuid: uuid("lancer") });
  await Build.applyOrigin(draft, registry, reader());
  await Build.applyClass(draft, registry, reader());
  // Bought and saved in Starting Equipment.
  const cls = draft.items.find(item => item.type === "class");
  await draft.createEmbeddedDocuments("Item", [{ type: "weapon", name: "Long Pole", system: {}, flags: { [MODULE_ID]: { startingEquipment: true, sourceItemId: cls.id } } }]);
  await draft.update({ "system.currency": { gp: 7 } });
  await set(draft, { equipmentSaved: true, equipment: { [cls.id]: { mode: "package" } } });
  return draft;
}
const statuses = draft => Object.fromEntries(Gate.decorateSteps(draft, state(draft), "review").map(step => [step.id, step.status]));

/* ---------------- Plan and order ---------------- */

test("the stages follow the approved order, with the two Features screens inside their owners", () => {
  assert.deepEqual(Gate.ORDER, ["abilitiesBackground", "species", "originFeatures", "class", "classFeatures", "spells", "equipment", "review"]);
  assert.deepEqual(Gate.decorateSteps(new Draft(), {}, "species").filter(step => step.nested).map(step => step.id), ["originFeatures", "classFeatures"]);
});

test("answers belong to one source and survive a change to another source", () => {
  const before = { selectedSpeciesUuid: uuid("rock"), choiceAnswers: [] };
  before.choiceAnswers = Plan.withAnswer(before, "species:rock/size/0/size", ["med"]);
  assert.equal(Plan.segment(before, "species").length, 1);
  const other = { ...before, selectedSpeciesUuid: uuid("moss") };
  assert.equal(Plan.segment(other, "species").length, 0);
  assert.deepEqual(Plan.segment({ ...other, selectedSpeciesUuid: uuid("rock") }, "species"), Plan.segment(before, "species"));
  assert.deepEqual(Plan.withAnswer(before, "species:rock/size/0/size", []), []);
});

/* ---------------- Going back ---------------- */

test("a new character confirms every stage and applies each source once", async () => {
  const draft = await built();
  assert.deepEqual(names(draft), ["Baker", "Lancer", "Long Pole", "Rockfolk"]);
  assert.equal(statuses(draft).review, "current");
});

test("another ability score keeps class, equipment and currency", async () => {
  const draft = await built();
  await set(draft, { baseAbilities: { str: 15, dex: 13, con: 14, int: 12, wis: 10, cha: 8 } });
  assert.equal(statuses(draft).originFeatures, "current");
  assert.deepEqual(await Build.applyOrigin(draft, registry, reader()), {});
  assert.equal(draft.system.abilities.con.value, 14);
  assert.deepEqual(names(draft), ["Baker", "Lancer", "Long Pole", "Rockfolk"]);
  assert.equal(draft.system.currency.gp, 7);
  const cls = draft.items.find(item => item.type === "class");
  assert.equal(draft.items.find(item => item.name === "Long Pole").getFlag(MODULE_ID, "sourceItemId"), cls.id);
  assert.deepEqual(Object.keys(state(draft).equipment), [cls.id]);
  assert.equal(statuses(draft).review, "current");
});

test("another species keeps the class and leaves nothing of the old species", async () => {
  const draft = await built();
  await Build.clearOrigin(draft);
  assert.deepEqual(names(draft), []);
  await set(draft, { selectedSpeciesUuid: uuid("moss") });
  await Build.applyOrigin(draft, registry, reader());
  assert.deepEqual(names(draft), ["Baker", "Lancer", "Long Pole", "Mossfolk"]);
  assert.equal(draft.system.traits.rock, undefined);
  assert.equal(draft.system.traits.moss, true);
  assert.equal(statuses(draft).review, "current");
});

test("another background or class opens Starting Equipment again and keeps the rest", async () => {
  const draft = await built();
  await Build.clearOrigin(draft);
  await set(draft, { selectedBackgroundUuid: uuid("sailmaker") });
  assert.deepEqual(await Build.applyOrigin(draft, registry, reader()), { review: "equipment" });
  assert.deepEqual(names(draft), ["Lancer", "Rockfolk", "Sailmaker"]);
  assert.equal(statuses(draft).equipment, "current");

  await Build.clearClass(draft);
  await set(draft, { selectedClassUuid: uuid("piper") });
  await Build.applyClass(draft, registry, reader());
  assert.deepEqual(names(draft), ["Piper", "Rockfolk", "Sailmaker"]);
  assert.equal(draft.system.traits.lancer, undefined);
});

test("a kept class with an open choice waits in Class Features", async () => {
  const draft = await built();
  await Build.clearOrigin(draft);
  await set(draft, { selectedSpeciesUuid: uuid("moss") });
  const open = reader({ class: async () => ({ questions: [{ complete: false }] }) });
  assert.deepEqual(await Build.applyOrigin(draft, registry, open), { review: "classFeatures" });
  assert.deepEqual(names(draft), ["Baker", "Mossfolk"]);
  await Build.applyClass(draft, registry, reader());
  assert.deepEqual(names(draft), ["Baker", "Lancer", "Long Pole", "Mossfolk"]);
});

test("a failure leaves the draft exactly as it was", async () => {
  const draft = await built();
  await set(draft, { selectedSpeciesUuid: uuid("moss") });
  const before = JSON.stringify(draft.toObject());
  draft.failOnMoss = true;
  await assert.rejects(Build.applyOrigin(draft, registry, reader()), /Refused/);
  assert.equal(JSON.stringify(draft.toObject()), before);
});

test("a save that was cut off goes back to the last confirmed point, and the choices stay", async () => {
  const mark = stage => ({ stage, id: "cut", user: null, at: Date.now() });
  const draft = await built();
  await set(draft, { choiceAnswers: [["class:lancer/a/1", ["pole"]]], working: mark("class") });
  // The connection dropped while the new class was half written.
  await draft.createEmbeddedDocuments("Item", [{ type: "feat", name: "Half Written", system: {} }]);
  assert.equal(await Build.recover(draft), true);
  assert.deepEqual(names(draft), ["Baker", "Rockfolk"]);
  assert.equal(statuses(draft).classFeatures, "current");
  assert.deepEqual(state(draft).choiceAnswers, [["class:lancer/a/1", ["pole"]]]);
  await Build.applyClass(draft, registry, reader());
  assert.deepEqual(names(draft), ["Baker", "Lancer", "Long Pole", "Rockfolk"]);
  assert.equal(draft.system.currency.gp, 7);
  assert.equal(await Build.recover(draft), false);

  await set(draft, { working: mark("equipment") });
  await Build.recover(draft);
  assert.equal(statuses(draft).equipment, "current");
  assert.equal(state(draft).working, null);
});

test("another connected player who is saving now is not interrupted", async () => {
  const draft = await built();
  const { users } = game;
  game.users = { get: () => ({ active: true }) };
  try {
    await set(draft, { working: { stage: "class", id: "other", user: "friend", at: Date.now() } });
    assert.equal(await Build.recover(draft), false);
    assert.deepEqual(names(draft), ["Baker", "Lancer", "Long Pole", "Rockfolk"]);
  } finally { game.users = users; }
});

test("an open choice is named instead of applied", async () => {
  const draft = await built();
  const question = { complete: false, title: "Two Skills", owners: [{ name: "Baker" }] };
  await assert.rejects(Build.applyOrigin(draft, registry, reader({ background: async () => ({ questions: [question] }) })), /Baker — Two Skills/);
});

test("a condition that another module puts on the draft neither stops a stage nor enters its records", async () => {
  const draft = new Draft();
  // An automation module marks an actor at 0 Hit Points each time its system data is written.
  draft.onUpdate = changes => {
    if (changes.system && !draft.effects.length) draft.effects.push(new Item({ name: "Knocked Down" }, draft));
  };
  await Build.prepare({ uuid: "Actor.live" }, draft);
  await set(draft, { baseAbilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }, abilitiesSaved: true, speciesSaved: true, classSaved: true,
    selectedBackgroundUuid: uuid("baker"), selectedSpeciesUuid: uuid("rock"), selectedClassUuid: uuid("lancer") });
  await Build.applyOrigin(draft, registry, reader());
  await Build.applyClass(draft, registry, reader());
  await Build.applyOrigin(draft, registry, reader());
  await Build.clearClass(draft);
  assert.deepEqual(names(draft), ["Baker", "Rockfolk"]);
  assert.equal(draft.effects.length, 1);
  assert.doesNotMatch(JSON.stringify(draft.flags), /Knocked Down/);
});

test("reading the choices of a source never reaches the point where D&D5e saves", async () => {
  const { Hooks: hooksBefore } = globalThis;
  const listeners = new Map();
  let next = 0;
  globalThis.Hooks = {
    on: (name, call) => { listeners.set(++next, { name, call }); return next; },
    off: (name, id) => listeners.delete(id),
    call: (name, ...args) => [...listeners.values()].filter(row => row.name === name).every(row => row.call(...args) !== false)
  };
  const ran = [];
  let saves = 0;
  // The order of D&D5e: announce the step, ask for its answer, go on, and save after the last one.
  class Manager {
    static forNewItem(actor) {
      const manager = new Manager();
      const flow = name => ({ level: 1, advancement: { id: name, type: "Other", item: { type: "class", getFlag: () => null } },
        getAutomaticApplicationValue: async () => { ran.push(name); return {}; } });
      return Object.assign(manager, { clone: actor, index: 0, steps: ["first", "last"].map(name => ({ type: "forward", flow: flow(name) })) });
    }
    get step() { return this.steps[this.index]; }
    async render() {
      if (Hooks.call("dnd5e.preAdvancementManagerRender", this) === false) return;
      await this.step.flow.getAutomaticApplicationValue();
      this.index += 1;
      if (this.step) return this.render();
      saves += 1;
      Hooks.call("dnd5e.preAdvancementManagerComplete", this, {}, [], [], []);
      return this.close();
    }
    async close() {}
  }
  globalThis.dnd5e.applications = { advancement: { AdvancementManager: Manager } };
  try {
    const reading = await Choices.readFirstLevel(new Draft(), { registry, answers: new Map(), sources: {} });
    assert.deepEqual(reading.questions, []);
    assert.deepEqual(ran, ["first", "last"]);
    assert.equal(saves, 0);
    assert.equal(listeners.size, 0);
  } finally {
    globalThis.Hooks = hooksBefore;
    delete globalThis.dnd5e.applications;
  }
});

test("a background may count on the chosen species, only while it is read", () => {
  class Identified extends Map {
    get(key) { return super.get(String(key).split(":").at(-1)); }
    set(key, value) { return super.set(key, (super.get(key) ?? new Set()).add(value)); }
  }
  const species = { type: "race", system: { identifier: "moss" } };
  const has = document => Boolean(document.identifiedItems.get("race:moss")?.size);
  const run = kind => {
    const document = { identifiedItems: new Identified() };
    const session = new Session({ clone: document, steps: [] }, { kind, registry, species }).attach();
    const before = has(document);
    // D&D5e makes a new map each time that it prepares the actor.
    document.identifiedItems = new Identified();
    const prepared = has(document);
    session.detach();
    const after = has(document);
    document.identifiedItems = new Identified();
    return [before, prepared, after, has(document)];
  };
  assert.deepEqual(run("background"), [true, true, false, false]);
  assert.deepEqual(run("species"), [false, false, false, false]);
});

test("another species reads the background again", async () => {
  const read = Choices.read;
  const seen = [];
  Choices.read = async (_actor, _document, kind, options) => { seen.push([kind, options.species?.name ?? null]); return { questions: [], actor: null }; };
  class Memory extends Draft { constructor(data) { super(); Object.assign(this._source.system, { abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map(key => [key, { value: 10 }])) }, clone(data?.system)); } }
  const draft = new Memory();
  try {
    const plan = { baseAbilities: { str: 8 }, selectedBackgroundUuid: uuid("baker"), selectedSpeciesUuid: uuid("rock") };
    const real = new CreationReader();
    await real.background(draft, plan, registry);
    await real.background(draft, plan, registry);
    await real.background(draft, { ...plan, selectedSpeciesUuid: uuid("moss") }, registry);
    assert.deepEqual(seen, [["background", "Rockfolk"], ["background", "Mossfolk"]]);
  } finally { Choices.read = read; }
});

/** Runs `body` with a D&D5e that finds the steps of a species only through `system.details.race`, as the real one does. */
async function withSpeciesSteps(body) {
  const { Hooks: hooksBefore } = globalThis;
  const abilitiesBefore = CONFIG.DND5E.abilities;
  const listeners = new Map();
  let next = 0;
  globalThis.Hooks = {
    on: (name, call) => { listeners.set(++next, { name, call }); return next; },
    off: (name, id) => listeners.delete(id),
    call: (name, ...args) => [...listeners.values()].filter(row => row.name === name).every(row => row.call(...args) !== false)
  };
  CONFIG.DND5E.abilities = { int: { label: "Intelligence" }, wis: { label: "Wisdom" } };
  const memory = items => {
    const list = [...items];
    list.get = id => list.find(row => row.id === id);
    return { items: list, system: { details: { race: null } }, updateSource(changes) { this.system.details.race = list.get(changes["system.details.race"]); } };
  };
  const grant = (id, level) => ({ id, level, type: "ItemGrant", configuration: { items: [], spell: { ability: new Set(["int", "wis"]) } }, value: {} });
  const document = (id, type, levels = []) => {
    const made = { id, type, name: id, system: {}, getFlag: () => null };
    made.advancement = { byId: Object.fromEntries(levels.map(level => [`at${level}`, { ...grant(`at${level}`, level), item: made }])) };
    return made;
  };
  class Manager {
    static forNewItem(actor, data) {
      const added = document(data.name, data.type, data.levels);
      const clone = memory([...actor.items, added]);
      clone.system.details.race = actor.system.details.race;
      const source = data.type === "class" ? clone.system.details.race : added;
      const steps = Object.values(source?.advancement.byId ?? {}).filter(row => row.level === (data.type === "class" ? 1 : 0))
        .map(advancement => ({ type: "forward", flow: { level: advancement.level, advancement, getAutomaticApplicationValue: async () => ({}) } }));
      return Object.assign(new Manager(), { clone, steps, index: 0 });
    }
    get step() { return this.steps[this.index]; }
    async render() {
      if (Hooks.call("dnd5e.preAdvancementManagerRender", this) === false) return;
      const { ability } = await this.step.flow.getAutomaticApplicationValue();
      if (ability) this.step.flow.advancement.value.ability = ability;
      this.index += 1;
      return this.render();
    }
    async close() {}
  }
  globalThis.dnd5e.applications = { advancement: { AdvancementManager: Manager } };
  const source = (name, type, levels) => ({ uuid: name, toObject: () => ({ name, type, system: {}, levels }) });
  const sources = { species: "reed", class: "guide" };
  const options = answers => ({ answers: new Map(answers), sources, registry: null });
  try {
    await body({ memory, document, options, species: async (levels, answers = []) => {
      const reading = await Choices.read(memory([]), source("Reedfolk", "race", levels), "species", options(answers));
      return { reading, first: await Choices.readFirstLevel(reading.actor, { ...options(answers), abilities: reading.abilities }) };
    } });
  } finally {
    globalThis.Hooks = hooksBefore;
    CONFIG.DND5E.abilities = abilitiesBefore;
    delete globalThis.dnd5e.applications;
  }
}

test("what the species itself gives at level 1 is asked with the species", async () => {
  await withSpeciesSteps(async ({ species }) => {
    const { reading, first } = await species([1]);
    assert.deepEqual(reading.questions, []);
    assert.deepEqual(first.questions.map(row => [row.key, row.complete]), [["species:reed/at1/1/ability", false]]);
    // An answered question is complete, and the class has nothing to add.
    const [key] = first.questions.map(row => row.key);
    assert.equal((await species([1], [[key, ["wis"]]])).first.questions[0].complete, true);
    // One ability for all spells of the species: asked once, answered or not.
    const both = await species([0, 1]);
    assert.deepEqual([both.reading.questions.length, both.first.questions.length], [1, 0]);
  });
});

test("something of the species that is still open with the class is asked in Class Features", async () => {
  await withSpeciesSteps(async ({ memory, document, options }) => {
    const open = async answers => {
      const folk = document("Reedfolk", "race", [1]);
      const session = new Session({ clone: memory([folk]), steps: [] }, { kind: "class", dry: true, ...options(answers) });
      const { ability } = await session._ItemGrant({ advancement: folk.advancement.byId.at1, level: 1, base: "species:reed/at1/1" });
      return { ability, question: [...session.questions.values()][0] };
    };
    const { question: asked } = await open([]);
    assert.deepEqual([asked.key, asked.complete], ["class:guide/species:reed/at1/1/ability", false]);
    const answered = await open([[asked.key, ["wis"]]]);
    assert.deepEqual([answered.ability, answered.question.complete], ["wis", true]);
    // The confirmed origin does not change with that answer, and an answer given with the species still counts.
    const state = { selectedSpeciesUuid: "reed", selectedClassUuid: "guide", choiceAnswers: [[asked.key, ["wis"]]] };
    assert.equal(Plan.originSignature(state), Plan.originSignature({ ...state, choiceAnswers: [] }));
    assert.notEqual(Plan.classSignature(state), Plan.classSignature({ ...state, choiceAnswers: [] }));
    assert.equal((await open([["species:reed/at1/1/ability", ["int"]]])).question.key, "species:reed/at1/1/ability");
    // The screen names the species, apart from the choices of the class.
    const own = { ...asked, key: "class:guide/a/1/t0", origin: undefined, title: "Skills", owners: [{ type: "class", name: "Guide", uuid: null }] };
    const column = await choiceColumn({ kind: "class", root: { type: "class", name: "Guide" }, questions: [asked, own], items: [], traits: [] });
    assert.deepEqual(column.groups.map(group => [group.title, group.fields.length]), [["Reedfolk Traits", 1], ["Proficiencies", 1]]);
    assert.equal(column.complete, false);
  });
});

/* ---------------- Screen ---------------- */

const option = (value, extra = {}) => ({ value, label: value, ...extra });
const root = { type: "race", name: "Rockfolk", img: "rock.webp", uuid: uuid("rock") };
const question = extra => ({ kind: "trait", title: "Skills", count: 2, optional: false, selected: [], complete: false, error: "", hint: "",
  key: "species:rock/a/0/t0", owners: [root], options: [option("Knots"), option("Bread"), option("Songs", { reason: "Already known" })], ...extra });

test("one column shows open choices, fills them and never offers a repeated option", async () => {
  const reading = (selected, complete) => ({ kind: "species", root, traits: [{ owners: [root], keys: ["languages:slate"] }], items: [],
    questions: [question({ selected, complete })] });
  const open = await choiceColumn(reading(["Knots"], false), { name: "Rockfolk" });
  assert.equal(open.left, 1);
  assert.equal(open.complete, false);
  const [field] = open.groups[0].fields;
  assert.equal(field.selects.length, 2);
  const second = field.selects[1].options[0].items;
  assert.deepEqual(second.map(row => row.disabled), [true, false, true]);
  assert.equal(second[2].label, "Songs — Already known");
  assert.equal(open.traits[0].text, "SLATE");
  const done = await choiceColumn(reading(["Knots", "Bread"], true), { name: "Rockfolk" });
  assert.equal(done.left, 0);
  assert.equal(done.groups[0].summary, "Knots, Bread");
});

test("the summary of a rules text has no markup", () => {
  assert.equal(plainSummary('<h3>Title</h3><p>Use @UUID[Compendium.a.b.Item.c]{Stone Skin} &amp; rest.</p>'), "Use Stone Skin & rest.");
  assert.ok(plainSummary(`<p>${"word ".repeat(200)}</p>`).length <= 231);
});

/* ---------------- Finish Character ---------------- */

test("a granted damage type that D&D5e does not define does not block the character", async () => {
  const check = async key => {
    const id = `Compendium.test.content.Item.${key.replace(":", "")}`;
    const system = { identifier: "bouncer", advancement: { a: { _id: "a", type: "Trait", level: 0, configuration: { mode: "default", grants: [key], choices: [] }, value: {} } } };
    SOURCES.set(id, { type: "feat", name: "Bouncer", system });
    const draft = new Draft();
    await draft.createEmbeddedDocuments("Item", [{ type: "feat", name: "Bouncer", system, _stats: { compendiumSource: id }, flags: { dnd5e: { sourceId: id } } }]);
    return (await Projection.scan(draft, registry)).map(issue => issue.kind);
  };
  assert.deepEqual(await check("dr:tumbling"), []);
  assert.deepEqual(await check("dr:ember"), ["trait-grant-missing"]);
});

test("a draft from before the spells moved to Class Features keeps its picks, and an incomplete one asks for the rest", async () => {
  const { SpellAccessService } = await import("../scripts/services/spell-access-service.mjs");
  const original = SpellAccessService.featureSpells;
  const older = async picks => {
    const draft = await built();
    await draft.createEmbeddedDocuments("Item", [{ _id: "lamps", type: "feat", name: "Order of Lamps", system: {}, flags: { [MODULE_ID]: {}, dnd5e: { sourceId: uuid("lamps") } } }]);
    SpellAccessService.featureSpells = async () => [{ itemId: "lamps", kind: "cantrips", title: "Cantrips", count: 2, groups: [] }];
    await set(draft, { featureSpells: false, spellAccess: { additionalCantrips: { lamps: picks } } });
    await Build.prepare({ uuid: "Actor.live" }, draft, registry);
    return draft;
  };
  try {
    const done = await older(["spark", "glow"]);
    assert.deepEqual(Plan.featureSpells(state(done), uuid("lamps"), "cantrips"), ["spark", "glow"]);
    assert.equal(Plan.classApplied(done, state(done)), true);
    const open = await older(["spark"]);
    assert.deepEqual(Plan.featureSpells(state(open), uuid("lamps"), "cantrips"), ["spark"]);
    assert.equal(Plan.classApplied(open, state(open)), false);
  } finally { SpellAccessService.featureSpells = original; }
});
