import assert from "node:assert/strict";
import test from "node:test";
import "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";

// All names, traits and rules below are invented. The stand-ins copy only the
// shape of the data and the conditions under which a source module opens a window.
const SOURCE = "phantyr-mecanicas";
const ANCESTRY = "ancestralidade-compartilhada";
const ARCHCASTER = "arquiconjurador";
const EXTRA = "extraSkill000000";
const clone = value => value === undefined ? undefined : structuredClone(value);

class ForcedReplacement { constructor(value) { this.value = value; } static create(value) { return new this(value); } }
class ForcedDeletion {}
foundry.data.operators = { ForcedReplacement, ForcedDeletion };
let sequence = 0;
foundry.utils.randomID = () => `id${String(++sequence).padStart(14, "0")}`;
foundry.utils.getRoute = path => `/${path}`;

const hooks = new Map();
Hooks.on = (name, handler) => { (hooks.get(name) ?? hooks.set(name, new Set()).get(name)).add(handler); return handler; };
Hooks.off = (name, handler) => hooks.get(name)?.delete(handler);
Hooks.call = (name, ...args) => [...hooks.get(name) ?? []].every(handler => handler(...args) !== false);
Hooks.callAll = (name, ...args) => { for (const handler of [...hooks.get(name) ?? []]) handler(...args); return true; };

function assign(target, changes) {
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split(".");
    const last = keys.pop();
    const node = keys.reduce((object, key) => object[key] ??= {}, target);
    if (value instanceof ForcedDeletion) delete node[last];
    else if (value instanceof ForcedReplacement) node[last] = clone(value.value);
    else if (value && typeof value === "object" && !Array.isArray(value)) assign(node[last] ??= {}, value);
    else node[last] = clone(value);
  }
}

class Collection extends Array {
  static get [Symbol.species]() { return Array; }
  get(id) { return this.find(row => row.id === id); }
  has(id) { return Boolean(this.get(id)); }
}

class FakeItem {
  constructor(data, parent) {
    this.source = { system: {}, flags: {}, effects: [], ...clone(data) };
    this.source.system.advancement ??= {};
    this.parent = this.actor = parent;
  }
  get id() { return this.source._id; }
  get type() { return this.source.type; }
  get name() { return this.source.name; }
  get img() { return this.source.img; }
  get system() { return this.source.system; }
  get flags() { return this.source.flags; }
  get effects() { const rows = new Collection(); for (const row of this.source.effects) rows.push({ ...row, id: row._id }); return rows; }
  getFlag(scope, key) { return this.flags[scope]?.[key]; }
  toObject() { return clone(this.source); }
  updateSource(changes) { assign(this.source, changes); }
  async update(changes) { this.updateSource(changes); }
  async createEmbeddedDocuments(_type, rows) {
    const created = rows.map(row => ({ _id: foundry.utils.randomID(), ...clone(row) }));
    this.source.effects.push(...created);
    return created;
  }
  async deleteEmbeddedDocuments(_type, ids) { this.source.effects = this.source.effects.filter(row => !ids.includes(row._id)); }
}

class FakeActor {
  constructor(flags = {}, { level = 4 } = {}) {
    this.flags = { [MODULE_ID]: flags };
    this.items = new Collection();
    this.opened = [];
    this.system = { details: { level }, skills: { oak: { value: 1 }, elm: { value: 0 }, fir: { value: 0 } } };
  }
  getFlag(scope, key) { return this.flags[scope]?.[key]; }
  /** Same order as Foundry: preCreate on each document, then creation, then the source module reacts. */
  create(rows, options = { keepId: true }) {
    const documents = rows.map(row => new FakeItem(row, this));
    for (const item of documents) SourceFeatChoiceService.prepareCreate(item, options);
    for (const item of documents) this.items.push(item);
    for (const item of documents) this.opened.push(...sourceWindows(item));
    return documents;
  }
  clone() {
    const copy = new FakeActor({}, { level: this.system.details.level });
    copy.system = clone(this.system);
    for (const item of this.items) copy.items.push(new FakeItem(item.toObject(), copy));
    return copy;
  }
}

