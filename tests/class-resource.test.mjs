import assert from "node:assert/strict";
import test from "node:test";
import { actor, item } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";
import { AdditionalNativeSpellProgressionService as Service } from "../scripts/services/additional-native-spell-progression-service.mjs";

// All names and data are invented. The levels follow the class level, as a real resource does.
const casterLevel = document => document.items.find(row => row.system?.identifier === "tidecaller")?.system.levels ?? 0;
CONFIG.DND5E.spellcasting = {
  spell: { slots: true }, pact: { slots: true }, innate: { slots: false },
  tide: { slots: false, prepares: true, getAvailableLevels: document => [1, 2, 3].slice(0, Math.ceil(casterLevel(document) / 2)) }
};
CONFIG.DND5E.spellProgression = { tide: { type: "tide" } };

const cls = (identifier, progression, levels = 5) => item({ id: identifier, _id: identifier, type: "class",
  system: { identifier, levels, spellcasting: { progression } } });
const species = () => item({ id: "kin", _id: "kin", type: "race", system: { identifier: "kin" } });
const gift = () => item({ id: "gift", _id: "gift", type: "feat", system: { type: { value: "feat", subtype: "general" } },
  flags: { dnd5e: { advancementOrigin: "tidecaller.asi" } } });
const free = { cast: { type: "utility", consumption: { spellSlot: true } },
  free: { type: "forward", activity: { id: "cast" }, consumption: { targets: [{ type: "itemUses", value: "1" }] } } };
const spell = (id, level, origin, { method = "spell", flags = {} } = {}) => item({ id, _id: id, type: "spell",
  system: { identifier: id, level, method, prepared: 2, uses: { max: "1" }, activities: structuredClone(free) },
  flags: { ...flags, ...(origin ? { dnd5e: { advancementOrigin: `${origin}.grant`, ...flags.dnd5e } } : {}) } });

function commit(items) {
  const draft = actor(items);
  const data = draft.items.map(row => row.toObject());
  Service.assignGrantedSpells(draft, data);
  return Object.fromEntries(data.filter(row => row.type === "spell").map(row => [row._id, row]));
}
const methods = rows => Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, row.system.method]));

test("spells of a species or feat use the resource of a class without slots, and keep the free casting", () => {
  const rows = commit([cls("tidecaller", "tide"), species(), gift(), spell("mist", 2, "kin"), spell("lure", 1, "gift")]);
  assert.deepEqual(methods(rows), { mist: "tide", lure: "tide" });
  assert.deepEqual(rows.mist.system.activities, free);
  assert.equal(rows.mist.system.prepared, 2);
  assert.equal(rows.mist.flags.dnd5e.advancementOrigin, "kin.grant");
});

test("other spells keep their method", () => {
  const rows = commit([cls("tidecaller", "tide", 1), species(), spell("trick", 0, "kin"), spell("deep", 2, "kin"),
    spell("inborn", 1, "kin", { method: "innate" }), spell("byhand", 1), spell("own", 1, "tidecaller"),
    spell("copy", 1, "kin", { flags: { dnd5e: { cachedFor: ".Item.kin.Activity.cast" } } })]);
  assert.deepEqual(methods(rows), { trick: "spell", deep: "spell", inborn: "innate", byhand: "spell", own: "spell", copy: "spell" });
});

test("a character with slots, or without spellcasting, does not change", () => {
  for (const classes of [[cls("mage", "full")], [cls("binder", "pact")], [cls("brute", "none")], [cls("tidecaller", "tide"), cls("mage", "full")]]) {
    assert.equal(commit([...classes, species(), spell("mist", 1, "kin")]).mist.system.method, "spell", classes.map(row => row.id).join("/"));
  }
  assert.equal(commit([cls("tidecaller", "tide"), cls("brute", "none"), species(), spell("mist", 1, "kin")]).mist.system.method, "tide");
});

test("a slot class that comes later gives the slots back to these spells", () => {
  const moved = commit([cls("tidecaller", "tide"), species(), spell("mist", 1, "kin")]).mist;
  assert.equal(moved.flags[MODULE_ID].slotMethod, "spell");
  const later = commit([cls("tidecaller", "tide"), cls("mage", "full", 1), species(), item({ ...moved, id: "mist" })]).mist;
  assert.equal(later.system.method, "spell");
  // The next Level Up of the same character finds nothing left to do.
  const again = commit([cls("tidecaller", "tide"), species(), item({ ...moved, id: "mist" })]).mist;
  assert.equal(again.system.method, "tide");
  assert.equal(again.flags[MODULE_ID].slotMethod, "spell");
});

test("an activity that would ask for a spell slot stops asking when the class has none", () => {
  const scaled = (id, method, origin) => {
    const row = spell(id, 1, origin, { method });
    row.system.activities = { hit: { type: "attack", consumption: { spellSlot: true, scaling: { allowed: true, max: "" } } }, look: { type: "utility" } };
    return row;
  };
  const allowed = row => row.system.activities.hit.consumption.scaling.allowed;
  const rows = commit([cls("tidecaller", "tide"), species(), scaled("own", "tide"), scaled("kinly", "spell", "kin"), scaled("inborn", "innate", "kin")]);
  assert.deepEqual(Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, allowed(row)])), { own: false, kinly: false, inborn: true });
  assert.equal(rows.own.system.activities.hit.consumption.spellSlot, true);
  // The spell of the species returns to the slots of a class that came later, and so does its scaling.
  const later = commit([cls("tidecaller", "tide"), cls("mage", "full", 1), species(), item({ ...rows.kinly, id: "kinly" })]).kinly;
  assert.equal(later.system.method, "spell");
  assert.equal(allowed(later), true);
  assert.equal(allowed(commit([cls("mage", "full"), scaled("bolt", "spell")]).bolt), true);
});
