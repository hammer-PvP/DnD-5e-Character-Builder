import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

const { AdditionalNativeSpellProgressionService: Progression } = await import("../scripts/services/additional-native-spell-progression-service.mjs");
const { PreparedSpellLimitService: Limit } = await import("../scripts/services/prepared-spell-limit-service.mjs");
const { SpellAccessService } = await import("../scripts/services/spell-access-service.mjs");

// A resource caster without slots, shaped like the Phantyr Xamã.
const METHOD = "essence";
const method = {
  slots: false,
  prepares: true,
  getAvailableLevels(document) {
    const level = document.items.find(entry => entry.type === "class")?.system.levels ?? 0;
    return Array.from({ length: Math.min(6, Math.ceil(level / 2)) }, (_, index) => index + 1);
  }
};
CONFIG.DND5E.spellcasting = {
  [METHOD]: method,
  runes: { slots: true, progression: { runes: { divisor: 2, roundUp: false } }, calculateSlots: level => ({ 1: 2, 2: level >= 3 ? 1 : 0 }) }
};
CONFIG.DND5E.spellProgression = { [METHOD]: { type: METHOD }, runes: { type: "runes" }, full: { type: "spell" } };

const caster = (levels = 1) => item({
  id: "class1", type: "class", name: "Essence Caster",
  system: {
    identifier: "essence-caster", levels,
    spellcasting: { progression: METHOD, ability: "wis", preparation: { formula: "@scale.essence-caster.max-prepared" } },
    advancement: {
      scale: { _id: "scale", type: "ScaleValue", configuration: { identifier: "max-prepared", scale: { 1: { value: 4 }, 2: { value: 5 }, 3: { value: 8 } } } }
    }
  }
});
const spell = (id, level, prepared = 0, flags = { classItemId: "class1" }) => item({
  id, type: "spell", system: { identifier: id, level, prepared }, flags: { [MODULE_ID]: flags }
});

test("a caster without slots gets its circles from its own method", () => {
  for (const [level, expected] of [[1, 1], [2, 1], [3, 2], [5, 3], [11, 6], [20, 6]]) {
    assert.equal(Progression.maximumSpellLevel(METHOD, level, actor([caster(level)])), expected, `level ${level}`);
  }
});

test("gaps in the available circles are kept", () => {
  const original = method.getAvailableLevels;
  method.getAvailableLevels = () => [3, 1, 3, 12];
  try { assert.deepEqual(Progression.availableSpellLevels(METHOD, 5, actor([])), [1, 3]); }
  finally { method.getAvailableLevels = original; }
});

test("a method that does not report its circles fails with an error", () => {
  assert.throws(() => Progression.availableSpellLevels(METHOD, 1), /lacks an Actor/);
});

test("a registered method with slots still uses its slot table", () => {
  assert.equal(Progression.maximumSpellLevel("runes", 1), 0);
  assert.equal(Progression.maximumSpellLevel("runes", 2), 1);
  assert.equal(Progression.maximumSpellLevel("runes", 6), 2);
});

test("official progressions keep their own rules and casting methods", () => {
  for (const progression of ["full", "half", "third", "pact", "none", ""]) assert.equal(Progression.isAdditionalRegistered(progression), false);
  assert.equal(Progression.spellMethod("full"), "spell");
  assert.equal(Progression.spellMethod("pact"), "pact");
  assert.equal(Progression.spellMethod(METHOD), METHOD);
});

test("the prepared limit blocks only ordinary spells above the limit", () => {
  const cls = caster(1);
  const prepared = [1, 2, 3].map(index => spell(`prepared${index}`, 1, 1));
  const always = spell("always", 1, 2);
  const granted = spell("granted", 1, 1, { classItemId: "class1", featureGrantedSpell: true });
  const cantrip = spell("cantrip", 0, 1);
  const candidate = spell("candidate", 1);
  assert.equal(Limit.maxPrepared(cls), 4);
  assert.equal(Limit.mayPrepare(actor([cls, ...prepared, always, granted, cantrip, candidate]), candidate).allowed, true);
  const full = actor([cls, ...prepared, spell("prepared4", 1, 1), always, granted, cantrip, candidate]);
  assert.equal(Limit.mayPrepare(full, candidate).allowed, false);
  assert.equal(Limit.mayPrepare(full, always).allowed, true);
});

