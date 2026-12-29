import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

// All names and data are invented.
class ForcedReplacement { static create(value) { return value; } }
class ForcedDeletion {}
foundry.data.operators = { ForcedReplacement, ForcedDeletion };
CONFIG.DND5E.abilities = { int: { label: "Intelligence" }, wis: { label: "Wisdom" }, cha: { label: "Charisma" } };
globalThis.dnd5e = { registry: { spellLists: { forType: () => null } } };

const { independentSource, knownSpellNotes } = await import("../scripts/utils/spell-source.mjs");
const { statedSpellAbility, usesRaisedAbility, cantripSwapClass } = await import("../scripts/utils/feature-text.mjs");
const { byLevelThenName, levelInChoice } = await import("../scripts/utils/option-order.mjs");
const { CantripAcquisitionService } = await import("../scripts/services/cantrip-acquisition-service.mjs");
const { CreationChoiceSession } = await import("../scripts/services/creation-choice-service.mjs");
const { SpellGrantReversalService } = await import("../scripts/services/spell-grant-reversal-service.mjs");
const { retireGrantTree, keepWithinPreparedLimit } = await import("../scripts/services/warcraft-progression-service.mjs");
const { invocationRetargets, manualTarget } = await import("../scripts/services/invocation-targets.mjs");

const text = value => ({ system: { description: { value } } });
const from = origin => ({ dnd5e: { advancementOrigin: origin } });
const cls = () => item({ id: "cls", type: "class", name: "Inkmage", system: { identifier: "inkmage" } });
const feat = (value, subtype) => item({ id: "gift", type: "feat", name: "Moth Friend", system: { identifier: "moth-friend", type: { value, subtype } }, flags: from("cls.asi") });
const spell = (id, { name = id, level = 0, prepared = 2, flags = {}, system = {} } = {}) => item({ id, type: "spell", name,
  system: { identifier: name.toLowerCase(), level, prepared, ...system }, flags });

test("a spell of a feat stays apart from the class, and a Fighting Style stays with it", () => {
  const glow = () => spell("glow", { name: "Glow", flags: from("gift.pick") });
  const general = actor([cls(), feat("feat", "general"), glow()]);
  assert.equal(independentSource(general.items.get("glow"), general)?.name, "Moth Friend");
  assert.equal(CantripAcquisitionService.classFor(general, general.items.get("glow")), null);
  for (const [value, subtype] of [["feat", "fightingStyle"], ["class", "stance"]]) {
    const style = actor([cls(), feat(value, subtype), glow()]);
    assert.equal(independentSource(style.items.get("glow"), style), null, `${value}/${subtype}`);
  }
  // The class acquired the same copy too, so it is a class spell.
  const both = actor([cls(), feat("feat", "general"), spell("glow", { flags: { ...from("gift.pick"), [MODULE_ID]: { classSpellAccess: true } } })]);
  assert.equal(independentSource(both.items.get("glow"), both), null);
});

test("the notice names every origin and ignores class spells that are not prepared", () => {
  const known = actor([cls(), feat("feat", "general"), spell("a", { name: "Glow", flags: from("gift.pick") }),
    spell("b", { name: "Glow", system: { sourceItem: "class:inkmage" } }), spell("c", { name: "Tide", level: 1, prepared: 0, system: { sourceItem: "class:inkmage" } })]);
  assert.deepEqual([...knownSpellNotes(known)], [["glow", "Already known — Moth Friend, Inkmage"]]);
});

test("the text of a feature gives its ability and its swap", () => {
  assert.equal(statedSpellAbility(text("<p>They count as Inkmage spells, and Wisdom is your spellcasting ability for them.</p>")), "wis");
  assert.equal(statedSpellAbility(text("Intelligence, Wisdom, or Charisma is your spellcasting ability for them (choose).")), null);
  assert.equal(statedSpellAbility(text("")), null);
  assert.equal(usesRaisedAbility(text("The spells’ spellcasting ability is the ability increased by this feat.")), true);
  assert.equal(usesRaisedAbility(text("Choose the spellcasting ability when you take this feat.")), false);
  assert.equal(cantripSwapClass(text("Whenever you gain an Inkmage level, you can replace one of these cantrips with another Inkmage cantrip.")), "Inkmage");
});