/** When the source module would open one of its own windows. */
function sourceWindows(item) {
  if (item.type !== "feat") return [];
  if (item.system.identifier === ANCESTRY && !item.flags[SOURCE]?.ancestrySetup
    && !Object.keys(item.system.advancement).length) return [ANCESTRY];
  if (item.system.identifier === ARCHCASTER && !item.actor.items.some(owner => owner.source.effects
    .some(effect => effect.flags?.[SOURCE]?.archcasterPreparation?.featId === item.id))) return [ARCHCASTER];
  return [];
}

const trait = (id, name) => ({ uuid: `Compendium.test.traits.Item.${id}`, name, type: "feat",
  system: { identifier: id, type: { value: "race" } }, toObject: () => ({ name, type: "feat", system: { identifier: id } }) });
const TRAITS = [trait("glow", "Glow"), trait("roots", "Roots"), trait("shell", "Shell")];
const traitAt = uuid => TRAITS.find(row => row.uuid === uuid);
const PROFILES = [
  { id: "moss-glow", family: "moss", identifier: "glow", mode: "native", trait: TRAITS[0].uuid, advances: [] },
  { id: "moss-roots", family: "moss", identifier: "roots", mode: "native", trait: TRAITS[1].uuid, advances: [
    { _id: "rootsTrait", type: "Trait", level: 0, name: "Rooted", configuration: { choices: [{ count: 1, pool: ["skills:elm", "skills:oak"] }] } }
  ] },
  { id: "rock-shell", family: "rock", identifier: "shell", mode: "native", trait: TRAITS[2].uuid, advances: [] }
];
const extraSkillAdvancement = () => ({ _id: EXTRA, type: "Trait", level: 0, value: {}, configuration: { choices: [{ count: 1, pool: ["skills:*"] }] } });
const FILES = {
  "ancestry/catalog.mjs": {
    FEAT: ANCESTRY, EXTRA_SKILL: EXTRA, SCHEMA_VERSION: 1, DRACONIC_ANCESTORS: { tin: { label: "Tin", damage: "noise" } },
    speciesFamily: identifier => ["moss", "rock"].includes(identifier) ? identifier : null,
    eligibleProfiles: family => PROFILES.filter(row => row.family !== family)
  },
  "ancestry/sources.mjs": { resolveProfile: async profile => ({ species: { name: profile.family, uuid: `species.${profile.family}` },
    trait: traitAt(profile.trait), advances: clone(profile.advances) }) },
  "ancestry/prepare.mjs": { extraSkillAdvancement, buildPlan: ({ profile, advances, randomID }) => ({
    advancements: [{ _id: randomID(), type: "ItemGrant", level: 0, value: {}, configuration: { items: [{ uuid: profile.trait }] } },
      ...advances.map(row => ({ ...row, _id: randomID(), value: {} })), extraSkillAdvancement()],
    sourceAdvancementIds: advances.map(row => row._id), ability: null, damageType: null, dragon: null }) },
  "ancestry/native-effects.mjs": { fieldEffects: () => [], lineageEffects: () => null },
  "ancestry/srd-6.1.mjs": { guardSrd61Grant: () => null },
  "dnd5e-units.mjs": { convertLengthValue: value => value },
  "feats/archcaster-preparation.mjs": { preparationTargets: actor => actor.items.filter(row => row.type === "class")
    .map(row => ({ id: row.id, label: row.name })) }
};

