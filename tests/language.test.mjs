import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import "./support/foundry.mjs";
import { UNUSED_FILES } from "../tools/build-package.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const words = JSON.parse(await readFile(join(root, "lang/en.json"), "utf8"));
const FORMS = /\.(one|other)$/;

async function sources(folder, extension) {
  const rows = [];
  for (const entry of await readdir(join(root, folder), { recursive: true })) {
    const path = `${folder}/${entry}`.replaceAll("\\", "/");
    if (path.endsWith(extension) && !UNUSED_FILES.includes(path)) rows.push({ path, text: await readFile(join(root, path), "utf8") });
  }
  return rows;
}
const scripts = await sources("scripts", ".mjs");
const templates = await sources("templates", ".hbs");
const fields = text => new Set([...text.matchAll(/{([^}]+)}/g)].map(match => match[1]));

/** The text of `{ … }` that starts at this position, or "" when there is none. */
function braces(text, start) {
  if (text[start] !== "{") return "";
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    if (text[index] === "{") depth++;
    else if (text[index] === "}" && !--depth) return text.slice(start, index + 1);
  }
  return "";
}

test("importing the module reads no words, because Foundry has not loaded the language yet", async () => {
  const { localize, format } = game.i18n;
  game.i18n.localize = game.i18n.format = key => { throw new Error(`${key} was read while the files load`); };
  try {
    const { once } = Hooks;
    let init = null;
    Hooks.once = (name, start) => { if (name === "init") init = start; };
    for (const { path } of scripts) await import(pathToFileURL(join(root, path)));
    Hooks.once = once;
    // The start of the module: everything that it registers in Foundry.
    const registered = [];
    const register = (_module, key, data) => { registered.push(key); JSON.stringify(data); };
    Object.assign(game.settings, { register, registerMenu: register });
    game.keybindings = { register };
    game.system = { id: "dnd5e", version: "6.1.2" };
    globalThis.Handlebars = { registerHelper() {}, escapeExpression: String };
    foundry.applications.handlebars.loadTemplates = globalThis.loadTemplates = async () => [];
    game.modules.set("dnd5e-character-builder", {});
    await init();
    assert.ok(registered.includes("openBuilder") && registered.includes("configuration"));
  } finally { Object.assign(game.i18n, { localize, format }); }
});

