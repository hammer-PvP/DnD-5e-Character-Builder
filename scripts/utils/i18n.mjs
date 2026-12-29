/**
 * The words of Character Builder, in the language that this browser uses in Foundry.
 * They live in lang/en.json, and Foundry falls back to English for a missing one.
 *
 * Foundry loads the languages after the `init` hook. A constant that is read when the file
 * loads must therefore be a getter or a function, never a call at the top level.
 * No code may compare or search these words: keep an id beside them.
 */
export function t(key, data) {
  return data ? game.i18n.format(key, data) : game.i18n.localize(key);
}

/** A sentence that changes with a number. `key` has the forms `one` and `other`. */
export function tn(key, count, data) {
  return t(`${key}.${count === 1 ? "one" : "other"}`, data);
}