/** The parts of the D&D5e manager that this flow uses, for Trait and ItemGrant only. */
class FakeManager {
  constructor(actor) { this.actor = actor; this.clone = actor.clone(); this.steps = []; }
  static forNewAdvancement(actor, itemId, advancements) {
    const manager = new this(actor);
    const item = manager.clone.items.get(itemId);
    for (const { data } of advancements) {
      const known = Object.hasOwn(item.system.advancement, data._id);
      item.source.system.advancement[data._id] = clone(data);
      const advancement = { id: data._id, data: item.source.system.advancement[data._id], item };
      // D&D5e restores an Advancement whose ID was already on the Item instead of applying it.
      manager.steps.push({ type: known ? "restore" : "forward", flow: { advancement, level: data.level,
        getAutomaticApplicationValue: async () => data.type === "ItemGrant" ? { selected: data.configuration.items.map(row => row.uuid) } : false } });
    }
    return manager;
  }
  static forDeletedAdvancement(actor, itemId, id) {
    const manager = new this(actor);
    const item = manager.clone.items.get(itemId);
    const data = item.system.advancement[id];
    if (data) manager.steps.push({ type: "delete", flow: { advancement: { id, data, item }, level: data.level } });
    return manager;
  }
  async render() {
    for (const { type, flow } of this.steps) {
      const { data, item, id } = flow.advancement;
      if (type === "restore") continue;
      if (type === "delete") {
        for (const key of data.value.chosen ?? []) this.clone.system.skills[key.split(":")[1]].value = 0;
        for (const added of Object.keys(data.value.added ?? {})) this.clone.items.splice(this.clone.items.findIndex(row => row.id === added), 1);
        delete item.source.system.advancement[id];
        continue;
      }
      const answer = await flow.getAutomaticApplicationValue();
      if (answer === false) throw new Error("A native window would open.");
      for (const key of answer.chosen ?? []) this.clone.system.skills[key.split(":")[1]].value = 1;
      if (answer.chosen) data.value = { chosen: answer.chosen };
      if (answer.selected) {
        data.value = { added: {} };
        for (const uuid of answer.selected) {
          const source = traitAt(uuid);
          const granted = new FakeItem({ _id: foundry.utils.randomID(), type: "feat", name: source.name, system: { identifier: source.system.identifier, type: { value: "race" }, prerequisites: { items: ["race:moss"] } },
            flags: { dnd5e: { sourceId: uuid, advancementOrigin: `${item.id}.${id}` } } }, this.clone);
          Hooks.callAll("dnd5e.advancementCreateItemData", { actor: this.clone }, granted);
          this.clone.items.push(granted);
          data.value.added[granted.id] = uuid;
        }
      }
    }
    const { actor } = this;
    actor.system = clone(this.clone.system);
    for (const row of this.clone.items) {
      const current = actor.items.get(row.id);
      if (current) current.source = row.toObject();
      else actor.create([row.toObject()]);
    }
    for (const row of [...actor.items]) if (!this.clone.items.has(row.id)) actor.items.splice(actor.items.indexOf(row), 1);
    Hooks.callAll("dnd5e.advancementManagerComplete", this);
  }
}

