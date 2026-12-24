# Character Builder (DnD 5e): guide for Claude

Foundry VTT module `dnd5e-character-builder`. Plain ES modules (`.mjs`), Handlebars templates and one stylesheet. There is no build step, `package.json` or automated test suite in this repository. Talk to Raphael in Brazilian Portuguese; code, docs, UI text and changelog are in English.

## Guiding rule

> Character Builder determines what the character has. D&D5e and the content modules determine how that content works.

1. Use native D&D5e Advancement and documents as the base. Never create a parallel character model.
2. Follow the source material as closely as possible: read native D&D5e configuration instead of special-casing a book, class, importer or module.
3. Hardcode a rule only when Foundry, D&D5e or the source content (Phantyr, Warcraft, Player's Handbook) cannot express it or gets it wrong. Make the hardcode a fallback: when the source provides correct data, the source wins. Comment the limitation, so the fallback can be removed later.
4. Do not make Phantyr depend on CB draft flags. Errors in Phantyr's own data are best fixed in Phantyr.
5. Preserve transaction rollback, source provenance, native receipts, closed pools and explicit UUID restrictions.
6. Never fabricate spell slots for a resource system that has none.
7. CB owns character construction. DAS owns runtime automation when its tier is active. Do not duplicate Weapon Mastery or Wild Shape ownership.

## Where things are

- `scripts/main.mjs`: hooks and service wiring. `scripts/constants.mjs`: ids, version, defaults.
- `scripts/apps/`: windows. `scripts/services/`: rules and logic. `templates/`, `styles/`, `lang/en.json`: UI.
- Creation: `draft-manager`, `actor-commit-service`. Level Up: `level-up-draft-manager`, `level-up-rules-service`, `level-up-commit-service`.
- Choices are made on a draft Actor. The live Actor changes only in the commit services, behind a safety snapshot.
- Spells: `spell-access-service`, `additional-native-spell-progression-service`, `prepared-spell-limit-service`.
- Player protection: `player-sheet-integrity-service`. Rests: `rest-execution-handoff-service`, `global-rest-service`.
- `docs/Character-Builder-Manual.md`: detailed behavior. `CHANGELOG.md`: history and decisions; read the relevant entries before changing a feature.

Nine files in the repository are not imported from `main.mjs` and are absent from the v0.12.2-rc.1 and v0.12.3-phantyr-rc.1 packages. Do not extend them by mistake: `apps/character-validation-app`, and in `services/`: `ammunition-assistance-service`, `character-validation-service`, `character-validation-build-projection-service`, `character-validation-progression-service`, `fey-touched-choice-service`, `long-rest-lifecycle-service`, `native-advancement-validation-service`, `spell-progression-service`. The template `character-validation.hbs` is also absent from the package.

## Targets

Foundry 14.371 (minimum 14.367), D&D5e 6.1.2 (minimum 6.0.0, maximum 6.1.999), libWrapper 1.13.5.1 or newer.

## Ways of working

- Keep changes small: one subject per pull request.
- Keep the existing automations, including those that DAS also covers, and the existing Character Keeper interface and visual style.
- Consolidate redundant services only in a dedicated stage, in small steps covered by tests.

## Checks

```bash
find scripts -name '*.mjs' -print0 | xargs -0 -n1 node --check
node -e 'console.log(JSON.parse(require("fs").readFileSync("module.json")).version)'
```

These check syntax only. Say plainly what was tested with mocks and what was tested in a live Foundry world. Never describe a mocked check as live QA.

## Releases

- A version change touches `module.json` (`version`, `download`, `changelog`), `scripts/constants.mjs` (`MODULE_VERSION`, `MODULE_BUILD`), the version line in `README.md` and in the manual, and a new entry at the top of `CHANGELOG.md`.
- A release has two assets: `dnd5e-character-builder.zip` (with `module.json` at the root of the ZIP) and `module.json`. The two `module.json` files must be identical.
- Leave the unused files listed above, `CLAUDE.md` and dotfiles out of the ZIP.
- Users install from `releases/latest`. Any full release reaches everyone who updates. Merging to `main` does not.
- Never create a release, pre-release or tag, and never merge, without the maintainer's go-ahead for that version.

### Test channel (proposed, not in use yet)

Purpose: the maintainer tests a build in Foundry before users can receive it. Get the maintainer's agreement before the first use.

Foundry checks for updates at the `manifest` URL inside the *installed* `module.json`, so that field decides the channel. GitHub never serves a pre-release from `releases/latest`.

| Field in `module.json` | Test build | Public release |
|---|---|---|
| `version` | `X.Y.Z-rc.N` | `X.Y.Z` |
| `manifest` | `<repo>/releases/download/test-channel/module.json` | `<repo>/releases/latest/download/module.json` |
| `download` | `<repo>/releases/download/test-channel/dnd5e-character-builder.zip` | `<repo>/releases/download/vX.Y.Z/dnd5e-character-builder.zip` |
| `changelog` | `<repo>/releases/tag/test-channel` | `<repo>/releases/tag/vX.Y.Z` |

`<repo>` is `https://github.com/hammer-PvP/DnD-5e-Character-Builder`.

1. Work in a pull request. Raise `N` for every new test build; Foundry offers an update only when the version is newer.
2. Package the build with the test values above. Set `manifest`, `download` and `changelog` only while packaging. The committed `module.json` always keeps the public `manifest`.
3. Replace both assets of the single GitHub pre-release tagged `test-channel`. It must stay marked as a pre-release. Upload the ZIP first and `module.json` last. Write the version and source commit in its notes.
4. The maintainer installs once from the test `manifest` URL. If Foundry asks whether to keep the local manifest URL or use the one from its package listing, keep the local one.
5. After the maintainer approves, promote: set the final version, merge, build from that commit with the public values, and compare the ZIP with the tested one. Only the version text and the four fields above may differ. Create the `vX.Y.Z` release as a draft, attach both assets, then publish it as latest.

Notes:

- Foundry installs modules per User Data folder, not per world. A test build therefore affects every world in the same installation. Test in a separate User Data folder with a copy of the world.
- Public versions use numbers only. Foundry compares versions part by part between dots, and a part with letters, such as `3-rc`, is compared as text. The public `X.Y.Z` is not offered as an update over `X.Y.Z-rc.N`; the test installation moves on with the next test build.
- For the same reason, go to the next minor version instead of using a patch number of 10 or more.
