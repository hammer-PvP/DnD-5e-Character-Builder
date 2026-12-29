# Character Builder (DnD 5e): guide for Claude

Foundry VTT module `dnd5e-character-builder`. Plain ES modules (`.mjs`), Handlebars templates and one stylesheet. There are no dependencies and no build step beyond packaging. Talk to Raphael in Brazilian Portuguese; code, docs, UI text and changelog are in English. The translations are `lang/pt-BR.json` and `Leiame.md`.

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
- Creation: `draft-manager`, `actor-commit-service`. `creation-choice-service` turns native Advancements into questions, `creation-plan-service` keeps the answers in the draft state, and `creation-build-service` applies them and rebuilds the draft when something earlier changes. `utils/creation-choice-view` prepares the Features screens.
- Level Up: `level-up-draft-manager`, `level-up-rules-service`, `level-up-commit-service`. `level-up-choice-service` reads the questions of a level with the same reader as creation, and `level-up-advancement-service` applies the answers of each screen: Class Progression, Class Features, then Spells. `level-up-stage-service` decides which of these screens a level has, `invocation-choice-service` asks the choices of an Eldritch Invocation, and `utils/level-up-choice-view` and `utils/level-up-form` prepare the screens and keep what is marked. `utils/level-summary` reads the screen for the panel **This level**, and `LevelUpApp.open` keeps one window for each character. `utils/icon-picker` draws every `<select>` of a window with icons, search and block reasons over the field of the form: a window calls `bindIconPickers` after each render and `refreshIconPickers` after its code changes a field. Give each option `data-img`, or the field a `data-img` (the feature that asks) or `data-icon`. `utils/step-progress` shows the notice between screens and holds the renders until the next one is ready: run every change of screen through it. `utils/pending-state` keeps the choices of a screen in memory until Continue or closing writes them together (use `stage…` for a choice and `set…` for a roll), `utils/stage-window` gives a window the area beside the sidebar (classes `cb-stage` and `cb-stage-full`, layout in `styles/stage.css`), `utils/details-panel` shows the option under the mouse, `utils/block-reason` shows why an option is blocked (write the text as "Short tag — the rest"), and `utils/screen-hold` delays a render while the player presses a button, types or has a list open.
- Choices are made on a draft Actor. The live Actor changes only in the commit services, behind a safety snapshot.
- Spells: `spellcasting-rules-service` (list and swap rules read from the class text, with the GM's choice first), `spell-access-service`, `additional-native-spell-progression-service` (classes with a resource instead of slots, and the granted spells that move to it at commit), `prepared-spell-limit-service`.
- Texts: every word that a person reads is in `lang/en.json` and reaches the code through `t` and `tn` (`utils/i18n`), and the templates through `localize` or the helpers `dnd5eCharacterBuilderText` (values), `…Html` (bold words) and `…Plural` (a number). Foundry loads the languages after `init`, so a constant holds a getter or the key, never the text. No code may compare these words: `utils/errors` marks what an error means. What is stored on the sheet stays in English, and `utils/badge-text` translates it for display. `utils/system-text` does the same for the few words that D&D5e only has in English. Keep the ` — ` inside a text, because `icon-picker` splits an option there. `tests/language.test.mjs` checks all of this. `lang/pt-BR.json` is the translation: a change to a text in `en.json` changes both files. In Portuguese, rule terms are translated (Long Rest is Descanso Longo, cantrip is truque, spell slot is espaço de magia, a spell level is círculo, a character level is nível, GM is Mestre) and the names of classes, features, spells and items stay in English, as on the sheet.
- Player protection: `player-sheet-integrity-service`. Rests: `rest-execution-handoff-service`, `global-rest-service`.
- `README.md`: the guide for the GM and the players, not a list of news. `Leiame.md` is the same guide in Portuguese: change both together, with the button names of `lang/pt-BR.json`. `docs/Character-Builder-Manual.md`: detailed behavior. `CHANGELOG.md`: history and decisions; read the relevant entries before changing a feature.

Nine files in the repository are not imported from `main.mjs` and are absent from the v0.12.2-rc.1 and v0.12.3-phantyr-rc.1 packages. `tools/build-package.mjs` lists them. Do not extend them by mistake: `apps/character-validation-app`, and in `services/`: `ammunition-assistance-service`, `character-validation-service`, `character-validation-build-projection-service`, `character-validation-progression-service`, `fey-touched-choice-service`, `long-rest-lifecycle-service`, `native-advancement-validation-service`, `spell-progression-service`. The template `character-validation.hbs` is also absent from the package.

## Targets

Foundry 14.371 (minimum 14.367), D&D5e 6.1.2 (minimum 6.0.0, maximum 6.1.999), libWrapper 1.13.5.1 or newer.

## Ways of working

- Keep changes small: one subject per pull request.
- Keep the existing automations, including those that DAS also covers, and the existing Character Keeper interface and visual style.
- Consolidate redundant services only in a dedicated stage, in small steps covered by tests.

## Checks

```bash
npm test                 # everything in tests/, on plain Node 20 or newer
npm run package:test     # writes dist/test/, publishes nothing
npm run package:public   # writes dist/public/, publishes nothing
```

- `tests/package.test.mjs` checks versions, syntax, imports, files and both channel manifests. The other test files check rules with a small stand-in for Foundry (`tests/support/foundry.mjs`).
- Add a test with every bug fix, and check that it fails without the fix.
- Use invented names and data in tests. The repository is public: never copy content from the books, Phantyr, Warcraft or DAS into it.
- These tests are not live QA. Say plainly what was tested with stand-ins and what was tested in a live Foundry world.

## Releases

- A version change touches `module.json` (`version`, `download`), `scripts/constants.mjs` (`MODULE_VERSION`, `MODULE_BUILD`), the title of `README.md`, of `Leiame.md` and of the manual, `docs/Phantyr-Compatibility-QA.md`, and a new entry at the top of `CHANGELOG.md`.
- A release has two assets: `dnd5e-character-builder.zip` (with `module.json` at the root of the ZIP) and `module.json`. The two `module.json` files must be identical.
- `tools/build-package.mjs` builds both assets and leaves out everything that is not part of the module. It also writes `CB vX.Y.Z.zip`, which holds the two assets and nothing else.
- Deliver only `CB vX.Y.Z.zip` to the maintainer. They extract it, upload the content of the installable ZIP to `main` and attach the two assets to the release. Do not prepare a separate package for `main` or a text for the release.
- `main` holds only what reaches the user: the content of the installable ZIP. This guide, `tests/`, `tools/`, `package.json` and the unused files stay on the working branch. Never bring them to `main`, and never merge the branch into it.
- The release has no text of its own, so the entry in `CHANGELOG.md` must say everything that the version adds, changes and fixes. The `changelog` field of the public `module.json` points to that file.
- Users install from `releases/latest`. Any full release reaches everyone who updates.
- The order is fixed: work on a branch, automated tests, test build, the maintainer's test in Foundry, the maintainer's approval, and only then `main` and the public release. Nothing goes to `main` and no full release is published before that approval.
- The maintainer does not work with pull requests. Write to them about the test version, approval and publication, and do not ask them to review or merge code.

### Test channel

Foundry checks for updates at the `manifest` URL inside the *installed* `module.json`, so that field decides the channel. GitHub never serves a pre-release from `releases/latest`.

| Field in `module.json` | Test build | Public release |
|---|---|---|
| `version` | `X.Y.Z-rc.N` | `X.Y.Z` |
| `manifest` | `<repo>/releases/download/test-channel/module.json` | `<repo>/releases/latest/download/module.json` |
| `download` | `<repo>/releases/download/test-channel/dnd5e-character-builder.zip` | `<repo>/releases/download/vX.Y.Z/dnd5e-character-builder.zip` |
| `changelog` | `<repo>/releases/tag/test-channel` | `<repo>/blob/main/CHANGELOG.md` |

`<repo>` is `https://github.com/hammer-PvP/DnD-5e-Character-Builder`.

1. Work on a branch with an open pull request. Raise `N` for every new test build; Foundry offers an update only when the version is newer.
2. Run `npm test`, then `npm run package:test`. The tool sets the test values above. The committed `module.json` always keeps the public `manifest`.
3. Publish to the single GitHub pre-release tagged `test-channel`: move the tag to the source commit, replace the ZIP first and `module.json` last, and write the version and commit in its notes. Keep it marked as a pre-release.
4. Check that `releases/latest` still serves the previous public version, and that the test `manifest` URL serves the new one.
5. Give the maintainer a short list of basic checks for Foundry. They install once from the test `manifest` URL. If Foundry asks whether to keep the local manifest URL or use the one from its package listing, keep the local one.
6. After the maintainer approves, set the final version on the branch, run the tests, and run `npm run package:public` from that commit. Compare it with the tested build: only version text, changelog text and the four fields above may differ. Deliver `CB vX.Y.Z.zip`; the maintainer updates `main` and publishes the `vX.Y.Z` release as latest.

Notes:

- Claude's project threads cannot create, edit or delete GitHub releases: the API answers 403. Build the delivery ZIP there and hand it over; the maintainer publishes them on the GitHub releases page. Do not look for a way around this limit.
- Until the `test-channel` pre-release exists, install a test build by hand: extract the ZIP into `Data/modules/dnd5e-character-builder` of the test User Data folder.
- Foundry installs modules per User Data folder, not per world. A test build therefore affects every world in the same installation. Test in a separate User Data folder with a copy of the world.
- Public versions use numbers only. Foundry compares versions part by part between dots, and a part with letters, such as `3-rc`, is compared as text. The public `X.Y.Z` is not offered as an update over `X.Y.Z-rc.N`; the test installation moves on with the next test build.
- For the same reason, go to the next minor version instead of using a patch number of 10 or more.
