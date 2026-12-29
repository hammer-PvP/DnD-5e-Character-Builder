import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";

// All names and data are invented.
CONFIG.DND5E.abilities = { wis: { label: "Wisdom" } };
CONFIG.DND5E.featureTypes = {};
const SPELLS = [["spark", 0], ["glow", 0], ["drip", 0], ["tide", 1], ["gale", 1]].map(([identifier, level]) => ({
  id: identifier, uuid: `Compendium.test.spells.Item.${identifier}`, name: identifier, img: `${identifier}.webp`, identifier, type: "spell", system: { identifier, level } }));
globalThis.dnd5e = { documents: { Trait: { keyLabel: key => key, traitLabel: type => type } },
  registry: { spellLists: { ready: true, forType: () => ({ indexes: SPELLS }) } } };
globalThis.fromUuid = async uuid => SPELLS.find(row => row.uuid === uuid) ?? ({ uuid, name: uuid.split(".").at(-1), img: "", system: { description: { value: "" } } });
const registry = { isUuidAllowed: () => true, findOption: () => null, preferOptions: rows => rows, groupOptions: rows => [{ label: "Book", items: rows }], spellListCandidates: () => SPELLS };

const { isSpellQuestion, LevelUpStageService } = await import("../scripts/services/level-up-stage-service.mjs");
const { CreationChoiceSession } = await import("../scripts/services/creation-choice-service.mjs");
const { CreationPlanService: Plan } = await import("../scripts/services/creation-plan-service.mjs");
const { SpellAccessService } = await import("../scripts/services/spell-access-service.mjs");
const { LevelUpFeatureService } = await import("../scripts/services/level-up-feature-service.mjs");
const { invocationAsks, progressionView } = await import("../scripts/utils/level-up-choice-view.mjs");
const { InvocationChoiceService } = await import("../scripts/services/invocation-choice-service.mjs");
const { optionParts, selectRows, assignPlaces } = await import("../scripts/utils/icon-picker.mjs");

/* ---------------- What an option asks stays with it ---------------- */

const cls = () => item({ id: "lancer", type: "class", name: "Lancer", system: { identifier: "lancer", levels: 1, spellcasting: { progression: "full", ability: "wis" }, advancement: {} } });
const trick = () => item({ id: "trick", type: "feat", name: "Lantern Trick", system: { identifier: "lantern-trick" },
  flags: { dnd5e: { sourceId: "Compendium.test.feats.Item.trick", advancementOrigin: "lancer.pick" } } });

test("a spell asked by the option of this level is beside it, and a spell of the level is not", async () => {
  const sheet = actor([cls(), trick()]);
  const session = new CreationChoiceSession({ clone: sheet }, { kind: "class", registry, answers: new Map(), dry: true });
  const besides = () => session.chain(sheet.items.get("trick")).at(-1).via;
  const ask = (owner, key) => session._ItemChoice({ advancement: { id: "spells", item: owner, value: {}, _source: { type: "ItemChoice" }, configuration: { type: "spell",
    pool: SPELLS.slice(0, 2).map(({ uuid }) => ({ uuid })), choices: { 1: { count: 1 } }, restriction: {}, allowDrops: false } }, level: 1, base: key });
  session.questions.set("option", { kind: "item", itemType: "feat", key: `${besides()}1/i`, selected: ["Compendium.test.feats.Item.trick"] });
  await ask(sheet.items.get("trick"), "inner");
  await ask(sheet.items.get("lancer"), "outer");
  const [inner, outer] = ["inner", "outer"].map(base => [...session.questions.values()].find(row => row.base === base));
  assert.deepEqual([inner.beside, outer.beside], [true, false]);
  assert.deepEqual([isSpellQuestion(inner), isSpellQuestion(outer)], [false, true]);
});