test("options come by required level and then by name", () => {
  const option = (name, level, type = "feat") => ({ name, type, system: type === "spell" ? { level } : { prerequisites: { level } } });
  const configuration = { choices: { 3: { count: 2 }, 7: { count: 1 }, 1: { count: null, replacement: true } } };
  const sorted = [option("Zeal", 0), option("Bind", 7), option("Ash", 9), option("Calm", 3)]
    .sort(byLevelThenName(row => levelInChoice(row, configuration), row => row.name));
  assert.deepEqual(sorted.map(row => row.name), ["Calm", "Zeal", "Bind", "Ash"]);
  assert.equal(levelInChoice(option("Glow", 2, "spell"), configuration), 2);
});

const registry = documents => ({ allOptionsByType: () => [], preferOptions: rows => rows, isUuidAllowed: () => true, findOption: uuid => documents.get(uuid) ?? null });

test("a feat may give a known cantrip, with a notice, but never the same one twice", async () => {
  const documents = new Map(["Glow", "Mist"].map(name => [name, { uuid: name, type: "spell", name, img: "", system: { identifier: name.toLowerCase(), level: 0, properties: new Set() } }]));
  globalThis.fromUuid = async uuid => documents.get(uuid) ?? null;
  const read = async rows => {
    const clone = actor([cls(), feat("feat", "general"), ...rows]);
    const session = new CreationChoiceSession({ clone, step: {} }, { kind: null, registry: registry(documents), dry: true, answers: new Map() });
    const configuration = { type: "spell", pool: [{ uuid: "Mist" }, { uuid: "Glow" }], choices: { 4: { count: 1 } }, restriction: {}, allowDrops: false };
    await session._ItemChoice({ advancement: { id: "pick", item: clone.items.get("gift"), configuration, _source: { type: "ItemChoice" }, value: {} }, level: 4, base: "pick" });
    return [...session.questions.values()][0].options.map(row => [row.label, Boolean(row.reason), row.note]);
  };
  assert.deepEqual(await read([spell("own", { name: "Glow", system: { sourceItem: "class:inkmage" } })]),
    [["Glow", false, "Already known — Inkmage"], ["Mist", false, ""]]);
  assert.deepEqual((await read([spell("own", { name: "Glow", flags: from("gift.other") })]))[0], ["Glow", true, "Already known — Moth Friend"]);
});

test("a free use is recognized whatever the order of its recovery data", () => {
  const applied = { max: "1", recovery: [{ type: "recoverAll", period: "lr", formula: undefined }] };
  const retiring = [{ augmentation: { previousUses: { max: "", recovery: [] }, appliedUses: applied, addedActivityIds: ["free"] } }];
  const smite = spell("smite", { level: 1, system: { uses: { max: "1", recovery: [{ period: "lr", type: "recoverAll" }], spent: 1 },
    activities: { cast: { type: "cast" }, free: { type: "forward", consumption: { targets: [{ type: "itemUses" }] } } } } });
  const update = SpellGrantReversalService.removalUpdate(smite, { retiring });
  assert.deepEqual(update["system.uses"], { max: "", recovery: [] });
  assert.equal("system.activities.free" in update, true);
  // A use pool that the player edited is not the one of the feature.
  smite.system.uses.max = "3";
  assert.equal("system.uses" in SpellGrantReversalService.removalUpdate(smite, { retiring }), false);
});

