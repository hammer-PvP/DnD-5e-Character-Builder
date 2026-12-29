/**
 * Build the installable package: node tools/build-package.mjs <test|public> [output folder]
 * Writes dnd5e-character-builder.zip, an identical copy of its module.json, and the delivery:
 * character-builder-<version>.zip, one file that holds these two.
 * It only writes files. It never publishes. Needs the `zip` command.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPOSITORY = "https://github.com/hammer-PvP/DnD-5e-Character-Builder";
export const TEST_TAG = "test-channel";
const ZIP_NAME = "dnd5e-character-builder.zip";

const PACKAGE_ENTRIES = [
  "CHANGELOG.md", "LICENSE", "Leiame.md", "README.md", "module.json",
  "assets", "docs", "lang", "scripts", "styles", "templates"
];

/** Kept in the repository, but not loaded by main.mjs and never shipped. */
export const UNUSED_FILES = [
  "scripts/apps/character-validation-app.mjs",
  "scripts/services/ammunition-assistance-service.mjs",
  "scripts/services/character-validation-build-projection-service.mjs",
  "scripts/services/character-validation-progression-service.mjs",
  "scripts/services/character-validation-service.mjs",
  "scripts/services/fey-touched-choice-service.mjs",
  "scripts/services/long-rest-lifecycle-service.mjs",
  "scripts/services/native-advancement-validation-service.mjs",
  "scripts/services/spell-progression-service.mjs",
  "templates/character-validation.hbs"
];

/** Return the manifest for one channel. Foundry updates from `manifest`, so it decides the channel. */
export function channelManifest(source, channel) {
  const { version } = source;
  if (channel === "test") {
    if (!/^\d+\.\d+\.\d+-rc\.\d+$/.test(version)) throw new Error(`A test build needs a version like 1.2.3-rc.1, not ${version}.`);
    const assets = `${REPOSITORY}/releases/download/${TEST_TAG}`;
    return {
      ...source,
      manifest: `${assets}/module.json`,
      download: `${assets}/${ZIP_NAME}`,
      changelog: `${REPOSITORY}/releases/tag/${TEST_TAG}`
    };
  }
  if (channel === "public") {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`A public build needs a version like 1.2.3, not ${version}.`);
    return {
      ...source,
      manifest: `${REPOSITORY}/releases/latest/download/module.json`,
      download: `${REPOSITORY}/releases/download/v${version}/${ZIP_NAME}`,
      changelog: `${REPOSITORY}/blob/main/CHANGELOG.md`
    };
  }
  throw new Error("Choose a channel: test or public.");
}

export function build(channel, output = path.join(ROOT, "dist", channel)) {
  const manifest = channelManifest(JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8")), channel);
  output = path.resolve(output);
  const staging = path.join(output, "package");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  for (const entry of PACKAGE_ENTRIES) fs.cpSync(path.join(ROOT, entry), path.join(staging, entry), { recursive: true });
  for (const file of UNUSED_FILES) fs.rmSync(path.join(staging, file));

  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  fs.writeFileSync(path.join(staging, "module.json"), json);
  fs.writeFileSync(path.join(output, "module.json"), json);
  const zip = path.join(output, ZIP_NAME);
  fs.rmSync(zip, { force: true });
  execFileSync("zip", ["-q", "-r", "-X", zip, "."], { cwd: staging });
  const delivery = path.join(output, `character-builder-${manifest.version}.zip`);
  fs.rmSync(delivery, { force: true });
  execFileSync("zip", ["-q", "-X", delivery, ZIP_NAME, "module.json"], { cwd: output });
  return { zip, manifest: path.join(output, "module.json"), delivery, staging, version: manifest.version };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = build(process.argv[2], process.argv[3]);
  console.log(`${result.version}\n${result.zip}\n${result.manifest}\n${result.delivery}`);
}