test("a feature that lost its cantrip brings Class Features, even without another choice", () => {
  const rules = { sourceFeats: {}, metamagic: {}, savant: {}, preparation: {}, replacement: {}, pactOfTheTome: {}, nativeChoices: { sections: [], otherSwaps: [] },
    invocations: { count: 0, replacement: {}, owned: [{ stale: false }] },
    features: { optionSections: [], wildShape: { count: 0 }, land: {}, spellSections: [], targetSpellSections: [], replacementSections: [] } };
  assert.equal(LevelUpStageService.views(rules).features, false);
  rules.invocations.owned.push({ stale: true });
  assert.equal(LevelUpStageService.views(rules).features, true);
});

test("the choices of a feat and of an Invocation are shown below them", async () => {
  const owners = [{ type: "class", name: "Lancer", img: "" }, { type: "feat", name: "Lantern Trick", img: "trick.webp", uuid: "trick", via: "a/" }];
  const question = extra => ({ kind: "item", itemType: "spell", title: "Spell", owners, hint: "", count: 1, optional: false, options: [], selected: [], complete: false, error: "", ...extra });
  const view = await progressionView({ questions: [question({ key: "a/1", beside: true })], items: [], traits: [], screens: {} }, registry);
  assert.deepEqual([view.fields.length, view.asks.map(row => row.img)], [0, ["trick.webp"]]);
  // The same Invocation twice: each place shows only its own questions.
  const lesson = place => question({ key: `${InvocationChoiceService.root(place, "x.lesson")}/1`, title: `Place ${place}`, owners: owners.slice(1) });
  const questions = [lesson("0"), lesson("1")];
  const asks = await invocationAsks(questions, InvocationChoiceService.place("1"));
  assert.equal(asks.name, "Lantern Trick");
  assert.deepEqual(asks.groups.flatMap(group => group.fields.map(field => field.title)), ["Place 1"]);
  assert.equal(await invocationAsks(questions, InvocationChoiceService.place("2")), null);
});

/* ---------------- Spells that a class feature lets the player choose ---------------- */

// The feature adds one cantrip to the class, through its effect.
const order = () => Object.assign(item({ id: "order", type: "feat", name: "Order of Lamps", system: { identifier: "order-of-lamps" }, flags: { dnd5e: { sourceId: "Compendium.test.feats.Item.order" } } }),
  { effects: [{ transfer: true, system: { changes: [{ key: "system.scale.lancer.cantrips-known", type: "add", value: "1" }] } }] });

test("creation asks for the cantrip with its feature, and the class list does not offer it again", async () => {
  let state = { selectedClassUuid: "Compendium.test.classes.Item.lancer" };
  const draft = actor([cls(), order()]);
  draft.getFlag = (scope, key) => key === "buildState" ? state : undefined;
  const [row, ...others] = await SpellAccessService.featureSpells(draft, registry);
  assert.deepEqual([row.itemId, row.kind, row.count, others.length], ["order", "cantrips", 1, 0]);
  const key = Plan.featureSpellKey(state, "Compendium.test.feats.Item.order", "cantrips");
  state = { ...state, choiceAnswers: Plan.withAnswer(state, key, ["glow"]) };
  assert.deepEqual(Plan.featureSpells(state, "Compendium.test.feats.Item.order", "cantrips"), ["glow"]);
  const { cantripGroups } = await SpellAccessService.buildContext(draft, registry);
  const glow = cantripGroups[0].items.find(option => option.identifier === "glow");
  assert.deepEqual([glow.disabled, glow.disabledReason], [true, "Already chosen — It comes with Order of Lamps."]);
  assert.equal(cantripGroups[0].items.find(option => option.identifier === "spark").disabled, false);
  // Another class has its own answers.
  assert.deepEqual(Plan.featureSpells({ ...state, selectedClassUuid: "Compendium.test.classes.Item.piper" }, "Compendium.test.feats.Item.order", "cantrips"), []);
});

