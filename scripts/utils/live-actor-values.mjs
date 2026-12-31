/**
 * Values that change while the character is being played. A Level Up draft holds the ones from
 * when it was opened, so the commit keeps those that the live Actor has now.
 */
const LIVE_VALUES = /^system\.(?:attributes\.(?:hp\.(?:value|temp|tempmax)|death\b.*|exhaustion|inspiration)|spells\.[^.]+\.(?:value|override)|currency\b.*|resources\.[^.]+\.value|details\.xp\.value)$/;

export function withoutLiveValues(flatUpdate) {
  return Object.fromEntries(Object.entries(flatUpdate).filter(([path]) => !LIVE_VALUES.test(path)));
}

/** Ordinary spell slots and Pact Magic. Any other resource belongs to the module that adds it. */
export function spellSlots(actor) {
  return Object.fromEntries(Object.entries(actor.system?.spells ?? {}).filter(([key]) => /^(?:spell[1-9]|pact)$/.test(key))
    .map(([key, slot]) => [key, { value: Number(slot.value) || 0, max: Number(slot.max) || 0 }]));
}

/**
 * The slots that the character gained since `before` enter ready to use. A spent slot stays
 * spent, and a maximum that the GM fixed does not grow, so it adds nothing.
 */
export function gainedSlotUpdate(actor, before = {}) {
  const update = {};
  for (const [key, { max }] of Object.entries(spellSlots(actor))) {
    const old = before[key] ?? { value: 0, max: 0 };
    if (max > old.max) update[`system.spells.${key}.value`] = Math.min(max, old.value + max - old.max);
  }
  return update;
}
