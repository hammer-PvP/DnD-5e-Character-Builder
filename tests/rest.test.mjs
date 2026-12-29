import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";
import { RestDecisionAssistanceService as Rest } from "../scripts/services/rest-decision-assistance-service.mjs";
import { LongRestSpellPreparationService as LongRest } from "../scripts/services/long-rest-spell-preparation-service.mjs";

// All names and data are invented. The stand-in reads the two formulas that these tests use.
globalThis.Roll = { replaceFormulaData: formula => formula, safeEval: formula => ({ "-(ceil(5 / 2))": -3 })[formula] ?? Number(formula) };

const pool = spent => item({ id: "pool", type: "feat", name: "Tide Pool", system: { identifier: "tide-pool", uses: { max: 5, spent } } });
function feature({ spent = 0, trigger = "shortRest", value = "-(ceil(5 / 2))", identifier = "calm-waters" } = {}) {
  const row = item({ id: "calm", type: "feat", name: "Calm Waters", system: { identifier, uses: { max: 1, spent } } });
  const activity = { id: "act", name: "Regain", activation: { type: trigger }, item: row, used: 0,
    consumption: { targets: [{ type: "itemUses", target: "", value: "1" }, { type: "itemUses", target: "feat:tide-pool", value }] },
    use: async () => { activity.used += 1; row.system.uses.spent = 1; return {}; } };
  row.system.activities = new Map([["act", activity]]);
  return Object.assign(row, { activity });
}
const offered = async (items, type = "short", session = null) => (await Rest.actions(actor(items), type, session)).map(row => row.id);

test("a Short Rest offers a feature that gives something back at its end", async () => {
  assert.deepEqual(await offered([pool(2), feature()]), ["rest-activity-calm-act"]);
  // Nothing was spent, no use is left, another trigger, or it only spends.
  assert.deepEqual(await offered([pool(0), feature()]), []);
  assert.deepEqual(await offered([pool(2), feature({ spent: 1 })]), []);
  assert.deepEqual(await offered([pool(2), feature({ trigger: "special" })]), []);
  assert.deepEqual(await offered([pool(2), feature({ value: "1" })]), []);
  assert.deepEqual(await offered([pool(2), feature()], "long"), []);
  // The Keeper already has its own action for this one.
  assert.deepEqual(await offered([pool(2), feature({ identifier: "natural-recovery" })]), []);
});

test("the native activity runs once, after the rest, and only if something is still missing", async () => {
  const id = "rest-activity-calm-act";
  const row = feature();
  const hero = actor([pool(2), row]);
  assert.equal(Rest.isManagedAction(id), true);
  assert.equal(await Rest.validateOperation(hero, id), true);
  assert.equal((await Rest.applyPostRestNative(hero, id)).changed, true);
  assert.equal((await Rest.applyPostRestNative(hero, id)).changed, false);
  assert.equal(row.activity.used, 1);
  await assert.rejects(Rest.validateOperation(hero, id), /no use remaining/);
  // A choice confirmed before the rest stays listed after it, or the Keeper would refuse to finish.
  assert.deepEqual(await offered([pool(0), feature()], "short", { operations: { [id]: {} } }), [id]);
  const full = feature();
  assert.equal((await Rest.applyPostRestNative(actor([pool(0), full]), id)).changed, false);
  assert.equal(full.activity.used, 0);
});

test("a class with a resource instead of slots prepares its spells on the Long Rest screen", () => {
  CONFIG.DND5E.spellcasting = { tide: { slots: false, prepares: true, getAvailableLevels: () => [1] } };
  CONFIG.DND5E.spellProgression = { tide: { type: "tide" } };
  const cls = item({ id: "cls", type: "class", name: "Tidecaller", system: { identifier: "tidecaller", levels: 3,
    spellcasting: { progression: "tide", preparation: { formula: "2", max: 2 } } } });
  const spell = (id, prepared) => item({ id, type: "spell", system: { identifier: id, level: 1, method: "tide", prepared },
    flags: { [MODULE_ID]: { classItemId: "cls", classSpellAccess: true } } });
  const hero = actor([cls, spell("mist", 1), spell("wave", 0), spell("foam", 1)]);
  const [action] = LongRest.actions(hero, "long");
  assert.equal(action.kind, "prepare-spells");
  assert.equal(LongRest.context(hero, action).preparation.limit, 2);
  assert.equal(LongRest.validateOperation(hero, action.id, { preparedSpellItemIds: ["wave", "foam"] }), true);
  assert.throws(() => LongRest.validateOperation(hero, action.id, { preparedSpellItemIds: ["wave", "foam", "mist"] }), /at most 2/);
});