test("every text that the module asks for exists, and none is left over", () => {
  const manifest = JSON.stringify(scripts.map(row => row.text)) + JSON.stringify(templates.map(row => row.text));
  const asked = new Set([...manifest.matchAll(/["'`\\](CB\.\w[\w.]*\w)(?=\\?["'`])/g)].map(match => match[1]));
  const known = key => key in words || `${key}.other` in words;
  assert.deepEqual([...asked].filter(key => key !== "CB.ChoiceInstructions" && !known(key)), []);
  // These two groups build the end of the key in the code. Their own tests read them.
  const built = /^CB\.(Badge|ChoiceInstructions|Ordinal)\./;
  assert.deepEqual(Object.keys(words).filter(key => !built.test(key) && !asked.has(key) && !asked.has(key.replace(FORMS, ""))), []);
});

test("each file that writes a text imports the function that reads it", () => {
  const wrong = [];
  for (const { path, text } of scripts) {
    if (path === "scripts/utils/i18n.mjs") continue;
    const imported = /import {([^}]*)} from "[^"]*i18n\.mjs"/.exec(text)?.[1] ?? "";
    for (const name of ["t", "tn"]) {
      const uses = new RegExp(`(?<![\\w$.#])${name}\\(`).test(text);
      if (uses !== new RegExp(`\\b${name}\\b`).test(imported)) wrong.push(`${path}: ${name}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test("a number has both forms, and no text sits under the name of another", () => {
  for (const key of Object.keys(words)) {
    if (FORMS.test(key)) for (const form of ["one", "other"]) assert.ok(key.replace(FORMS, `.${form}`) in words, key);
    for (let parent = key; parent.includes(".");) assert.ok(!((parent = parent.slice(0, parent.lastIndexOf("."))) in words), `${key} sits under ${parent}`);
  }
});

test("each text receives the values that it names", () => {
  const missing = [];
  const check = (path, key, given) => {
    for (const text of [words[key], words[`${key}.one`], words[`${key}.other`]]) {
      for (const field of fields(text ?? "")) if (!new RegExp(`\\b${field}\\b`).test(given)) missing.push(`${path}: ${key} {${field}}`);
    }
  };
  for (const { path, text } of scripts) {
    for (const match of text.matchAll(/\bt\("(CB\.[\w.]+)"(?:,\s*)?/g)) check(path, match[1], braces(text, match.index + match[0].length));
  }
  for (const { path, text } of templates) {
    for (const match of text.matchAll(/(?:localize|dnd5eCharacterBuilder(?:Text|Html|Plural)) ["'](CB\.[\w.]+)["']([^}]*)}/g)) check(path, match[1], match[2]);
  }
  assert.deepEqual(missing, []);
});

test("the templates hold no text of their own", () => {
  const left = [];
  for (const { path, text } of templates) {
    const visible = text.replace(/{{!--[\s\S]*?--}}|{{[\s\S]*?}}/g, "\u0001").replace(/<[^>]*>/g, "\n").replace(/&\w+;/g, " ");
    for (const line of visible.split("\n")) if (/[A-Za-z]{2}/.test(line)) left.push(`${path}: ${line.trim()}`);
    // Words in an attribute, or given to a partial.
    for (const [whole, , value] of text.matchAll(/\b(?:placeholder|title|aria-label|alt|data-tooltip|label|text|hint)=(["'])((?:{{[\s\S]*?}}|(?!\1)[\s\S])*)\1/g)) {
      if (/[A-Za-z]{2}/.test(value.replace(/{{[\s\S]*?}}/g, ""))) left.push(`${path}: ${whole}`);
    }
  }
  assert.deepEqual(left, []);
});

test("sheet badges keep the words that everyone shares, and only their display changes", async () => {
  const { badgeText } = await import("../scripts/utils/badge-text.mjs");
  const stored = ["Weapon Mastery [Longsword (Sap), Dagger (Nick)]", "Land: Arid", "Signature Spell 1", "Arid Land Spells · Fire Bolt",
    "Mystic Arcanum · Level 6", "Missing Target: Fire Bolt", "Choices: Acrobatics +1", "Known Forms: 4", "Anything: a, b"];
  for (const text of stored) assert.equal(badgeText(text), text);
  const { localize, format } = game.i18n;
  const other = { "CB.Badge.WeaponMastery": "Maestria", "CB.Badge.Land": "Terra", "CB.Badge.Arid": "Árida", "CB.Badge.LandSpells": "Magias da Terra {land}" };
  game.i18n.localize = key => other[key] ?? localize(key);
  game.i18n.format = (key, data) => other[key]?.replace("{land}", data.land) ?? format(key, data);
  try {
    assert.equal(badgeText(stored[0]), "Maestria [Longsword (Sap), Dagger (Nick)]");
    assert.equal(badgeText("Land: Arid"), "Terra: Árida");
    assert.equal(badgeText(stored[3]), "Magias da Terra Árida · Fire Bolt");
  } finally { Object.assign(game.i18n, { localize, format }); }
});

test("the kinds of proficiency of D&D5e follow the language, and the words of a translated D&D5e stay", async () => {
  const { choiceGroups, traitRows } = await import("../scripts/utils/creation-choice-view.mjs");
  const { systemText } = await import("../scripts/utils/system-text.mjs");
  const translated = JSON.parse(await readFile(join(root, "lang/pt-BR.json"), "utf8"));
  const { localize } = game.i18n;
  const before = globalThis.dnd5e;
  let languages = "Languages";
  globalThis.dnd5e = { documents: { Trait: { keyLabel: key => ({ "saves:str": "Strength" })[key] ?? "Reef Speech", traitLabel: type => type === "saves" ? "Saving Throw Proficiencies" : languages } } };
  const rows = () => traitRows([{ mode: "default", keys: ["languages:reef", "saves:str"] }]);
  try {
    assert.deepEqual(rows(), [{ label: "Saving Throw Proficiencies", text: "Strength" }, { label: "Languages", text: "Reef Speech" }]);
    game.i18n.localize = key => translated[key] ?? key;
    assert.deepEqual(rows(), [{ label: "Proficiências em Salvaguarda", text: "Força" }, { label: "Idiomas", text: "Reef Speech" }]);
    languages = "Línguas";
    assert.equal(rows()[1].label, "Línguas");
    const own = { key: "class:a", kind: "ability", owners: [{ type: "class", uuid: "c", name: "Tidecaller", img: "" }], options: [], selected: [], count: 1, title: "x" };
    assert.equal((await choiceGroups("class", [own]))[0].title, "Proficiências");
    assert.equal(systemText("Reef Speech"), "Reef Speech");
  } finally { game.i18n.localize = localize; globalThis.dnd5e = before; }
});

test("a rejected choice is recognized by its mark, not by its words", async () => {
  const { advancementError, isChoiceProblem, lockedError, optionError } = await import("../scripts/utils/errors.mjs");
  assert.equal(isChoiceProblem(optionError("Qualquer texto")), true);
  assert.equal(isChoiceProblem(new Error("Outro erro")), false);
  assert.equal(isChoiceProblem(advancementError("x"), { advancement: true }), true);
  assert.equal(lockedError("x").safetyLocked, true);
});

test("the Brazilian Portuguese file follows the English file", async () => {
  const translated = JSON.parse(await readFile(join(root, "lang/pt-BR.json"), "utf8"));
  assert.deepEqual(Object.keys(translated).sort(), Object.keys(words).sort());
  const list = (text, pattern) => (text.match(pattern) ?? []).sort();
  const wrong = [];
  for (const [key, text] of Object.entries(words)) {
    const other = translated[key];
    const same = pattern => assert.deepEqual(list(other, pattern), list(text, pattern));
    try {
      assert.ok(other.trim());
      assert.deepEqual(fields(other), fields(text));
      same(/<\/?(?:strong|em|br|p|code|span|kbd)\b/g);
      // `icon-picker` splits an option at this mark, and some texts join two others.
      same(/ — /g);
      for (const edge of [/^\s*/, /\s*$/]) assert.equal(edge.exec(other)[0], edge.exec(text)[0]);
    } catch { wrong.push(key); }
  }
  assert.deepEqual(wrong, []);
});

test("the manifest offers each language file, and every language file is in the manifest", async () => {
  const manifest = JSON.parse(await readFile(join(root, "module.json"), "utf8"));
  assert.deepEqual(manifest.languages.map(entry => entry.path).sort(), (await readdir(join(root, "lang"))).map(name => `lang/${name}`).sort());
});

test("the code writes no words of its own on a screen", () => {
  const left = [];
  for (const { path, text } of scripts) {
    for (const match of text.matchAll(/\.(?:textContent|innerText|title|placeholder)\s*=\s*(["'`])((?:(?!\1).)*)\1/g)) {
      if (/[A-Za-z]{2}/.test(match[2].split("${")[0])) left.push(`${path}: ${match[2]}`);
    }
  }
  assert.deepEqual(left, []);
});
