import assert from "node:assert/strict";
import test from "node:test";
import "./support/foundry.mjs";
import { StepProgress } from "../scripts/utils/step-progress.mjs";

console.info = () => {};

/** A window with the render rule that both applications have. */
function windowWith() {
  const app = { drawn: 0, element: { isConnected: true } };
  app.progress = new StepProgress(app);
  app.render = async () => { if (!app.progress.holdsRender) app.drawn += 1; };
  return app;
}

test("the window draws once, after the work, however many times the work asks", async () => {
  const app = windowWith();
  let during = null;
  await app.progress.run("Saving", async () => { app.render(); await app.render(); during = app.drawn; });
  assert.equal(during, 0);
  assert.equal(app.drawn, 1);
  await app.render();
  assert.equal(app.drawn, 2);
});

test("a second click while a screen changes does nothing", async () => {
  const app = windowWith();
  let runs = 0;
  const work = async () => { runs += 1; };
  await Promise.all([app.progress.run("Saving", work), app.progress.run("Saving", work)]);
  assert.equal(runs, 1);
  await app.progress.run("Saving", work);
  assert.equal(runs, 2);
});

test("an error frees the window and reaches the caller", async () => {
  const app = windowWith();
  await assert.rejects(app.progress.run("Saving", async () => { throw new Error("Not valid"); }), /Not valid/);
  assert.equal(app.progress.active, false);
  await app.render();
  assert.equal(app.drawn, 1);
});

test("a window closed meanwhile stays closed", async () => {
  const app = windowWith();
  await app.progress.run("Saving", async () => { app.element = null; });
  assert.equal(app.drawn, 0);
  assert.equal(app.progress.active, false);
});
