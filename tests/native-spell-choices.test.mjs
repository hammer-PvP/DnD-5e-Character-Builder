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
const spells = [...CANTRIPS, ...SEVENTH, ...EIGHTH];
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
      .map(row => ({ level, item, advancement: { id: row._id, value: row.value, configuration: row.configuration } }));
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
        this.clone.items.push(new FakeItem({ _id: id, type: "spell", name: document.name, system: { ...document.system, sourceItem: "class:seer" },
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
const { NativeSpellChoiceService } = await import("../scripts/services/native-spell-choice-service.mjs");
const { ItemChoiceIntegrityService } = await import("../scripts/services/item-choice-integrity-service.mjs");
const { ArchcasterPreparationService } = await import("../scripts/services/archcaster-preparation-service.mjs");
const { SourceRegistry } = await import("../scripts/services/source-registry.mjs");

const registry = { isUuidAllowed: () => true };
const form = values => ({ get: key => values[key] ?? null, getAll: key => [values[key] ?? []].flat() });
const build = (draft, level) => NativeSpellChoiceService.buildContext(draft, draft.items.get("seerClass0000000"), registry, level);
const apply = (draft, level, values) => NativeSpellChoiceService.apply(draft, draft.items.get("seerClass0000000"), registry, form(values), level);
const CLASS_SWAP = "levelUp.nativeSpell.seerClass0000000.cantrips";

test("only closed class spell choices with a swap leave the native window", () => {
  const cls = { type: "class", system: { identifier: "seer" } };
  const handler = (record, owner = cls, workflow = "levelUp") =>
    ManagedAdvancementRegistry.descriptor(record, { owner, classIdentifier: "seer", workflow })?.handler;
  const base = () => choice("x", CANTRIPS, 0, { 1: { count: 2 }, 2: swapOnly });
  assert.equal(handler(base()), "native-spell-choice");
  assert.equal(handler(base(), { type: "feat", system: { type: { value: "class" } } }), "native-spell-choice");
  assert.equal(handler(base(), cls, "creation"), undefined);
  assert.equal(handler(base(), { type: "feat", system: { type: { value: "feat" } } }), undefined);
  const variants = { pool: [], type: "feat", choices: { 1: { count: 2 } }, restriction: { level: "available" }, spell: { ability: ["wis", "int"] } };
  for (const [key, value] of Object.entries(variants)) {
    const record = base();
    record.configuration[key] = value;
    assert.equal(handler(record), undefined, key);
  }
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
  const pick = "levelUp.nativeSpell.add.seerClass0000000.cantrips";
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
  dnd5e.registry = { spellLists: { ready: true, forType: () => ({ indexes: [] }) } };
  const character = (levels, prof) => {
    const cls = seer();
    Object.assign(cls.system, { levels, spellcasting: { progression: "runes", ability: "wis", preparation: { formula: "@scale.seer.max-prepared" } } });
    cls.system.advancement.scale = { _id: "scale", type: "ScaleValue", configuration: { identifier: "max-prepared", scale: { 1: { value: 4 }, 5: { value: 6 } } } };
    cls.effects = [{ flags: { "phantyr-mecanicas": { archcasterPreparation: { featId: "feat" } } } }];
    return new FakeActor([cls, ash, bog], { prof });
  };
  const original = LevelUpDraftManager.getState;
  LevelUpDraftManager.getState = () => ({ nativeComplete: true, selectedClassId: "seerClass0000000", sourceClassLevel: 4, targetClassLevel: 5, targetCharacterLevel: 5 });
  try {
    const context = await LevelUpRulesService.buildContext(character(4, 2), character(5, 3), new SourceRegistry());
    // Two from the class table and one because the proficiency bonus went up.
    assert.equal(context.spellCount, 3);
    assert.equal(context.hasChoices, true);
    assert.equal(context.nativeSpells.complete, true);
  } finally { LevelUpDraftManager.getState = original; }
});
