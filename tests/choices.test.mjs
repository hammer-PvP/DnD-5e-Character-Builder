import assert from "node:assert/strict";
import test from "node:test";
import { item } from "./support/foundry.mjs";

const { ItemChoiceIntegrityService: Choice } = await import("../scripts/services/item-choice-integrity-service.mjs");
const { SpellPreparationPolicyService: Policy } = await import("../scripts/services/spell-preparation-policy-service.mjs");
const { SpellPreparationCadenceService: Cadence } = await import("../scripts/services/spell-preparation-cadence-service.mjs");

const UUID = "Compendium.test.classes.Item.pooledfeature000";
const owner = item({ id: "owner", type: "class" });
const feature = (source, { value = "class", subtype = "fightingStyle" } = {}) => item({
  id: "feature", type: "feat", system: { type: { value, subtype } }, flags: { dnd5e: { sourceId: source } }
});
const configuration = {
  type: "feat", allowDrops: false, pool: [{ uuid: UUID }], restriction: { type: "feat", subtype: "fightingStyle" }
};

test("a feature listed in the official pool is accepted despite its category (Blessed Warrior)", () => {
  assert.equal(Choice.eligible(feature(UUID), owner, configuration, UUID), true);
});

test("a feature outside the pool is refused", () => {
  const other = "Compendium.test.classes.Item.otherfeature0000";
  assert.equal(Choice.eligible(feature(other), owner, configuration, other), false);
  assert.equal(Choice.eligible(feature(other), owner, { ...configuration, allowDrops: true }, other), false);
});

test("the pool does not excuse a wrong subtype, type or receipt", () => {
  assert.equal(Choice.eligible(feature(UUID, { subtype: "other" }), owner, configuration, UUID), false);
  assert.equal(Choice.eligible({ ...feature(UUID), type: "spell" }, owner, configuration, UUID), false);
  assert.equal(Choice.eligible(feature(UUID), owner, configuration, "Compendium.test.classes.Item.otherfeature0000"), false);
});

test("new spells start in the right preparation state", () => {
  assert.equal(Policy.resolve({ level: 0, explicitPrepared: 0 }), Policy.ALWAYS_PREPARED);
  assert.equal(Policy.resolve({ level: 1, alwaysPrepared: true }), Policy.ALWAYS_PREPARED);
  assert.equal(Policy.resolve({ level: 1, category: "full-list" }), Policy.UNPREPARED);
  assert.equal(Policy.resolve({ level: 1, category: "full-list", explicitPrepared: 1 }), Policy.PREPARED);
  assert.equal(Policy.resolve({ level: 1 }), Policy.PREPARED);
});

test("official classes change prepared spells at the right time", () => {
  for (const id of ["cleric", "druid", "paladin", "ranger", "wizard"]) assert.equal(Cadence.allowsLongRest(id), true, id);
  for (const id of ["bard", "sorcerer", "warlock"]) assert.equal(Cadence.allowsLevelUp(id), true, id);
  assert.equal(Cadence.replacesOneAtLongRest("ranger"), true);
});
