import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { reasonTag } from "../scripts/utils/block-reason.mjs";
import { DetailsPanel } from "../scripts/utils/details-panel.mjs";
import { sidebarWidth } from "../scripts/utils/stage-window.mjs";

/** The panel of details, with only what the class uses: its HTML and the note above it. */
function detailsPanel(key, innerHTML) {
  return {
    dataset: { key }, innerHTML, scrollTop: 0, note: null,
    ownerDocument: { createElement: () => ({ append(...parts) { this.text = parts.at(-1); } }) },
    querySelector() { return this.note && { remove: () => { this.note = null; } }; },
    prepend(note) { this.note = note; }
  };
}

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the window stops where the sidebar starts", () => {
  assert.equal(sidebarWidth({ left: 1572, width: 348, height: 970 }, 1920), 348);
  assert.equal(sidebarWidth({ left: 1871.5, width: 48.5, height: 970 }, 1920), 49);
});

test("without a sidebar on the right, the window takes the whole width", () => {
  assert.equal(sidebarWidth(undefined, 1920), 0);
  assert.equal(sidebarWidth({ left: 1572, width: 0, height: 0 }, 1920), 0);
  assert.equal(sidebarWidth({ left: 0, width: 300, height: 970 }, 1920), 0);
  assert.equal(sidebarWidth({ left: 1920, width: 300, height: 970 }, 1920), 0);
});

function screen() {
  const panel = detailsPanel("chosen", "chosen");
  return { panel, root: { addEventListener() {}, contains: () => true, querySelector: () => panel } };
}

test("the details of an option are read once and change only the panel", async () => {
  const reads = [];
  const { panel, root } = screen();
  const details = new DetailsPanel(async key => { reads.push(key); return `<p>${key}</p>`; });
  details.bind(root, "species");
  await details.show("a");
  await details.show("b");
  await details.show("a");
  assert.equal(panel.innerHTML, "<p>a</p>");
  assert.deepEqual(reads, ["a", "b"]);
});

test("a slow text does not cover the option where the mouse is now", async () => {
  let finish;
  const { panel, root } = screen();
  const details = new DetailsPanel(key => key === "slow" ? new Promise(resolve => { finish = resolve; }) : "fast");
  details.bind(root, "species");
  const slow = details.show("slow");
  await details.show("quick");
  finish("slow");
  await slow;
  assert.equal(panel.innerHTML, "fast");
});

test("the details of one stage do not appear in the next one", async () => {
  const first = screen();
  const details = new DetailsPanel(key => key);
  details.bind(first.root, "species");
  await details.show("a");
  const next = screen();
  details.bind(next.root, "class");
  assert.equal(next.panel.innerHTML, "chosen");
});

test("a text that fails to load leaves the panel as it was and can be read again", async t => {
  t.mock.method(console, "warn", () => {});
  let fails = true;
  const { panel, root } = screen();
  const details = new DetailsPanel(key => { if (fails) throw new Error("no answer"); return key; });
  details.bind(root, "species");
  await details.show("a");
  assert.equal(panel.innerHTML, "chosen");
  fails = false;
  await details.show("a");
  assert.equal(panel.innerHTML, "a");
});

test("the new layout reaches only the windows that ask for it", async () => {
  const css = (await read("styles/stage.css")).replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  let start = 0;
  const outer = [];
  for (let index = 0; index < css.length; index += 1) {
    if (css[index] === "{") {
      const selector = css.slice(start, index).trim();
      if (depth === 0) outer.push(selector);
      depth += 1;
    } else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0) start = index + 1;
    }
  }
  assert.equal(depth, 0);
  assert.ok(outer.length > 3);
  for (const selector of outer) assert.match(selector, /\.cb-stage/, selector);
  for (const file of await readdir(new URL("../scripts/apps/", import.meta.url))) {
    const asks = /stage-window/.test(await read(`scripts/apps/${file}`));
    assert.equal(asks, ["character-builder-app.mjs", "level-up-app.mjs"].includes(file), file);
  }
});

