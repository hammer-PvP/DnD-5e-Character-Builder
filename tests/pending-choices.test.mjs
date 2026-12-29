import assert from "node:assert/strict";
import test from "node:test";
import { actor } from "./support/foundry.mjs";
import { MODULE_ID } from "../scripts/constants.mjs";
import { PendingState } from "../scripts/utils/pending-state.mjs";
import { ScreenHold } from "../scripts/utils/screen-hold.mjs";
import { StepProgress } from "../scripts/utils/step-progress.mjs";
import { CreationPlanService as Plan } from "../scripts/services/creation-plan-service.mjs";

console.info = () => {};
const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

function draftWith(state = {}) {
  const draft = actor([], { [MODULE_ID]: { state } });
  draft.writes = 0;
  draft.setFlag = async (scope, key, value) => {
    if (draft.offline) throw new Error("No answer.");
    draft.writes += 1;
    draft.flags[scope][key] = structuredClone(value);
  };
  return draft;
}

test("choices are kept at once and go to the server together", async () => {
  const states = new PendingState("state");
  const draft = draftWith({ step: "class" });
  states.stage(draft, { skill: "a" });
  states.stage(draft, { tool: "b" });
  assert.deepEqual(states.read(draft), { step: "class", skill: "a", tool: "b" });
  assert.deepEqual(draft.flags[MODULE_ID].state, { step: "class" });
  await states.write(draft, { step: "spells" });
  assert.equal(draft.writes, 1);
  assert.deepEqual(draft.flags[MODULE_ID].state, { step: "spells", skill: "a", tool: "b" });
  assert.equal(states.pending(draft), false);
});

test("a write that fails saves nothing, and the choices stay on the screen", async () => {
  const states = new PendingState("state");
  const draft = draftWith({ step: "class" });
  states.stage(draft, { skill: "a" });
  draft.offline = true;
  await assert.rejects(states.write(draft, { step: "spells" }), /No answer/);
  assert.deepEqual(states.read(draft), { step: "class", skill: "a" });
  assert.deepEqual(draft.flags[MODULE_ID].state, { step: "class" });
});

test("a choice stays in the list where the player made it", () => {
  const key = "class:lancer/a/1";
  const shown = lists => {
    const state = Plan.answerChanges({}, key, lists);
    const question = { key };
    Plan.place(state, [question]);
    return [state.choiceAnswers.find(([id]) => id === key)?.[1] ?? [], question.places];
  };
  assert.deepEqual(shown(["", "sail"]), [["sail"], ["", "sail"]]);
  assert.deepEqual(shown(["", "", "sail"]), [["sail"], ["", "", "sail"]]);
  assert.deepEqual(shown(["rope", "sail"]), [["rope", "sail"], ["rope", "sail"]]);
  assert.deepEqual(shown(["", ""]), [[], null]);
});

/** A window whose element tells when the pointer is pressed and released. */
function windowWith() {
  const view = new EventTarget();
  const element = Object.assign(new EventTarget(), { isConnected: true, contains: () => true, querySelector: () => null,
    ownerDocument: { defaultView: view, activeElement: null } });
  const app = { element, drawn: 0 };
  app.hold = new ScreenHold(app);
  app.render = () => app.hold.draw(async () => { await wait(5); await app.hold.ready(); app.drawn += 1; });
  app.hold.bind(element);
  app.press = () => element.dispatchEvent(Object.assign(new Event("pointerdown"), { button: 0 }));
  app.lift = () => view.dispatchEvent(new Event("pointerup"));
  return app;
}

/** A busy computer runs timers late, so what must happen gets time to happen. */
const until = async done => { for (let tries = 0; tries < 100 && !done(); tries += 1) await wait(10); };

test("a new screen never takes away the button that is being pressed", async () => {
  const app = windowWith();
  app.press();
  app.render();
  await wait(20);
  assert.equal(app.drawn, 0);
  app.lift();
  await until(() => app.drawn === 1);
  assert.equal(app.drawn, 1);

  // The press starts while the next screen is being prepared, and a second one follows at once.
  app.render();
  app.press();
  await wait(20);
  assert.equal(app.drawn, 1);
  app.lift();
  app.press();
  await wait(20);
  assert.equal(app.drawn, 1);
  app.lift();
  await until(() => app.drawn === 2);
  assert.equal(app.drawn, 2);
});

test("a window that closes does not wait for the player", async () => {
  const app = windowWith();
  app.press();
  const drawing = app.hold.draw(async () => { await app.hold.ready(); return "done"; }, { now: false });
  app.hold.end();
  await drawing;
  app.lift();
  await wait(20);
  assert.equal(app.drawn, 0);
});

test("without a connection nothing starts, and a lost answer closes the window", async context => {
  const listeners = new Map();
  const warnings = [];
  const { warn, error } = ui.notifications;
  Object.assign(ui.notifications, { warn: text => warnings.push(text), error: text => warnings.push(text) });
  game.socket = { connected: false, on: (name, fn) => listeners.set(name, fn), off: name => listeners.delete(name) };
  try {
    const app = { element: { isConnected: true }, render: async () => {}, connectionLost: async () => { app.closed = true; } };
    const progress = new StepProgress(app);
    let runs = 0;
    await progress.run("Saving", async () => { runs += 1; });
    assert.equal(runs, 0);
    assert.match(warnings[0], /no connection/);

    game.socket.connected = true;
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const saving = progress.run("Saving", () => new Promise(() => {}));
    const turn = async ms => { context.mock.timers.tick(ms); for (let i = 0; i < 10; i++) await Promise.resolve(); };
    await turn(100);
    listeners.get("disconnect")();
    listeners.get("connect")();
    await turn(9000);
    assert.equal(app.closed, undefined);
    await turn(2000);
    await saving;
    assert.equal(app.closed, true);
    assert.match(warnings.at(-1), /last confirmed point/);
  } finally {
    delete game.socket;
    Object.assign(ui.notifications, { warn, error });
  }
});

test("fast clicks that the window already shows become one draw, after the last one", async () => {
  const app = windowWith();
  for (let click = 0; click < 3; click += 1) {
    app.hold.soon();
    await wait(20);
  }
  assert.equal(app.drawn, 0);
  await until(() => app.drawn === 1);
  await wait(400);
  assert.equal(app.drawn, 1);
  app.hold.soon();
  app.hold.end();
  await wait(400);
  assert.equal(app.drawn, 1);
});
