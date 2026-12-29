import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import "./support/foundry.mjs";
import { ROOT, UNUSED_FILES, build, channelManifest } from "../tools/build-package.mjs";

const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const manifest = JSON.parse(read("module.json"));
const files = (folder, extension) => fs.readdirSync(path.join(ROOT, folder), { recursive: true })
  .map(file => path.posix.join(folder, String(file).split(path.sep).join("/"))).filter(file => file.endsWith(extension));

function reachable(root) {
  const seen = new Set();
  const visit = file => {
    if (seen.has(file)) return;
    assert.ok(fs.existsSync(path.join(root, file)), `Missing import: ${file}`);
    seen.add(file);
    const source = fs.readFileSync(path.join(root, file), "utf8");
    for (const [, target] of source.matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
      visit(path.posix.join(path.posix.dirname(file), target));
    }
  };
  visit("scripts/main.mjs");
  return seen;
}

test("the version is the same everywhere", async () => {
  const { MODULE_ID, MODULE_VERSION } = await import("../scripts/constants.mjs");
  assert.equal(MODULE_ID, manifest.id);
  assert.equal(MODULE_VERSION, manifest.version);
  for (const file of ["README.md", "Leiame.md", "docs/Character-Builder-Manual.md"]) {
    const [title] = read(file).split("\n");
    assert.equal(title.split(" — ")[0], `# Character Builder ${manifest.version}`, file);
  }
  assert.ok(read("CHANGELOG.md").startsWith(`## ${manifest.version} `));
});

test("the guide has the same parts in English and in Portuguese, and its links work", () => {
  const guides = ["README.md", "Leiame.md"].map(file => {
    const text = read(file);
    const headings = [...text.matchAll(/^(#+) (.+)$/gm)];
    const anchors = new Set(headings.map(([, , title]) => title.toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, "").replaceAll(" ", "-")));
    for (const [, anchor] of text.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(anchors.has(anchor), `${file}: #${anchor}`);
    for (const [, target] of text.matchAll(/(?:\]\(|src=")(?!#|https?:)([^)"#]+)/g)) {
      assert.ok(fs.existsSync(path.join(ROOT, target)), `${file}: ${target}`);
    }
    return { levels: headings.map(([, level]) => level.length), images: text.match(/src="[^"]+"/g) };
  });
  assert.deepEqual(guides[1], guides[0]);
  assert.ok(read("README.md").includes("](Leiame.md)"));
});

test("the committed manifest keeps the public update address", () => {
  assert.ok(manifest.manifest.endsWith("/releases/latest/download/module.json"));
  assert.ok(manifest.download.includes(`/v${manifest.version}/`));
});

test("every script is valid JavaScript", () => {
  for (const file of files("scripts", ".mjs")) execFileSync(process.execPath, ["--check", path.join(ROOT, file)]);
});

test("every service loads", async () => {
  for (const file of files("scripts/services", ".mjs")) await import(`../${file}`);
});

test("main.mjs reaches no missing or unused file", () => {
  const seen = reachable(ROOT);
  for (const file of UNUSED_FILES) assert.ok(!seen.has(file), file);
});

test("templates, styles and languages used by the module exist", () => {
  for (const file of [...manifest.styles, ...manifest.esmodules]) assert.ok(fs.existsSync(path.join(ROOT, file)), file);
  for (const { path: file } of manifest.languages) JSON.parse(read(file));
  for (const file of [...files("scripts", ".mjs"), ...files("templates", ".hbs")]) {
    for (const [, target] of read(file).matchAll(/modules\/(?:\$\{MODULE_ID\}|dnd5e-character-builder)\/([\w./-]+\.\w+)/g)) {
      assert.ok(fs.existsSync(path.join(ROOT, target)), `${file}: ${target}`);
    }
  }
});

test("a test build never updates from the public channel", () => {
  const result = channelManifest({ ...manifest, version: "1.2.3-rc.4" }, "test");
  for (const field of ["manifest", "download", "changelog"]) {
    assert.ok(result[field].includes("test-channel"), field);
    assert.ok(!result[field].includes("latest"), field);
  }
  assert.throws(() => channelManifest({ ...manifest, version: "1.2.3" }, "test"));
});

test("a public build uses the public channel and refuses a test version", () => {
  const result = channelManifest({ ...manifest, version: "1.2.3" }, "public");
  assert.ok(result.manifest.endsWith("/releases/latest/download/module.json"));
  assert.ok(result.download.includes("/download/v1.2.3/"));
  assert.ok(result.changelog.endsWith("/CHANGELOG.md"));
  assert.throws(() => channelManifest({ ...manifest, version: "1.2.3-rc.4" }, "public"));
});

test("the package is complete and holds only module files", () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "cb-package-"));
  try {
    const result = build(manifest.version.includes("-rc.") ? "test" : "public", output);
    assert.equal(fs.readFileSync(path.join(result.staging, "module.json"), "utf8"), fs.readFileSync(result.manifest, "utf8"));
    reachable(result.staging);
    for (const file of [...UNUSED_FILES, "CLAUDE.md", "package.json", "tests", "tools", ".gitignore"]) {
      assert.ok(!fs.existsSync(path.join(result.staging, file)), file);
    }
    assert.ok(fs.statSync(result.zip).size > 0);
    assert.equal(path.basename(result.delivery), `character-builder-${manifest.version}.zip`);
    const delivered = execFileSync("unzip", ["-Z1", result.delivery], { encoding: "utf8" }).trim().split("\n").sort();
    assert.deepEqual(delivered, ["dnd5e-character-builder.zip", "module.json"]);
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
});