test("the panel of the level names the saved answers", async () => {
  const { answerText } = await import("../scripts/utils/level-summary.mjs");
  const before = { CONFIG: globalThis.CONFIG, fromUuid: globalThis.fromUuid };
  globalThis.CONFIG = { DND5E: { abilities: { str: { label: "Strength" }, wis: { label: "Wisdom" } } } };
  globalThis.fromUuid = async uuid => uuid.endsWith("lantern") ? { name: "Lantern Keeper" } : null;
  try {
    assert.equal(await answerText(["Compendium.book.feats.Item.lantern"]), "Lantern Keeper");
    assert.equal(await answerText(["str", "str"]), "Strength +2");
    assert.equal(await answerText(["str", "wis"]), "Strength, Wisdom");
    // An option of a book that is no longer there has no name to show, and does not stop the screen.
    assert.equal(await answerText(["Compendium.gone.feats.Item.x"]), "");
  } finally {
    Object.assign(globalThis, before);
  }
});

test("the details of what is chosen come back when the mouse leaves the options, and not on the way to the panel", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const settle = async () => { for (let index = 0; index < 12; index += 1) await Promise.resolve(); };
  const listeners = {};
  let panel = detailsPanel("bard", "bard");
  const root = { addEventListener: (name, listener) => { listeners[name] = listener; }, contains: () => true, querySelector: () => panel };
  const over = async (name, key) => {
    listeners.pointerover({ type: "pointerover", target: { closest: selector => selector === name ? { dataset: { details: key }, closest: () => null } : null } });
    await settle();
  };
  const wait = async time => { t.mock.timers.tick(time); await settle(); };
  const option = key => over("[data-details]", key);
  const details = new DetailsPanel(async key => key);
  details.bind(root, "class");

  await option("monk");
  await wait(200);
  assert.equal(panel.innerHTML, "monk");
  await over("nothing");
  await wait(300);
  await over(".cb-stage-details");
  await wait(2000);
  assert.equal(panel.innerHTML, "monk", "the player is reading it");
  await over("nothing");
  await wait(700);
  assert.equal(panel.innerHTML, "bard");

  // A new choice is shown at once, also when the panel still had another option.
  await option("monk");
  await wait(200);
  panel = detailsPanel("druid", "druid");
  details.bind(root, "class");
  assert.equal(panel.innerHTML, "druid");

  // Without a choice there is nothing to go back to.
  panel = detailsPanel("", "hint");
  details.bind(root, "spells");
  await option("spark");
  await wait(200);
  listeners.pointerleave();
  await wait(2000);
  assert.equal(panel.innerHTML, "spark");
});

test("the details of a blocked option start with its reason, and the next option does not keep it", async () => {
  const panel = detailsPanel("", "hint");
  const listeners = {};
  const root = { addEventListener: (name, listener) => { listeners[name] = listener; }, contains: () => true, querySelector: () => panel };
  const over = (key, reason) => listeners.focusin({ type: "focusin", target: { closest: selector =>
    selector === "[data-details]" ? { dataset: { details: key }, closest: () => reason ? { dataset: { reason } } : null } : null } });
  const details = new DetailsPanel(async key => key);
  details.bind(root, "spells");
  over("glow", "Already prepared — Choose another one.");
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual([panel.innerHTML, panel.note?.text], ["glow", "Already prepared — Choose another one."]);
  // The same option, free in another list of the screen.
  over("glow", "");
  assert.equal(panel.note, null);
  over("glow", "Already prepared — Choose another one.");
  over("mist", "");
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual([panel.innerHTML, panel.note], ["mist", null]);
  details.end();
});

test("a blocked card shows a short tag, and keeps the whole reason for the details", async () => {
  assert.equal(reasonTag("Already prepared — Choose another one."), "Already prepared");
  assert.equal(reasonTag("Already known."), "Already known");
  for (const name of ["level-up", "character-builder", "partials/native-item-choices"]) {
    const html = await readFile(new URL(`../templates/${name}.hbs`, import.meta.url), "utf8");
    for (const [card] of html.matchAll(/<article(?:(?!<\/article>)[^])*data-spell-option(?:(?!<\/article>)[^])*<\/article>/g)) {
      const reason = /data-reason="\{\{(\w+)\}\}"/.exec(card)?.[1];
      if (reason) assert.ok(card.includes(`{{dnd5eCharacterBuilderBlockTag ${reason}}}`) && !new RegExp(`<small>[^]*\\{\\{${reason}\\}\\}[^]*</small>`).test(card), `${name}: ${card.slice(0, 160)}`);
      else assert.ok(!/duplicate-disabled/.test(card), `${name} has a blocked card without its reason: ${card.slice(0, 160)}`);
    }
  }
});
