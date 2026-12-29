import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";
import { SourceRegistry } from "../scripts/services/source-registry.mjs";
import { EpicBoonService as Boons } from "../scripts/services/epic-boon-service.mjs";

let settings = {};
const UUID = "Compendium.test.feats.Item.boon";

function hero(level, flags = {}) {
  const document = Object.assign(actor([item({ id: "cls", type: "class", system: { identifier: "lancer", levels: level } })], { [MODULE_ID]: flags }),
    { isOwner: true, system: { details: { level }, abilities: {} }, setFlag: async (scope, key, value) => { document.flags[scope][key] = value; } });
  return document;
}

async function within(changes, run) {
  const { get } = game.settings;
  settings = { enableEpicBoons: true, enableGrantEpicBoons: true, ...changes };
  game.settings.get = () => settings;
  try { return await run(); } finally { game.settings.get = get; }
}

test("Only for Eligible Characters keeps the grant for level 20, and is on by default", () => within({}, async () => {
  assert.equal(Boons.grantEligibility(hero(20)).eligible, true);
  assert.equal(Boons.grantEligibility(hero(19)).eligible, false);
  await assert.rejects(Boons.grant(hero(7)), /level 20/);
  settings.epicBoonsOnlyForEligible = false;
  const early = hero(7);
  assert.equal((await Boons.grant(early)).levelWaived, true);
  assert.match(Boons.grantEligibility(early).reason, /already pending/);
  assert.equal((await Boons.grant(hero(20))).levelWaived, undefined);
}));

/** Let the player choose the boon, and read which level its prerequisites were checked against. */
async function claim(document, { missing = [], owned = false } = {}) {
  const levels = [];
  const boon = item({ id: "boon", type: "feat", name: "Boon of Tests", uuid: UUID, system: { identifier: "boon", type: { value: "feat", subtype: "epicBoon" },
    prerequisites: { level: 19 }, assertPrerequisites: (_actor, { level }) => { levels.push(level); return level >= 19 && !missing.length ? true : ["Not yet.", ...missing]; } } });
  if (owned) document.items.push(item({ id: "had", type: "feat", system: { identifier: "boon", type: { value: "feat", subtype: "epicBoon" } } }));
  const refused = [];
  let asked = 0;
  globalThis.fromUuid = async () => boon;
  globalThis.dnd5e = { applications: { CompendiumBrowser: { selectOne: async () => asked++ ? null : UUID } } };
  const { DialogV2 } = foundry.applications.api;
  foundry.applications.api.DialogV2 = { wait: async ({ content }) => { refused.push(content); return "choose"; } };
  Object.assign(SourceRegistry.prototype, { load: async () => {}, isUuidAllowed: () => true });
  try { return { result: await Boons.claim(document).catch(error => error), levels, refused }; }
  finally { foundry.applications.api.DialogV2 = DialogV2; }
}

test("an early grant waives the level only", () => within({}, async () => {
  const waived = { pendingEpicBoonGift: { available: true, levelWaived: true } };
  const { levels, refused } = await claim(hero(7, structuredClone(waived)));
  assert.equal(levels[0], 19);
  assert.deepEqual(refused, []);
  assert.match((await claim(hero(7, structuredClone(waived)), { missing: ["Needs a crown."] })).refused[0], /Needs a crown/);
  assert.match((await claim(hero(7, structuredClone(waived)), { owned: true })).refused[0], /already owned/);
  // A grant for level 20 does not work earlier.
  assert.match((await claim(hero(7, { pendingEpicBoonGift: { available: true } }))).result.message, /level 20/);
}));

test("an open Level Up is finished before the Epic Boon", () => within({}, async () => {
  game.actors.set("open", {});
  try {
    const { result } = await claim(hero(7, { pendingEpicBoonGift: { available: true, levelWaived: true }, levelUpDraftId: "open" }));
    assert.match(result.message, /pending Level Up/);
  } finally { game.actors.delete("open"); }
}));
