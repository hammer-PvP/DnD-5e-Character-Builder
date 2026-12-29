import assert from "node:assert/strict";
import test from "node:test";
import "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

// All names and data are invented. The manager below repeats only how D&D5e
// applies and records an ItemChoice; it is not D&D5e.
const clone = value => value === undefined ? undefined : structuredClone(value);
let sequence = 0;
foundry.utils.randomID = () => `id${String(++sequence).padStart(14, "0")}`;
globalThis.HTMLElement = class {};
globalThis.document = { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
foundry.data.operators = { ForcedReplacement: { create: value => value } };
const hooks = new Map();
Hooks.on = (name, handler) => { (hooks.get(name) ?? hooks.set(name, new Set()).get(name)).add(handler); return handler; };
Hooks.off = (name, handler) => hooks.get(name)?.delete(handler);
Hooks.callAll = (name, ...args) => { for (const handler of [...hooks.get(name) ?? []]) handler(...args); return true; };

class Collection extends Array {
  static get [Symbol.species]() { return Array; }
  get(id) { return this.find(row => row.id === id); }
}
class FakeItem {
  constructor(data, actor) { this.source = { system: {}, flags: {}, effects: [], ...clone(data) }; this.actor = this.parent = actor; }
  get id() { return this.source._id; }
  get type() { return this.source.type; }
  get name() { return this.source.name; }
  get img() { return ""; }
  get system() { return this.source.system; }
  get flags() { return this.source.flags; }
  get effects() { return this.source.effects; }
  getFlag(scope, key) { return this.flags[scope]?.[key]; }
  toObject() { return clone(this.source); }
  async update(data) { this.source.system.advancement = clone(data["system.advancement"]); }
}
class FakeActor {
  constructor(rows, { prof = 2 } = {}) {
    this.items = new Collection();
    for (const row of rows) this.items.push(new FakeItem(row, this));
    this.system = { details: { level: 1 }, attributes: { prof } };
  }
  getFlag() { return null; }
}

const spell = (id, level) => ({ uuid: `Compendium.test.spells.Item.${id}`, type: "spell", name: id, img: "", system: { identifier: id, level } });
const CANTRIPS = ["ash", "bog", "clay", "dew", "elm"].map(id => spell(id, 0));
const SEVENTH = ["fog", "gale"].map(id => spell(id, 7));
const EIGHTH = ["hail", "iris"].map(id => spell(id, 8));
const feature = (id, subtype, value = "class", prerequisites = {}) => ({ uuid: `Compendium.test.features.Item.${id}`, type: "feat", name: id, img: "",
  system: { identifier: id, type: { value, subtype }, prerequisites, description: { value: `About ${id}` },
    assertPrerequisites: (_actor, { level }) => level >= (prerequisites.level ?? 0) || [`Needs level ${prerequisites.level}`] } });
const STANCES = [feature("low", "stance"), feature("tall", "stance"), feature("wide", "stance"), feature("last", "stance", "class", { level: 9 })];
const OTHER = [feature("low-odd", "stance", "feat"), feature("jump", "leap")];
const BREWS = ["amber", "brine", "cinder", "dusk", "ember"].map(id => ({ uuid: `Compendium.test.brews.Item.${id}`, type: "consumable", name: id, img: "", system: { identifier: id } }));
const spells = [...CANTRIPS, ...SEVENTH, ...EIGHTH, ...STANCES, ...OTHER, ...BREWS];
globalThis.fromUuid = async uuid => spells.find(row => row.uuid === uuid) ?? null;
const uuid = id => spells.find(row => row.name === id).uuid;

const choice = (id, pool, level, choices, value = {}) => ({ _id: id, type: "ItemChoice", title: id, value,
  configuration: { type: "spell", allowDrops: false, pool: pool.map(row => ({ uuid: row.uuid })), choices,
    restriction: { level: String(level), list: ["class:seer"] }, spell: { ability: ["wis"], method: "atwill", prepared: 1 } } });
const swapOnly = { count: null, replacement: true };
const known = (id, level, origin) => ({ _id: `${id}0000000000000000`.slice(0, 16), type: "spell", name: id, system: { identifier: id, level, sourceItem: "class:seer" },
  flags: { dnd5e: { sourceId: uuid(id), advancementOrigin: origin } } });
const ash = known("ash", 0, "seerClass0000000.cantrips");
const bog = known("bog", 0, "seerClass0000000.cantrips");
const seer = (value = { added: { 1: { [ash._id]: uuid("ash"), [bog._id]: uuid("bog") } }, ability: "wis" }) => ({
  _id: "seerClass0000000", type: "class", name: "Seer", system: { identifier: "seer", levels: 4, advancement: { cantrips: choice("cantrips", CANTRIPS, 0,
    { 1: { count: 2, replacement: false }, 2: { count: 0, replacement: true }, 4: { count: 1, replacement: true }, 5: { count: 0, replacement: true } }, value) } } });

let managers = 0;
class FakeManager {
  constructor(actor) {
    managers++;
    this.actor = actor;
    this.steps = [];
    this.clone = new FakeActor(actor.items.map(row => row.toObject()));
  }
  static flowsForLevel(item, level) {
    return Object.values(item.system.advancement ?? {}).filter(row => row.configuration.choices[level])
      .map(row => ({ level, item, advancement: { id: row._id, item, value: row.value, configuration: row.configuration } }));
  }
  async render() {
    for (const { flow: { level, item, advancement: { value }, getAutomaticApplicationValue } } of this.steps) {
      const { selected, replace, ability } = await getAutomaticApplicationValue();
      value.ability = ability;
      let first;
      for (const source of selected) {
        const document = spells.find(row => row.uuid === source);
        const id = foundry.utils.randomID();
        first ??= id;
        this.clone.items.push(new FakeItem({ _id: id, type: document.type, name: document.name, system: { ...JSON.parse(JSON.stringify(document.system)), sourceItem: "class:seer" },
          flags: { dnd5e: { sourceId: source, advancementOrigin: `${item.id}.${Object.keys(item.system.advancement)[0]}` } } }, this.clone));
        ((value.added ??= {})[level] ??= {})[id] = source;
      }
      if (!replace) continue;
      const from = Object.entries(value.added).find(([, rows]) => replace in rows)[0];
      this.clone.items.splice(this.clone.items.findIndex(row => row.id === replace), 1);
      (value.replaced ??= {})[level] = { level: Number(from), original: replace, replacement: first };
    }
    this.actor.items = new Collection();
    for (const row of this.clone.items) this.actor.items.push(new FakeItem(row.toObject(), this.actor));
    Hooks.callAll("dnd5e.advancementManagerComplete", this);
  }
}
globalThis.dnd5e = { applications: { advancement: { AdvancementManager: FakeManager } } };

const { ManagedAdvancementRegistry } = await import("../scripts/services/managed-advancement-registry.mjs");
const { NativeItemChoiceService } = await import("../scripts/services/native-item-choice-service.mjs");
const { ItemChoiceIntegrityService } = await import("../scripts/services/item-choice-integrity-service.mjs");
const { ArchcasterPreparationService } = await import("../scripts/services/archcaster-preparation-service.mjs");
const { SourceRegistry } = await import("../scripts/services/source-registry.mjs");

const registry = { isUuidAllowed: () => true, preferOptions: rows => rows, allOptionsByType: type => spells.filter(row => row.type === type),
  spellListCandidates: list => list?.candidates ?? [] };
const form = values => ({ get: key => values[key] ?? null, getAll: key => [values[key] ?? []].flat() });
const build = (draft, level) => NativeItemChoiceService.buildContext(draft, draft.items.get("seerClass0000000"), registry, level);
const apply = (draft, level, values) => NativeItemChoiceService.apply(draft, draft.items.get("seerClass0000000"), registry, form(values), level);
const CLASS_SWAP = "levelUp.nativeChoice.seerClass0000000.cantrips";

test("only complete class choices with a swap leave the native window", () => {
  const cls = { type: "class", system: { identifier: "seer" } };
  const handler = (record, owner = cls, workflow = "levelUp") =>
    ManagedAdvancementRegistry.descriptor(record, { owner, classIdentifier: "seer", workflow })?.handler;
  const base = () => choice("x", CANTRIPS, 0, { 1: { count: 2 }, 2: swapOnly });
  assert.equal(handler(base()), "native-item-choice");
  assert.equal(handler(base(), { type: "feat", system: { type: { value: "class" } } }), "native-item-choice");
  assert.equal(handler(base(), cls, "creation"), undefined);
  assert.equal(handler(base(), { type: "feat", system: { type: { value: "feat" } } }), undefined);
  const variants = { pool: [], type: "", choices: { 1: { count: 2 } }, restriction: { level: "available" }, spell: { ability: ["wis", "int"] } };
  for (const [key, value] of Object.entries(variants)) {
    const record = base();
    record.configuration[key] = value;
    assert.equal(handler(record), undefined, key);
  }

  const feat = { type: "feat", system: { identifier: "stances", type: { value: "class" } } };
  const other = (type, changes) => {
    const record = base();
    Object.assign(record.configuration, { type, pool: [], allowDrops: true, restriction: {}, spell: null }, changes);
    return record;
  };
  const stance = { restriction: { type: "class", subtype: "stance" } };
  assert.equal(handler(other("feat", stance), feat), "native-item-choice");
  assert.equal(handler(other("feat", { restriction: { type: "class" } }), feat), undefined);
  assert.equal(handler(other("feat", { pool: [{ uuid: "x" }], allowDrops: false }), feat), "native-item-choice");
  assert.equal(handler(other("consumable", { pool: [{ uuid: "x" }], allowDrops: false }), { type: "subclass", system: {} }), "native-item-choice");
  assert.equal(handler(other("consumable", { pool: [{ uuid: "x" }] }), { type: "subclass", system: {} }), undefined);
  assert.equal(handler(other("spell", { restriction: { level: "0", list: ["class:seer"] } }), feat), "native-item-choice");
  assert.equal(handler(other("spell", { restriction: { level: "0", list: ["class:seer"] } }), cls), undefined);
});

test("choices that already had their own Character Builder screen keep it", () => {
  const record = (type, restriction) => ({ type: "ItemChoice", configuration: { type, pool: [], allowDrops: true, restriction,
    choices: { 1: { count: 1 }, 2: swapOnly } } });
  const owner = identifier => ({ type: "feat", system: { identifier, type: { value: "class" } } });
  const handler = (row, identifier, classIdentifier) => ManagedAdvancementRegistry.descriptor(row, { owner: owner(identifier), classIdentifier })?.handler;
  const invocation = record("feat", { type: "class", subtype: "eldritchInvocation" });
  const metamagic = record("feat", { type: "class", subtype: "metamagic" });
  const arcanum = record("spell", { level: "6", list: ["class:warlock"] });
  assert.equal(handler(invocation, "eldritch-invocations", "warlock"), "warlock-invocations");
  assert.equal(handler(metamagic, "metamagic", "sorcerer"), "sorcerer-metamagic");
  assert.equal(handler(arcanum, "mystic-arcanum", "warlock"), "feature-spells");
  // While another class of the same character advances, nobody asks for them.
  for (const [row, identifier] of [[invocation, "eldritch-invocations"], [metamagic, "metamagic"], [arcanum, "mystic-arcanum"]]) {
    assert.equal(handler(row, identifier, "seer"), undefined);
  }
});

const itemChoice = (id, configuration, value = {}) => ({ _id: id, type: "ItemChoice", value, configuration: { allowDrops: true, pool: [], spell: null, ...configuration } });
const owned = (document, id, origin) => ({ _id: id, type: document.type, name: document.name, system: { identifier: document.system.identifier, description: { value: "" } },
  flags: { dnd5e: { sourceId: document.uuid, advancementOrigin: origin } } });
const stances = value => ({ _id: "stances000000000", type: "feat", name: "Stances", flags: { dnd5e: { advancementOrigin: "seerClass0000000.grant" } },
  system: { identifier: "stances", type: { value: "class" }, advancement: { pick: itemChoice("pick", { type: "feat",
    restriction: { type: "class", subtype: "stance" }, choices: { 1: { count: 1 }, 2: swapOnly, 7: { count: 1, replacement: true } } }, value) } } });
const LOW = "low0000000000000";
const withStance = () => new FakeActor([seer(), stances({ added: { 1: { [LOW]: STANCES[0].uuid } } }), owned(STANCES[0], LOW, "stances000000000.pick")]);
const STANCE = "stances000000000.pick";

test("a feature choice without a pool offers what its restriction describes", async () => {
  CONFIG.DND5E.featureTypes = { class: { subtypes: { stance: "Stance" } } };
  const draft = withStance();
  const { swaps, sections, complete } = await build(draft, 2);
  assert.deepEqual([sections.length, complete, swaps.length], [0, true, 1]);
  assert.equal(swaps[0].title, "Optional Stance Swap — Stances");
  assert.deepEqual(swaps[0].existing.map(row => row.name), ["low"]);
  assert.deepEqual(swaps[0].options.map(row => [row.name, row.reason]), [["tall", ""], ["wide", ""], ["last", "Needs level 9"]]);
  managers = 0;
  await apply(draft, 2, {});
  assert.equal(managers, 0);
  const swap = add => ({ [swaps[0].removeField]: `${STANCE}|${LOW}`, [swaps[0].addField]: add && `${STANCE}|Compendium.test.features.Item.${add}` });
  await assert.rejects(apply(draft, 2, swap("last")), /do not match/);
  await assert.rejects(apply(draft, 2, swap("")), /both sides/);
  await apply(draft, 2, swap("wide"));
  assert.deepEqual(draft.items.filter(row => row.system.identifier !== "stances" && row.type === "feat").map(row => row.name), ["wide"]);
  assert.equal(draft.items.get("stances000000000").system.advancement.pick.value.replaced[2].original, LOW);
});

test("a cantrip swap that only the text of a style gives appears with the other cantrip swaps", async () => {
  const style = words => ({ _id: "style00000000000", type: "feat", name: "Seer Style", flags: { dnd5e: { advancementOrigin: "seerClass0000000.grant" } },
    system: { identifier: "seer-style", type: { value: "feat", subtype: "fightingStyle" }, description: { value: words },
      advancement: { gift: { ...choice("gift", CANTRIPS, 0, { 1: { count: 1 } }, { added: { 1: { elm0000000000000: uuid("elm") } }, ability: "cha" }) } } } });
  const elm = known("elm", 0, "style00000000000.gift");
  const words = "Wisdom is your spellcasting ability for them. Whenever you gain a Seer level, you can replace one of these cantrips with another Seer cantrip.";
  const draft = new FakeActor([seer(), ash, bog, style(words), elm]);
  const { cantripSwaps } = await build(draft, 2);
  assert.deepEqual(cantripSwaps.map(row => [row.reason, row.existing.map(entry => entry.name)]), [["Seer", ["ash", "bog"]], ["Seer Style", ["elm"]]]);
  const [, swap] = cantripSwaps;
  await apply(draft, 2, { [swap.removeField]: `style00000000000.gift|${elm._id}`, [swap.addField]: `style00000000000.gift|${uuid("clay")}` });
  assert.deepEqual(draft.items.filter(row => row.type === "spell").map(row => row.name).sort(), ["ash", "bog", "clay"]);
  assert.equal(draft.items.get("style00000000000").system.advancement.gift.value.ability, "wis");
  assert.deepEqual((await build(new FakeActor([seer(), ash, bog, style("Nothing to swap."), elm]), 2)).cantripSwaps.map(row => row.reason), ["Seer"]);
});

test("new features and a swap of the same level are one answer", async () => {
  const draft = withStance();
  const context = await build(draft, 7);
  assert.equal(context.complete, false);
  const id = name => `Compendium.test.features.Item.${name}`;
  await apply(draft, 7, { [context.sections[0].field]: id("tall"), [context.swaps[0].removeField]: `${STANCE}|${LOW}`, [context.swaps[0].addField]: `${STANCE}|${id("wide")}` });
  assert.deepEqual(draft.items.filter(row => row.type === "feat").map(row => row.name).sort(), ["Stances", "tall", "wide"]);
});

test("a listed item can be locked by its source module and a used-up one is not offered again", async () => {
  const { MixtureLockService } = await import("../scripts/services/mixture-lock-service.mjs");
  const [amber, brine] = BREWS;
  const draft = new FakeActor([seer(), { _id: "brewer0000000000", type: "subclass", name: "Brewer", system: { identifier: "brewer", classIdentifier: "seer",
    advancement: { brews: itemChoice("brews", { type: "consumable", allowDrops: false, restriction: {}, pool: BREWS.map(row => ({ uuid: row.uuid })),
      choices: { 3: { count: 2 }, 4: swapOnly, 13: { count: 1, replacement: true } } }, { added: { 3: { amber00000000000: amber.uuid, brine00000000000: brine.uuid } } }) } } },
    owned(amber, "amber00000000000", "brewer0000000000.brews")]);
  game.modules.set("phantyr-mecanicas", { active: true });
  await MixtureLockService.ready(async () => ({ mixtureLocked: (advancement, level, uuid) =>
    advancement.item.system.identifier === "brewer" && uuid.endsWith("ember") && level < 13 }));
  try {
    const { swaps: [swap] } = await build(draft, 4);
    assert.deepEqual(swap.existing.map(row => row.name), ["amber"]);
    assert.deepEqual(swap.options.map(row => [row.name, Boolean(row.reason)]), [["cinder", false], ["dusk", false], ["ember", true]]);
    assert.deepEqual((await build(draft, 13)).sections[0].items.map(row => Boolean(row.reason)), [false, false, false]);
  } finally {
    game.modules.delete("phantyr-mecanicas");
    await MixtureLockService.ready();
  }
  assert.equal((await build(draft, 4)).swaps[0].options.some(row => row.reason), false);
});

test("an open spell choice of a feature reads its spell list", async () => {
  dnd5e.registry = { spellLists: { forType: (type, id) => ({ candidates: type === "class" && id === "mage" ? [CANTRIPS[0], CANTRIPS[2], SEVENTH[0]] : [] }) } };
  const feat = { _id: "voidling00000000", type: "feat", name: "Voidling", flags: { dnd5e: { advancementOrigin: "seerClass0000000.grant" } },
    system: { identifier: "voidling", type: { value: "class" }, advancement: { pick: itemChoice("pick", { type: "spell", spell: { ability: ["wis"] },
      restriction: { level: "0", list: ["class:mage"] }, choices: { 2: { count: 1 }, 3: swapOnly } }) } } };
  const { sections } = await build(new FakeActor([seer(), ash, feat]), 2);
  assert.deepEqual(sections.find(row => row.title === "Voidling").items.map(row => row.name), ["clay"]);
});

test("a half-filled swap says what is missing", async () => {
  const { swapReason } = await import("../scripts/utils/level-up-form.mjs");
  const none = { value: "", textContent: "No replacement" };
  assert.equal(swapReason(none, none), "");
  assert.equal(swapReason({ value: "a" }, { value: "b" }), "");
  assert.match(swapReason({ value: "a", textContent: "Low" }, none), /^Low is only half of a swap\. Choose what takes its place/);
  assert.match(swapReason(none, { value: "b", textContent: "Tall — note", dataset: { baseLabel: "Tall" } }), /^Tall is only half of a swap\. Choose what it replaces/);
});

test("a level with only a swap needs no answer and opens nothing", async () => {
  const draft = new FakeActor([seer(), ash, bog]);
  const context = await build(draft, 2);
  assert.deepEqual([context.active, context.complete, context.sections.length], [true, true, 0]);
  assert.deepEqual(context.swaps[0].existing.map(row => row.name), ["ash", "bog"]);
  assert.deepEqual(context.swaps[0].options.map(row => row.name), ["clay", "dew", "elm"]);
  const before = JSON.stringify(draft.items.map(row => row.toObject()));
  managers = 0;
  assert.deepEqual((await apply(draft, 2, {})).createdItemIds, []);
  assert.equal(managers, 0);
  assert.equal(JSON.stringify(draft.items.map(row => row.toObject())), before);
});

test("a new cantrip and a swap are saved together in the native history", async () => {
  const draft = new FakeActor([seer(), ash, bog]);
  assert.equal((await build(draft, 4)).complete, false);
  const swap = { [`${CLASS_SWAP}.remove`]: `seerClass0000000.cantrips|${ash._id}`, [`${CLASS_SWAP}.with`]: `seerClass0000000.cantrips|${uuid("dew")}` };
  const pick = "levelUp.nativeChoice.add.seerClass0000000.cantrips";
  await assert.rejects(apply(draft, 4, swap), /exactly 1/);
  await assert.rejects(apply(draft, 4, { ...swap, [pick]: uuid("dew") }), /only once/);
  await assert.rejects(apply(draft, 4, { ...swap, [`${CLASS_SWAP}.with`]: "", [pick]: uuid("clay") }), /both sides/);
  await assert.rejects(apply(draft, 4, { [pick]: uuid("bog") }), /exactly 1/);

  const result = await apply(draft, 4, { ...swap, [pick]: uuid("clay") });
  assert.equal(result.createdItemIds.length, 2);
  assert.deepEqual(draft.items.filter(row => row.type === "spell").map(row => row.name).sort(), ["bog", "clay", "dew"]);
  const cls = draft.items.get("seerClass0000000");
  const record = cls.system.advancement.cantrips;
  assert.equal(record.value.replaced[4].original, ash._id);
  assert.equal(draft.items.get(record.value.replaced[4].replacement).name, "dew");
  const selections = ItemChoiceIntegrityService.selections(draft, cls, record);
  assert.deepEqual([selections.valid.size, selections.invalid.length], [3, 0]);

  const done = await build(draft, 4);
  assert.equal(done.active, false);
  assert.deepEqual((await build(draft, 5)).swaps[0].existing.map(row => row.name).sort(), ["bog", "clay", "dew"]);
});

test("Legacy features share one swap per level and never mix spell levels", async () => {
  const legacy = (id, identifier, pool, level, first) => ({ _id: id, type: "feat", name: identifier,
    system: { identifier, type: { value: "class" }, advancement: { pick: choice("pick", pool, level, { [first]: { count: 1 }, 16: swapOnly },
      first === 16 ? {} : { added: { [first]: { [known(pool[0].name, level)._id]: pool[0].uuid } } }) } },
    flags: { dnd5e: { advancementOrigin: "seerClass0000000.grant" } } });
  const draft = new FakeActor([seer(), legacy("legacySeven00000", "legado-ancestral-7-x", SEVENTH, 7, 13), legacy("legacyEight00000", "legado-ancestral-8-x", EIGHTH, 8, 15),
    known("fog", 7, "legacySeven00000.pick"), known("hail", 8, "legacyEight00000.pick")]);
  const { swaps } = await build(draft, 16);
  assert.equal(swaps.length, 1);
  assert.deepEqual(swaps[0].existing.map(row => [row.name, row.level]), [["fog", 7], ["hail", 8]]);
  const remove = swaps[0].existing[0].value;
  const [gale, iris] = swaps[0].options.map(row => row.value);
  await assert.rejects(apply(draft, 16, { [swaps[0].removeField]: remove, [swaps[0].addField]: iris }), /do not match/);
  await apply(draft, 16, { [swaps[0].removeField]: remove, [swaps[0].addField]: gale });
  assert.deepEqual(draft.items.filter(row => row.type === "spell").map(row => row.name).sort(), ["gale", "hail"]);
});

test("a listed spell is found by document ID when the enabled book renamed it", () => {
  const catalog = new SourceRegistry();
  const add = (id, identifier, pack = "book.spells", type = "spell") => {
    const option = { id, uuid: `Compendium.${pack}.Item.${id}`, identifier, type, packCollection: pack, sourceRank: 0, system: { identifier, level: 2 } };
    catalog.byUuid.set(option.uuid, option);
    catalog.byKey.set(`${type}:${identifier}`, [...catalog.byKey.get(`${type}:${identifier}`) ?? [], option]);
  };
  catalog.isUuidAllowed = value => !value.startsWith("Compendium.off.");
  add("arrow00000000000", "moras-sour-arrow");
  add("arrow00000000000", "sour-arrow", "off.spells");
  add("mist000000000000", "mist");
  add("mist000000000001", "mist-copy");
  const list = rows => ({ indexes: rows.map(([id, identifier, level]) => ({ uuid: `Compendium.off.spells.Item.${id}`, system: { identifier, level } })) });
  const found = rows => catalog.spellListCandidates(list(rows)).map(row => row.identifier);
  assert.deepEqual(found([["arrow00000000000", "sour-arrow"]]), ["moras-sour-arrow"]);
  assert.deepEqual(found([["arrow00000000000", "sour-arrow", 2]]), ["moras-sour-arrow"]);
  assert.deepEqual(found([["arrow00000000000", "sour-arrow", 3]]), []);
  // The listed identifier always comes first.
  assert.deepEqual(found([["mist000000000001", "mist"]]), ["mist"]);
});

test("the Archcaster bonus becomes new prepared-spell choices", async () => {
  game.modules.set("phantyr-mecanicas", { active: true });
  await ArchcasterPreparationService.ready(async () => ({ preparationTargets: actor => actor.items.filter(row => row.type === "class").map(row => ({ id: row.id, label: row.name })) }));
  const cls = (id, effects = []) => ({ _id: id, type: "class", name: id, system: { identifier: id }, effects });
  const feat = { _id: "feat", type: "feat", name: "Arch", system: { identifier: "arquiconjurador" }, effects: [{ flags: { [MODULE_ID]: { sourceFeatMarker: true } } }] };
  const bonus = { flags: { "phantyr-mecanicas": { archcasterPreparation: { featId: "feat" } } } };
  const increase = (before, after, id = "seer") => ArchcasterPreparationService.preparedIncrease(before.items.get(id), before, after.items.get(id), after);

  const plain = new FakeActor([cls("seer")], { prof: 4 });
  assert.deepEqual(increase(plain, new FakeActor([cls("seer")], { prof: 5 })), { count: 0, conditional: 0 });
  assert.deepEqual(increase(plain, new FakeActor([cls("seer"), feat], { prof: 4 })), { count: 4, conditional: 0 });
  assert.deepEqual(increase(plain, new FakeActor([cls("seer"), cls("bard"), feat], { prof: 4 })), { count: 0, conditional: 4 });
  const boosted = prof => new FakeActor([cls("seer", [bonus]), cls("bard"), feat], { prof });
  assert.deepEqual(increase(boosted(4), boosted(4)), { count: 0, conditional: 0 });
  assert.deepEqual(increase(boosted(4), boosted(5)), { count: 1, conditional: 0 });
  assert.deepEqual(increase(boosted(4), boosted(5), "bard"), { count: 0, conditional: 0 });
});

test("the Level Up screen counts the bonus and keeps the swaps optional", async () => {
  const { LevelUpRulesService } = await import("../scripts/services/level-up-rules-service.mjs");
  const { LevelUpDraftManager } = await import("../scripts/services/level-up-draft-manager.mjs");
  CONFIG.DND5E.spellcasting = { runes: { slots: false, prepares: true, getAvailableLevels: () => [1] } };
  CONFIG.DND5E.spellProgression = { runes: { type: "runes" } };
  // Nine spells on the list, six of them prepared: every place of level 4, with the bonus.
  const list = ["alder", "birch", "cedar", "ebony", "fern", "gorse", "hazel", "ivy", "juniper"].map(id => spell(id, 1));
  const catalog = new SourceRegistry();
  for (const option of list) {
    catalog.byUuid.set(option.uuid, option);
    catalog.byKey.set(`spell:${option.name}`, [option]);
  }
  catalog.isUuidAllowed = () => true;
  dnd5e.registry = { spellLists: { ready: true, forType: () => ({ indexes: list.map(({ uuid, system }) => ({ uuid, system })) }) } };
  const prepared = list.slice(0, 6).map(({ name }) => ({ _id: `${name}0000000000000000`.slice(0, 16), type: "spell", name,
    system: { identifier: name, level: 1, sourceItem: "class:seer", method: "runes", prepared: 1 } }));
  const character = (levels, prof) => {
    const cls = seer();
    Object.assign(cls.system, { levels, spellcasting: { progression: "runes", ability: "wis", preparation: { formula: "@scale.seer.max-prepared" } } });
    cls.system.advancement.scale = { _id: "scale", type: "ScaleValue", configuration: { identifier: "max-prepared", scale: { 1: { value: 4 }, 5: { value: 6 } } } };
    cls.effects = [{ flags: { "phantyr-mecanicas": { archcasterPreparation: { featId: "feat" } } } }];
    return new FakeActor([cls, ash, bog, ...prepared], { prof });
  };
  const original = LevelUpDraftManager.getState;
  LevelUpDraftManager.getState = () => ({ nativeComplete: true, selectedClassId: "seerClass0000000", sourceClassLevel: 4, targetClassLevel: 5, targetCharacterLevel: 5 });
  try {
    const context = await LevelUpRulesService.buildContext(character(4, 2), character(5, 3), catalog);
    // Two from the class table and one because the proficiency bonus went up.
    assert.equal(context.spellCount, 3);
    assert.equal(context.hasChoices, true);
    assert.equal(context.nativeChoices.complete, true);
  } finally { LevelUpDraftManager.getState = original; }
});

test("classes that prepare from their whole list get back the place of a spell that became Always Prepared", async () => {
  const { LevelUpRulesService } = await import("../scripts/services/level-up-rules-service.mjs");
  const { LevelUpDraftManager } = await import("../scripts/services/level-up-draft-manager.mjs");
  dnd5e.registry = { spellLists: { ready: true, forType: () => ({ indexes: [] }) } };
  const original = LevelUpDraftManager.getState;
  const count = async (identifier, previousPrepared) => {
    const character = levels => new FakeActor([{ _id: "halfClass0000000", type: "class", name: identifier, system: { identifier, levels,
      spellcasting: { progression: "none", ability: "cha" },
      advancement: { scale: { _id: "scale", type: "ScaleValue", configuration: { identifier: "max-prepared", scale: { 1: { value: 2 }, 2: { value: 3 } } } } } } }]);
    LevelUpDraftManager.getState = () => ({ nativeComplete: true, additionalComplete: true, selectedClassId: "halfClass0000000", sourceClassLevel: 1, targetClassLevel: 2, targetCharacterLevel: 2,
      alwaysPreparedSpellReconciliation: { items: [{ classIdentifier: identifier, previousPrepared, canonicalItemId: "smite" }] } });
    return (await LevelUpRulesService.buildContext(character(1), character(2), new SourceRegistry())).spellCount;
  };
  try {
    for (const identifier of ["paladin", "ranger", "cleric"]) {
      assert.equal(await count(identifier, 0), 1, identifier);
      assert.equal(await count(identifier, 1), 2, identifier);
    }
  } finally { LevelUpDraftManager.getState = original; }
});

test("a swap that only the text gives comes back on every later level", async () => {
  const words = "Whenever you gain a Seer level, you can replace one of these cantrips with another Seer cantrip.";
  const elm = known("elm", 0, "style00000000000.gift");
  // The data of level 2 is what Character Builder wrote when it applied the swap of that level.
  const gift = { ...choice("gift", CANTRIPS, 0, { 1: { count: 1 }, 2: { count: null, replacement: true } }, { added: { 1: { elm0000000000000: uuid("elm") } } }) };
  const style = { _id: "style00000000000", type: "feat", name: "Seer Style", flags: { dnd5e: { advancementOrigin: "seerClass0000000.grant" } },
    system: { identifier: "seer-style", type: { value: "feat", subtype: "fightingStyle" }, description: { value: words }, advancement: { gift } } };
  assert.deepEqual((await build(new FakeActor([seer(), style, elm]), 3)).cantripSwaps.map(row => row.reason), ["Seer Style"]);
});

test("a feat whose text allows one spell swap per level has a single swap for all of its spells", async () => {
  const words = "Whenever you gain a new level, you can replace one of the spells you chose for this feat with a different spell of the same level from the chosen spell list.";
  const own = (id, level) => known(id, level, `sage000000000000.${level ? "spell" : "cantrip"}`);
  const [ashes, foggy] = [own("ash", 0), own("fog", 7)];
  const feat = text => ({ _id: "sage000000000000", type: "feat", name: "Road Sage", flags: {},
    system: { identifier: "road-sage", type: { value: "feat", subtype: "origin" }, description: { value: text }, advancement: {
      cantrip: choice("cantrip", CANTRIPS, 0, { 0: { count: 1, replacement: true } }, { added: { 0: { [ashes._id]: uuid("ash") } } }),
      spell: choice("spell", SEVENTH, 7, { 0: { count: 1, replacement: true } }, { added: { 0: { [foggy._id]: uuid("fog") } } }) } } });
  const draft = new FakeActor([seer(), feat(words), ashes, foggy]);
  const { otherSwaps } = await build(draft, 2);
  assert.deepEqual(otherSwaps.map(row => [row.reason, row.spell, row.existing.map(entry => [entry.name, entry.level])]), [["Road Sage", true, [["ash", 0], ["fog", 7]]]]);
  const [swap] = otherSwaps;
  await assert.rejects(apply(draft, 2, { [swap.removeField]: `sage000000000000.spell|${foggy._id}`, [swap.addField]: `sage000000000000.cantrip|${uuid("bog")}` }), /do not match/);
  await apply(draft, 2, { [swap.removeField]: `sage000000000000.spell|${foggy._id}`, [swap.addField]: `sage000000000000.spell|${uuid("gale")}` });
  assert.deepEqual(draft.items.filter(row => row.type === "spell").map(row => row.name).sort(), ["ash", "gale"]);
  assert.deepEqual((await build(new FakeActor([seer(), feat("Nothing to swap."), ashes, foggy]), 2)).otherSwaps, []);
});