test("a class spell outlives the feature that granted it, as an ordinary spell of the class", async () => {
  const smite = spell("smite", { level: 1, system: { sourceItem: "feat:ink-strike" }, flags: { dnd5e: { advancementOrigin: "strike.grant", advancementRoot: "cls.grant" },
    [MODULE_ID]: { classSpellAccess: true, classIdentifier: "inkmage", advancementChoiceBadges: [{ sourceItemId: "strike" }, { sourceItemId: "other" }] } } });
  const updates = [];
  smite.update = async data => updates.push(data);
  const hero = actor([cls(), item({ id: "strike", type: "feat", name: "Ink Strike" }), smite, spell("only", { flags: from("strike.grant") })]);
  hero.items.has = id => hero.items.some(row => row.id === id);
  const deleted = [];
  hero.deleteEmbeddedDocuments = async (_type, ids) => deleted.push(...ids);
  assert.deepEqual(await retireGrantTree(hero, ["strike"]), ["smite"]);
  assert.deepEqual(deleted.sort(), ["only", "strike"]);
  assert.equal(updates[0]["system.sourceItem"], "class:inkmage");
  assert.ok(updates[0]["flags.dnd5e.advancementRoot"] instanceof ForcedDeletion);
  assert.deepEqual(updates[0][`flags.${MODULE_ID}.advancementChoiceBadges`], [{ sourceItemId: "other" }]);
});

test("a released spell stays prepared only when an earlier place is open", async () => {
  const run = async others => {
    const caster = max => Object.assign(cls(), { system: { identifier: "inkmage", spellcasting: { progression: "full", preparation: { max } } } });
    game.actors.set("live", actor([caster(2)]));
    const list = (id, prepared) => spell(id, { level: 1, prepared, flags: { [MODULE_ID]: { classIdentifier: "inkmage", classItemId: "cls" } } });
    const draft = actor([caster(3), list("smite", 1), ...others.map(id => list(id, 1))], { [MODULE_ID]: { sourceActorId: "live" } });
    const smite = draft.items.get("smite");
    smite.update = async data => { smite.system.prepared = data["system.prepared"]; };
    await keepWithinPreparedLimit(draft, draft.items.get("cls"), ["smite"]);
    game.actors.delete("live");
    return smite.system.prepared;
  };
  assert.equal(await run(["a"]), 1);
  // The new place of this level is for the player to fill.
  assert.equal(await run(["a", "b"]), 0);
});

test("a feat that ties its spells to the raised ability does not ask for it", async () => {
  const documents = new Map([["Mist", { uuid: "Mist", type: "spell", name: "Mist", img: "", system: { identifier: "mist", level: 0, properties: new Set() } }]]);
  globalThis.fromUuid = async uuid => documents.get(uuid) ?? null;
  const read = async (words, assignments) => {
    const gift = feat("feat", "general");
    gift.system.description = { value: words };
    gift.advancement = { byId: { asi: { id: "asi", type: "AbilityScoreImprovement", value: { assignments } } }, byLevel: {}, byType: {} };
    const clone = actor([cls(), gift]);
    const session = new CreationChoiceSession({ clone, step: {} }, { kind: null, registry: registry(documents), dry: true, answers: new Map() });
    const configuration = { type: "spell", pool: [{ uuid: "Mist" }], choices: { 4: { count: 1 } }, restriction: {}, allowDrops: false, spell: { ability: ["int", "wis", "cha"] } };
    const { ability } = await session._ItemChoice({ advancement: { id: "pick", item: gift, configuration, _source: { type: "ItemChoice" }, value: {} }, level: 4, base: "pick" });
    return [ability, [...session.questions.values()].some(row => row.kind === "ability")];
  };
  const tied = "The spells' spellcasting ability is the ability increased by this feat.";
  assert.deepEqual(await read(tied, { wis: 1 }), ["wis", false]);
  assert.equal((await read(tied, {}))[1], true);
  assert.deepEqual(await read("Choose an ability.", { wis: 1 }), ["wis", true]);
});

/* ---------------- New target of an Invocation ---------------- */