test("creation offers the first circle and the class's prepared spells", async () => {
  const options = [["light", 0], ["one", 1], ["two", 1], ["three", 2]].map(([identifier, level]) => ({
    id: identifier, uuid: `Compendium.test.spells.Item.${identifier}`, name: identifier, identifier, type: "spell", system: { identifier, level }
  }));
  globalThis.dnd5e = { registry: { spellLists: { ready: true, forType: () => ({ indexes: options }) } } };
  const registry = { preferOptions: rows => rows, groupOptions: rows => [{ items: rows }], spellListCandidates: () => options };
  const context = await SpellAccessService.buildContext(actor([caster(1)]), registry);
  assert.equal(context.model, "fullList");
  assert.equal(context.maximumSpellLevel, 1);
  assert.equal(context.cantripCount, 0);
  assert.equal(context.initialPreparedCount, 4);
});

const halfCaster = (identifier, level = 1) => item({ id: "class1", type: "class", name: identifier, system: { identifier, levels: level,
  spellcasting: { progression: "half", ability: "cha" },
  advancement: { scale: { type: "ScaleValue", configuration: { identifier: "max-prepared", scale: { 1: { value: 2 }, 2: { value: 3 } } } } } } });

test("a class that replaces one prepared spell per Long Rest starts with its list chosen", async () => {
  CONFIG.DND5E.spellcasting.spell = { getAvailableLevels: () => [1] };
  const options = ["one", "two", "three"].map(identifier => ({
    id: identifier, uuid: `Compendium.test.spells.Item.${identifier}`, name: identifier, identifier, type: "spell", system: { identifier, level: 1 }
  }));
  globalThis.dnd5e = { registry: { spellLists: { ready: true, forType: () => ({ indexes: options }) } } };
  const registry = { preferOptions: rows => rows, groupOptions: rows => [{ items: rows }], spellListCandidates: () => options };
  const count = async identifier => (await SpellAccessService.buildContext(actor([halfCaster(identifier)]), registry)).initialPreparedCount;
  assert.equal(await count("paladin"), 2);
  assert.equal(await count("ranger"), 2);
  assert.equal(await count("cleric"), 0);
});

test("Paladin swaps one prepared spell per Long Rest and can fill open places", async () => {
  const { LongRestSpellPreparationService: Keeper } = await import("../scripts/services/long-rest-spell-preparation-service.mjs");
  const id = Keeper.actionId("class1");
  const setup = (identifier, prepared) => actor([halfCaster(identifier, 2), ...["a", "b", "c", "d", "e"].map((name, index) => {
    const document = spell(name, 1, index < prepared ? 1 : 0);
    document.system.sourceItem = `class:${identifier}`;
    return document;
  })]);
  const kind = character => Keeper.actions(character, "long").map(row => row.kind);

  const full = setup("paladin", 3);
  assert.deepEqual(kind(full), ["replace-prepared-spell"]);
  assert.equal(Keeper.validateOperation(full, id, { removeItemId: "a", addItemId: "d" }), true);
  assert.throws(() => Keeper.validateOperation(full, id, { preparedSpellItemIds: ["c", "d", "e"] }), /Choose one prepared/);

  const open = setup("paladin", 2);
  assert.deepEqual(kind(open), ["prepare-spells"]);
  assert.equal(Keeper.validateOperation(open, id, { preparedSpellItemIds: ["a", "b", "c"] }), true);
  assert.equal(Keeper.validateOperation(open, id, { preparedSpellItemIds: ["a", "c", "d"] }), true);
  assert.throws(() => Keeper.validateOperation(open, id, { preparedSpellItemIds: ["c", "d", "e"] }), /only one prepared spell/);
  assert.equal(Keeper.validateOperation(setup("paladin", 0), id, { preparedSpellItemIds: ["c", "d", "e"] }), true);

  // Cleric keeps the complete refresh.
  assert.deepEqual(kind(setup("cleric", 3)), ["prepare-spells"]);
  assert.equal(Keeper.validateOperation(setup("cleric", 3), id, { preparedSpellItemIds: ["d", "e"] }), true);
});