globalThis.HTMLElement = class {};
globalThis.document = { addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
globalThis.requestAnimationFrame = callback => setTimeout(callback, 0);
globalThis.dnd5e = { applications: { advancement: { AdvancementManager: FakeManager } } };
const advancementType = { documentClass: class { constructor(data) { this.data = data; } } };
Object.assign(CONFIG.DND5E, {
  skills: { oak: { label: "Oak" }, elm: { label: "Elm" }, fir: { label: "Fir" } }, damageTypes: {}, abilities: {},
  advancementTypes: { Trait: advancementType, ItemGrant: advancementType }
});
game.modules.set(SOURCE, { active: true });

const { SourceFeatChoiceService } = await import("../scripts/services/source-feat-choice-service.mjs");
const { SharedAncestryService } = await import("../scripts/services/shared-ancestry-service.mjs");
const { ArchcasterPreparationService } = await import("../scripts/services/archcaster-preparation-service.mjs");
const { AdvancementCompletionGateService } = await import("../scripts/services/advancement-completion-gate-service.mjs");
const { reconcileEmbeddedDocuments } = await import("../scripts/utils/embedded-document-utils.mjs");
const load = async file => FILES[file];
await SharedAncestryService.ready(load);
await ArchcasterPreparationService.ready(load);

const registry = { load: async () => {}, isUuidAllowed: () => true };
const species = identifier => ({ _id: `species-${identifier}`, type: "race", name: identifier, system: { identifier } });
const ancestryFeat = () => ({ _id: "ancestryFeat0000", type: "feat", name: "Shared", system: { identifier: ANCESTRY, description: { value: "<p>Text</p>" } } });
const archcasterFeat = () => ({ _id: "archcasterFeat00", type: "feat", name: "Arch", system: { identifier: ARCHCASTER, advancement: { asi: { _id: "asi" } } } });
const caster = id => ({ _id: id, type: "class", name: id, system: { identifier: id } });
const form = values => ({ get: key => values[key] ?? null });
const draftWith = (...rows) => { const draft = new FakeActor({ isLevelUpDraft: true }); draft.create(rows); return draft; };
const rootsForm = (skill = "skills:fir") => form({ "sourceFeat.ancestry.profile": "moss-roots",
  "sourceFeat.ancestry.moss-roots.0.0.0": "skills:elm", "sourceFeat.ancestry.skill": skill });

test("the stand-in reproduces both source windows on an unprotected Actor", () => {
  const live = new FakeActor();
  live.create([species("rock"), caster("sage"), ancestryFeat(), archcasterFeat()]);
  assert.deepEqual(live.opened, [ANCESTRY, ARCHCASTER]);
});

test("Shared Ancestry is chosen on the draft and commits without a source window", async () => {
  const draft = draftWith(species("rock"), ancestryFeat());
  assert.deepEqual(draft.opened, []);
  assert.equal(SourceFeatChoiceService.issues(draft).length, 1);

  const { ancestry } = await SourceFeatChoiceService.buildContext(draft, registry);
  assert.deepEqual(ancestry.groups.flatMap(group => group.items.map(row => row.value)), ["moss-glow", "moss-roots"]);
  assert.deepEqual(ancestry.skills.map(row => row.value), ["skills:elm", "skills:fir"]);
  assert.deepEqual(ancestry.fields.map(row => row.options.map(option => option.value)), [["skills:elm"]]);

  const created = await SourceFeatChoiceService.apply(draft, registry, rootsForm());
  assert.equal(created.length, 1);
  assert.equal(draft.system.skills.elm.value, 1);
  assert.equal(draft.system.skills.fir.value, 1);
  assert.deepEqual(SourceFeatChoiceService.issues(draft), []);
  const feat = draft.items.get("ancestryFeat0000");
  assert.equal(feat.flags[SOURCE].ancestrySetup.profile, "moss-roots");
  // The trait names its own species as a prerequisite, which this character never meets.
  AdvancementCompletionGateService.assertItemPrerequisites(draft);
  assert.deepEqual([...SharedAncestryService.movedAdvancementIds(draft, draft.items.get(created[0]))], ["rootsTrait"]);
  assert.deepEqual(draft.opened, []);

  const live = new FakeActor();
  live.create(draft.items.map(item => item.toObject()));
  assert.deepEqual(live.opened, []);
});

test("an incomplete or repeated Shared Ancestry choice is refused before the draft changes", async () => {
  const draft = draftWith(species("rock"), ancestryFeat());
  const before = JSON.stringify(draft.items.map(item => item.toObject()));
  for (const data of [form({}), form({ "sourceFeat.ancestry.profile": "rock-shell", "sourceFeat.ancestry.skill": "skills:fir" }),
    rootsForm(null), rootsForm("skills:elm"), rootsForm("skills:oak")]) {
    await assert.rejects(SourceFeatChoiceService.apply(draft, registry, data));
    assert.equal(JSON.stringify(draft.items.map(item => item.toObject())), before);
  }
});

test("a feat with native Advancements or a finished setup is left to its source", () => {
  const native = ancestryFeat();
  native.system.advancement = { own: { _id: "own", type: "Trait" } };
  const draft = draftWith(species("rock"), native);
  assert.deepEqual(Object.keys(draft.items.get(native._id).system.advancement), ["own"]);
  assert.deepEqual(SourceFeatChoiceService.issues(draft), []);
});

test("changed source files block the feat instead of guessing", async () => {
  await SharedAncestryService.ready(async file => file === "ancestry/prepare.mjs" ? {} : FILES[file]);
  try {
    const draft = draftWith(species("rock"), ancestryFeat());
    assert.equal(SourceFeatChoiceService.issues(draft).length, 1);
    assert.match((await SourceFeatChoiceService.buildContext(draft, registry)).ancestry.error, /not supported/);
    await assert.rejects(SourceFeatChoiceService.apply(draft, registry, rootsForm()), /not supported/);
  } finally { await SharedAncestryService.ready(load); }
});

test("a species change in Character Creation reopens the choice", async () => {
  const draft = new FakeActor({ isDraft: true }, { level: 0 });
  draft.create([species("rock"), ancestryFeat()]);
  await SourceFeatChoiceService.apply(draft, registry, rootsForm());
  draft.items.splice(0, 1, new FakeItem(species("moss"), draft));
  assert.match(SourceFeatChoiceService.issues(draft)[0].title, /another species/);

  assert.equal(await SharedAncestryService.reset(draft), true);
  assert.equal(draft.items.length, 2);
  assert.equal(draft.system.skills.elm.value + draft.system.skills.fir.value, 0);
  const feat = draft.items.get("ancestryFeat0000");
  assert.equal(feat.system.description.value, "<p>Text</p>");
  assert.equal(SharedAncestryService.isPending(feat), true);
  assert.deepEqual(sourceWindows(feat), []);
});

test("copies of an older character stay quiet and a backup returns to the exact data", async () => {
  const rows = [species("rock"), { ...ancestryFeat(), system: { ...ancestryFeat().system, advancement: {} } }];
  const before = JSON.stringify(rows);
  const ids = SharedAncestryService.protectItems(rows);
  const backup = new FakeActor();
  backup.create(rows);
  assert.deepEqual(backup.opened, []);
  await SharedAncestryService.unprotect(backup, ids);
  assert.deepEqual(backup.items.get(ids[0]).system.advancement, JSON.parse(before)[1].system.advancement);
});

test("Archcaster is chosen on the draft and its window stays closed while the class is still pending", async () => {
  const draft = draftWith(caster("sage"), caster("bard"), archcasterFeat());
  assert.deepEqual(draft.opened, []);
  assert.equal(SourceFeatChoiceService.issues(draft).length, 1);
  await assert.rejects(SourceFeatChoiceService.apply(draft, registry, form({})), /Choose the class/);
  await SourceFeatChoiceService.apply(draft, registry, form({ "sourceFeat.archcaster.class": "bard" }));
  assert.deepEqual(SourceFeatChoiceService.issues(draft), []);
  const change = draft.items.get("bard").source.effects[0].system.changes[0];
  assert.deepEqual([change.key, change.value], ["system.spellcasting.preparation.formula", "@prof"]);

  // Use the real commit order: new Items first, then the effects of existing Items.
  const live = new FakeActor();
  live.create([caster("sage"), caster("bard")]);
  live.getEmbeddedCollection = () => live.items;
  live.createEmbeddedDocuments = async (_type, rows, options) => live.create(rows, options);
  const order = [];
  const target = live.items.get("bard");
  const effects = () => target.source.effects.map(row => ({ id: row._id, toObject: () => clone(row) }));
  target.getEmbeddedCollection = () => ({ get: id => effects().find(row => row.id === id), filter: test => effects().filter(test) });
  target.createEmbeddedDocuments = async (_type, rows) => { order.push(live.items.has("archcasterFeat00")); target.source.effects.push(...clone(rows)); return rows; };
  await reconcileEmbeddedDocuments(live, "Item", draft.items.map(item => item.toObject()), {});
  assert.deepEqual(order, [true]);
  assert.deepEqual(live.opened, []);
  assert.equal(target.source.effects.length, 1);
});
