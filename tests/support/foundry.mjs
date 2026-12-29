/** Minimal Foundry stand-in: enough to load services and test their logic. It is not Foundry. */
class Base {}
const clone = value => value === undefined ? undefined : structuredClone(value);
const getProperty = (object, key) => String(key).split(".").reduce((value, part) => value?.[part], object);
const utils = {
  deepClone: clone,
  duplicate: clone,
  getProperty,
  hasProperty: (object, key) => getProperty(object, key) !== undefined,
  escapeHTML: value => String(value),
  randomID: () => "0123456789abcdef",
  mergeObject: (original, other = {}) => Object.assign(original, other),
  isEmpty: value => !value || Object.keys(value).length === 0
};

globalThis.foundry = {
  utils,
  applications: {
    api: { ApplicationV2: Base, DialogV2: Base, HandlebarsApplicationMixin: Parent => class extends Parent {} },
    handlebars: {}, ux: { TextEditor: { implementation: { enrichHTML: async value => value } } }, apps: {}
  },
  abstract: {}, data: {}, documents: {}
};
globalThis.Hooks = { on: () => 0, once: () => 0, off() {}, call: () => true, callAll: () => true };
globalThis.CONFIG = { DND5E: { spellcasting: {}, spellProgression: {} } };
const words = JSON.parse(await (await import("node:fs/promises")).readFile(new URL("../../lang/en.json", import.meta.url), "utf8"));
globalThis.game = {
  user: { isGM: true }, users: [], actors: new Map(), modules: new Map(),
  settings: { get: () => ({}) },
  i18n: { lang: "en", localize: key => words[key] ?? key,
    format: (key, data = {}) => (words[key] ?? key).replace(/{[^}]+}/g, field => data[field.slice(1, -1)]) }
};
globalThis.ui = { notifications: { warn() {}, error() {}, info() {} } };

/** Create a document-like Item with the parts of the API that services read. */
export function item(data) {
  return {
    flags: {}, name: data.id, ...data,
    getFlag(scope, key) { return getProperty(this.flags?.[scope], key); },
    toObject() { const { getFlag, toObject, actor, ...source } = this; return clone(source); }
  };
}

/** Create an Actor whose items collection is an array with get(). */
export function actor(items, flags = {}) {
  const collection = [...items];
  collection.get = id => items.find(entry => entry.id === id);
  const document = {
    id: "actor", type: "character", flags, items: collection,
    getFlag(scope, key) { return getProperty(this.flags?.[scope], key); }
  };
  for (const entry of items) entry.actor = document;
  return document;
}