const own = (identifier, itemId) => ({ identifier, acquisitions: [{ itemId, providerItemIds: [] }] });
const pending = identifier => ({ identifier, acquisitions: [] });
const row = (id, identifier, current, options) => ({ id, name: id, identifier, stale: !current, currentItemId: current ? `item-${current}` : "", currentIdentifier: current ?? "", options });
const read = (rows, answers = {}, over = {}) => [...invocationRetargets(rows, { get: key => answers[key.split(".").at(-1)] ?? null },
  { removeInvocationId: "", removeCantripId: "", pendingCantripIdentifiers: new Set(), ...over })];

test("an Invocation asks for a new target only when it loses its cantrip", () => {
  const options = [own("spark", "item-spark"), own("frost", "item-frost"), pending("thorn")];
  const rows = [row("burn", "agonizing-blast", "spark", options)];
  assert.deepEqual(read(rows), []);
  const swap = { removeCantripId: "item-spark", pendingCantripIdentifiers: new Set(["thorn"]) };
  assert.throws(() => read(rows, {}, swap), /Choose the cantrip that burn improves now/);
  assert.deepEqual(read(rows, { burn: "thorn" }, swap), [["burn", "thorn"]]);
  assert.throws(() => read(rows, { burn: "spark" }, swap), /not an eligible/);
  assert.throws(() => read(rows, { burn: "thorn" }, { removeCantripId: "item-spark" }), /not an eligible/);
  assert.deepEqual(read(rows, {}, { ...swap, removeInvocationId: "burn" }), []);
});

test("a cantrip that leaves with the Invocation that brought it also asks for a new target", () => {
  const options = [{ identifier: "spark", acquisitions: [{ itemId: "item-spark", providerItemIds: ["book"] }] }, own("frost", "item-frost")];
  const rows = [{ ...row("burn", "agonizing-blast", "spark", options), currentProviderItemIds: ["book"] }];
  assert.deepEqual(read(rows, {}, { removeInvocationId: "other" }), []);
  assert.throws(() => read(rows, {}, { removeInvocationId: "book" }), /Choose the cantrip that burn improves now/);
  assert.throws(() => read(rows, { burn: "spark" }, { removeInvocationId: "book" }), /not an eligible/);
  assert.deepEqual(read(rows, { burn: "frost" }, { removeInvocationId: "book" }), [["burn", "frost"]]);
  const alone = [{ ...rows[0], options: options.slice(0, 1) }];
  assert.deepEqual(read(alone, {}, { removeInvocationId: "book" }), [["burn", ""]]);
});

test("without another eligible cantrip the swap goes on, and a later level may give the target", () => {
  assert.deepEqual(read([row("burn", "agonizing-blast", "spark", [own("spark", "item-spark")])], {}, { removeCantripId: "item-spark" }), [["burn", ""]]);
  const stale = [row("burn", "agonizing-blast", null, [own("frost", "item-frost")])];
  assert.deepEqual(read(stale), []);
  assert.deepEqual(read(stale, { burn: "frost" }), [["burn", "frost"]]);
});

test("the same Invocation twice never shares one cantrip", () => {
  const options = [own("spark", "item-spark"), own("frost", "item-frost")];
  const rows = [row("one", "agonizing-blast", "frost", options), row("two", "agonizing-blast", null, options), row("push", "repelling-blast", null, options)];
  assert.throws(() => read(rows, { two: "frost" }), /not an eligible/);
  assert.deepEqual(read(rows, { two: "spark", push: "frost" }), [["two", "spark"], ["push", "frost"]]);
});

test("a cantrip that the player enchanted by hand counts as the target", () => {
  const enchanted = managed => Object.assign(spell("spark"), { effects: [{ type: "enchantment", origin: "Actor.a.Item.burn.Activity.x",
    flags: managed ? { [MODULE_ID]: { nativeEnchantmentBinding: {} } } : {} }] });
  assert.equal(manualTarget(actor([enchanted(false)]), { id: "burn" })?.id, "spark");
  assert.equal(manualTarget(actor([enchanted(false)]), { id: "bur" }), null);
  assert.equal(manualTarget(actor([enchanted(true)]), { id: "burn" }), null);
});