test("Level Up asks for the cantrip of a new feature below it, and not of one from an earlier level", async () => {
  const draft = actor([cls(), order()]);
  const session = new CreationChoiceSession({ clone: draft }, { kind: "class", registry, answers: new Map(), dry: true });
  const ask = (owned, choiceAnswers = []) => LevelUpFeatureService.cantripQuestions(draft, session, new Set(owned), registry, { selectedClassId: "lancer", choiceAnswers });
  assert.deepEqual(await ask(["lancer", "order"]), []);
  const [open] = await ask(["lancer"]);
  assert.deepEqual([open.beside, open.count, open.complete, open.owners.at(-1).name], [true, 1, false, "Order of Lamps"]);
  const [done] = await ask(["lancer"], [[open.key, ["spark"]]]);
  assert.deepEqual([done.complete, done.selected], [true, ["spark"]]);
  const [gone] = await ask(["lancer"], [[open.key, ["unknown"]]]);
  assert.equal(gone.complete, false);
});

/* ---------------- Lists with pictures ---------------- */

test("a row of a list keeps the picture, the reason and the blocked state of its option", () => {
  assert.deepEqual(optionParts(" Glow — Already known — with Lantern Trick "), { name: "Glow", detail: "Already known — with Lantern Trick" });
  const option = (value, textContent, extra = {}) => ({ value, textContent, disabled: false, hidden: false, dataset: {}, ...extra });
  const select = { value: "glow", dataset: {}, options: [option("", "Choose…"), option("glow", "Glow", { dataset: { img: "glow.webp" } }),
    option("tide", "Tide — Already known", { disabled: true, dataset: { group: "Level 1" } }), option("gone", "Gone", { hidden: true })] };
  assert.deepEqual(selectRows(select).map(({ value, name, detail, img, blocked, selected, group }) => [value, name, detail, img, blocked, selected, group]), [
    ["", "Clear this choice", "", "", false, false, ""], ["glow", "Glow", "", "glow.webp", false, true, ""], ["tide", "Tide", "Already known", "", true, false, "Level 1"]]);
  select.value = "";
  assert.deepEqual(selectRows(select).map(row => row.value), ["glow", "tide"]);
  // What has no picture shows the one of the feature that asks, or the symbol of the list.
  select.dataset = { img: "lantern.webp", icon: "fa-star" };
  assert.deepEqual(selectRows(select).map(row => [row.img, row.icon]), [["glow.webp", "fa-star"], ["lantern.webp", "fa-star"]]);
});

test("every list of the module has a picture and is drawn with a search", async () => {
  const folder = new URL("../templates/", import.meta.url);
  const lists = [];
  for (const name of await readdir(folder, { recursive: true })) {
    if (!name.endsWith(".hbs") || name === "character-validation.hbs") continue;
    const html = await readFile(new URL(name, folder), "utf8");
    for (const [list] of html.matchAll(/<select[\s\S]*?<\/select>/g)) {
      lists.push(name);
      assert.match(list, /data-(img|icon)=/, `${name}: ${list.slice(0, 90)}`);
    }
  }
  assert.ok(lists.length > 20);
  for (const name of lists.filter(row => !row.startsWith("partials"))) {
    const app = await readFile(new URL(`../scripts/apps/${name.replace(".hbs", "-app.mjs")}`, import.meta.url), "utf8");
    assert.match(app, /\bbindIconPickers\(/, name);
  }
});

test("the place of a mark stays the same while other marks change", () => {
  assert.deepEqual(assignPlaces([], 3, ["a", "b"]), ["a", "b", ""]);
  assert.deepEqual(assignPlaces(["a", "b", ""], 3, ["b", "c"]), ["c", "b", ""]);
  assert.deepEqual(assignPlaces(["a", "b"], 2, ["a", "b", "c"]), ["a", "b"]);
});

test("each stage of creation has one button, the one that goes on", async () => {
  const html = await readFile(new URL("../templates/character-builder.hbs", import.meta.url), "utf8");
  assert.equal((html.match(/data-save-action=/g) ?? []).length, 1);
  assert.equal((html.match(/data-action="finalize"/g) ?? []).length, 1);
  assert.doesNotMatch(html, />\s*Confirm (Origin|Class|Ability|Species|Spell|Equipment|Starting)/);
});
