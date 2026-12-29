import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

// All names and data are invented. Only the identifiers of the classes are real, because the
// rules of a class without a readable text come from its identifier.
globalThis.HTMLElement = class {};
globalThis.document = { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
CONFIG.DND5E.spellcasting = { spell: { slots: true, getAvailableLevels: () => [1, 2] } };
CONFIG.DND5E.spellProgression = { full: { type: "spell" } };

const { SourceRegistry } = await import("../scripts/services/source-registry.mjs");
const { LevelUpRulesService: Rules } = await import("../scripts/services/level-up-rules-service.mjs");
const { LevelUpDraftManager } = await import("../scripts/services/level-up-draft-manager.mjs");
const { AdvancementChoiceAnnotationService: Badges } = await import("../scripts/services/advancement-choice-annotation-service.mjs");
const { PreparedSpellLimitService: Limit } = await import("../scripts/services/prepared-spell-limit-service.mjs");
const { targetRules } = await import("../scripts/services/invocation-targets.mjs");

const NAMES = ["ash", "bog", "clay", "dew", "elm", "fog", "gale", "hail"];
const LIST = NAMES.map(identifier => ({ id: identifier, uuid: `Compendium.test.spells.Item.${identifier}`, name: identifier, identifier, type: "spell", system: { identifier, level: 1 } }));
globalThis.dnd5e = { registry: { spellLists: { ready: true, forType: () => ({ indexes: LIST }) } } };
const registry = new SourceRegistry();
Object.assign(registry, { spellListCandidates: () => LIST, preferOptions: rows => rows });

/** The class reaches level 3, where its table gives four prepared spells. */
const sheet = (identifier, level, spells) => actor([item({ id: "class1", type: "class", name: identifier, system: { identifier, levels: level,
  spellcasting: { progression: "full", ability: "wis" },
  advancement: { scale: { _id: "scale", type: "ScaleValue", configuration: { identifier: "max-prepared", scale: { 1: { value: 2 }, 2: { value: 3 }, 3: { value: 4 } } } } } } }),
...spells.map(([name, prepared, extra = {}, flags = {}]) => item({ id: name, type: "spell", name, effects: [], flags,
  system: { identifier: name, level: 1, prepared, method: "spell", sourceItem: `class:${identifier}`, ...extra } }))]);
const context = async (identifier, spells, state = {}) => {
  const original = LevelUpDraftManager.getState;
  LevelUpDraftManager.getState = () => ({ nativeComplete: true, selectedClassId: "class1", sourceClassLevel: 2, targetClassLevel: 3, targetCharacterLevel: 3, ...state });
  try { return await Rules.buildContext(sheet(identifier, 2, spells), sheet(identifier, 3, spells), registry); }
  finally { LevelUpDraftManager.getState = original; }
};
const WHOLE_LIST = prepared => NAMES.map((name, index) => [name, index < prepared ? 1 : 0]);

test("a level gives as many places as the sheet has free, and none above the limit", async () => {
  for (const identifier of ["cleric", "druid", "paladin", "ranger"]) {
    for (const [prepared, places] of [[3, 1], [0, 4], [4, 0], [6, 0]]) {
      assert.equal((await context(identifier, WHOLE_LIST(prepared))).spellCount, places, `${identifier} with ${prepared}`);
    }
  }
  // Classes that learn their spells count what they know.
  for (const identifier of ["bard", "warlock"]) {
    for (const [known, places] of [[3, 1], [1, 3], [5, 0]]) {
      assert.equal((await context(identifier, WHOLE_LIST(known).slice(0, known))).spellCount, places, `${identifier} with ${known}`);
    }
  }
});

test("an Always Prepared spell holds no place, and a spell of an old sheet without a class does", async () => {
  const [first, second, third, ...rest] = WHOLE_LIST(3);
  assert.equal((await context("cleric", [[first[0], 2], second, third, ...rest])).spellCount, 2);
  assert.equal((await context("cleric", [[first[0], 1, { sourceItem: "" }], second, third, ...rest])).spellCount, 1);
});

/** What D&D5e keeps on the Actor for a feature that casts a spell. */
const castCopy = (name, identifier, prepared = 0) => [name, prepared, { sourceItem: "feat:old-gift", classIdentifier: identifier }, { dnd5e: { cachedFor: ".Item.gift.Activity.cast" } }];

test("the hidden copy that a feature casts is not a spell of the class", async () => {
  for (const identifier of ["bard", "warlock", "druid"]) {
    const { spellCount, replacement } = await context(identifier, [...WHOLE_LIST(3).slice(0, 3), castCopy("hail", identifier)]);
    assert.equal(spellCount, 1, identifier);
    assert.ok(!replacement.existing.some(row => row.name === "hail"), identifier);
  }
  const { spellGroups } = await context("bard", [...WHOLE_LIST(3).slice(0, 3), castCopy("hail", "bard")]);
  assert.equal(spellGroups.flatMap(group => group.items).find(option => option.identifier === "hail").disabled, false);
  const druid = sheet("druid", 3, [castCopy("hail", "druid")]);
  assert.deepEqual(Limit.ordinaryClassSpells(druid, druid.items[0]), []);
});

test("a learned spell that is off on the sheet becomes ready again, never above the limit", async () => {
  const level = async (identifier, spells) => {
    const [source, draft] = [sheet(identifier, 2, spells), sheet(identifier, 3, spells)];
    draft.updateEmbeddedDocuments = async (_type, updates) => { for (const update of updates) draft.items.get(update._id).system.prepared = update["system.prepared"]; };
    const original = [Rules.buildContext, LevelUpDraftManager.setState];
    Rules.buildContext = async () => ({ noAdditionalWork: true });
    LevelUpDraftManager.setState = async () => {};
    try { await Rules.autoCompleteIfEmpty(source, draft, registry); }
    finally { [Rules.buildContext, LevelUpDraftManager.setState] = original; }
    return Rules.readiedSpells(source, draft).map(row => row.name);
  };
  for (const identifier of ["bard", "sorcerer", "warlock"]) {
    assert.deepEqual(await level(identifier, [["ash", 1], ["bog", 0], castCopy("hail", identifier)]), ["bog"], identifier);
    assert.deepEqual(await level(identifier, [["ash", 1], ["bog", 1], ["clay", 1], ["dew", 1], ["elm", 0]]), [], identifier);
  }
  // These classes choose what they prepare, so a spell that is off stays off.
  for (const identifier of ["cleric", "druid", "wizard", "paladin"]) assert.deepEqual(await level(identifier, [["ash", 1], ["bog", 0]]), [], identifier);
});

test("only a class that prepares after a Long Rest may leave places empty", async () => {
  for (const identifier of ["cleric", "druid", "paladin", "ranger"]) assert.equal((await context(identifier, WHOLE_LIST(1))).placesAreOptional, true, identifier);
  for (const identifier of ["bard", "warlock"]) assert.equal((await context(identifier, WHOLE_LIST(1).slice(0, 1))).placesAreOptional, false, identifier);
});

test("a Wizard learns two spells and prepares from the book, with the new ones in it", async () => {
  const book = [["ash", 1], ["bog", 1], ["clay", 0], ["dew", 0]];
  const { spellCount, preparation } = await context("wizard", book);
  assert.equal(spellCount, 2);
  assert.equal(preparation.places, 2);
  assert.deepEqual(preparation.options.filter(row => !row.pending).map(row => row.identifier), ["clay", "dew"]);
  assert.deepEqual(preparation.options.filter(row => row.pending).map(row => row.identifier), ["elm", "fog", "gale", "hail"]);
});

/* ---------------- Screen ---------------- */

test("a new target of an Invocation makes the screen count its choices again", async () => {
  // No DOM here: the window has to listen to the field.
  const app = await readFile(new URL("../scripts/apps/level-up-app.mjs", import.meta.url), "utf8");
  assert.match(app, /querySelectorAll\([^)]*\[name\^="levelUp\.invocationTarget\."\]/s);
});

/* ---------------- Badges ---------------- */

const cantrip = (id, name = id) => item({ id, type: "spell", name, _source: { name: name.replace(/ \(.*/, "") }, system: { identifier: id, level: 0, activities: { a: { type: "attack", damage: { parts: [{}] } } } } });
const blast = (instance, extra = {}) => item({ id: "blast", type: "feat", name: "Agonizing Blast", system: { identifier: "agonizing-blast" },
  flags: { [MODULE_ID]: { invocationInstance: { identifier: "agonizing-blast", ...instance }, ...extra } } });

test("an Invocation shows the cantrip that it improves now, or that it has none", () => {
  const old = { advancementChoiceBadges: [{ kind: "invocation-choice", label: "Agonizing Blast [spark]", sourceItemId: "blast" }] };
  const now = blast({ targetCantripItemId: "frost", targetCantripName: "frost" }, old);
  const sheetNow = actor([now, cantrip("frost", "frost (Agonizing)")]);
  assert.deepEqual([Badges.invocationTarget(sheetNow, now).missing, Badges.invocationTarget(sheetNow, now).label], [false, "Target: frost"]);
  assert.deepEqual(Badges.sheetBadges(sheetNow).get("blast"), []);
  const lost = blast({ targetCantripItemId: "spark", targetCantripName: "spark" }, old);
  assert.equal(Badges.invocationTarget(actor([lost]), lost).missing, true);
  const other = item({ id: "sight", type: "feat", name: "Far Sight", system: { identifier: "far-sight" }, flags: { [MODULE_ID]: { invocationInstance: { identifier: "far-sight" } } } });
  assert.equal(Badges.invocationTarget(actor([other]), other), null);
});

test("the Book of Shadows has one badge with what it holds now", () => {
  const badge = (value, kind) => ({ kind, advancementId: value, values: [value], label: value, sourceItemId: "tome" });
  const tome = item({ id: "tome", type: "feat", name: "Pact of the Tome", system: { identifier: "pact-of-the-tome", advancement: {} }, flags: { [MODULE_ID]: {
    invocationInstance: { identifier: "pact-of-the-tome", selectedCantrips: [{ id: "frost", name: "frost" }], selectedRituals: [{ id: "gone", name: "Old Rite" }] },
    advancementChoiceBadges: [badge("spark", "invocation-choice"), badge("frost", "item-choice"), badge("spark ", "invocation-choice")] } } });
  const shown = Badges.sheetBadges(actor([tome, cantrip("frost")])).get("tome");
  assert.equal(shown.length, 1);
  assert.deepEqual(shown[0].values, ["frost", "Old Rite"]);
});

test("Repelling Blast accepts a cantrip that asks for a weapon attack in its text", () => {
  const spell = (value, type = "damage", parts = [{}]) => ({ type: "spell", system: { level: 0, description: { value }, activities: { a: { type, damage: { parts } } } } });
  assert.deepEqual(targetRules(spell("<p>Make a melee attack with it against one creature.</p>")), ["agonizing-blast", "repelling-blast"]);
  assert.deepEqual(targetRules(spell("<p>The target makes a saving throw.</p>")), ["agonizing-blast"]);
  assert.deepEqual(targetRules(spell("<p>Your next melee attack hurts more.</p>", "utility", [])), []);
});

test("the note of the level says nothing about zero spells", async () => {
  const all = await context("paladin", WHOLE_LIST(3));
  assert.equal(all.note, "Prepare up to 1 more spell to fill the paladin prepared list.");
  assert.match((await context("paladin", WHOLE_LIST(3).slice(0, 7))).note, /^paladin automatically receives 1 newly accessible class-list spell\. Prepare up to 1 more spell/);
  for (const [name, count] of [["paladin", 6], ["bard", 5], ["bard", 3]]) assert.doesNotMatch((await context(name, WHOLE_LIST(count))).note, /\b0\b/, `${name} with ${count}`);
});
