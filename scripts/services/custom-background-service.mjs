import { MODULE_ID, ABILITIES, normalizeCustomBackgroundGold } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

export const CUSTOM_BACKGROUND_UUID = "CharacterBuilder.CustomBackground";

const ADVANCEMENT_IDS = {
  ability: "cbCustomAbility1",
  skills: "cbCustomSkills01",
  tool: "cbCustomTool0001",
  feat: "cbCustomFeat0001",
  languages: "cbCustomLang0001"
};

export class CustomBackgroundService {
  static option(registry) {
    return {
      id: "custom-background",
      uuid: CUSTOM_BACKGROUND_UUID,
      name: t("CB.Common.CustomBackground"),
      img: this.icon,
      type: "background",
      identifier: "custom-background",
      sourceId: "custom",
      sourceLabel: "CUSTOM",
      sourceRank: -1,
      search: "custom background",
      system: { identifier: "custom-background" },
      custom: true
    };
  }

  static get icon() {
    return game.modules.get("dnd-players-handbook")?.active
      ? "systems/dnd5e/ui/inspiration.webp"
      : `modules/${MODULE_ID}/assets/custom-background.svg`;
  }

  static async document(registry) {
    const data = this.data(registry);
    return new Item.implementation(data, { temporary: true });
  }

  static data(registry) {
    // Preserve equivalent origins until the player's compendium filter is known.
    const originFeats = (registry.allOptionsByType?.("feat")?.filter(item => item.system?.type?.subtype === "origin")
      ?? registry.originFeatOptions())
      .map(option => ({ uuid: option.uuid }));

    const fixed = Object.fromEntries(ABILITIES.map(ability => [ability.key, 0]));
    // Capture the World setting in the source document. Existing embedded
    // backgrounds and their equipment snapshots are not rewritten.
    const gold = normalizeCustomBackgroundGold(game.settings.get(MODULE_ID, "settings")?.customBackgroundGold);
    return {
      name: t("CB.Common.CustomBackground"),
      type: "background",
      img: this.icon,
      system: {
        description: {
          value: [
            `<p>${t("CB.CustomBackground.ThisGenericBackgroundExchangesANormal")}</p>`,
            `<p>${t("CB.CustomBackground.AbilityScoresAnyThreePointDistribution")}</p>`,
            `<p>${t("CB.CustomBackground.OriginFeatChooseOneOriginFeat")}</p>`,
            `<p>${t("CB.CustomBackground.SkillProficienciesChooseTwoDifferentSkills")}</p>`,
            `<p>${t("CB.CustomBackground.ToolProficiencyChooseOneToolProficiency")}</p>`,
            `<p>${t("CB.CustomBackground.EquipmentGPAndNoEquipmentPackage", { gold })}</p>`
          ].join(""),
          chat: ""
        },
        source: { custom: "Character Builder", rules: "2024", revision: 1 },
        identifier: "custom-background",
        advancement: {
          [ADVANCEMENT_IDS.ability]: {
            _id: ADVANCEMENT_IDS.ability,
            type: "AbilityScoreImprovement",
            configuration: {
              cap: 2,
              fixed,
              locked: [],
              points: 3,
              recommendation: null
            },
            value: { type: "asi", assignments: {} },
            level: 0,
            title: t("CB.CustomBackground.BackgroundAbilityScoreImprovement"),
            hint: t("CB.CustomBackground.IncreaseOneAbilityBy2And"),
            flags: {}
          },
          [ADVANCEMENT_IDS.skills]: {
            _id: ADVANCEMENT_IDS.skills,
            type: "Trait",
            configuration: {
              mode: "default",
              allowReplacements: false,
              grants: [],
              choices: [{ count: 2, pool: ["skills:*"] }]
            },
            value: { chosen: [] },
            level: 0,
            title: t("CB.CustomBackground.SkillProficiencies"),
            hint: t("CB.CustomBackground.ChooseTwoDifferentSkills"),
            flags: {}
          },
          [ADVANCEMENT_IDS.tool]: {
            _id: ADVANCEMENT_IDS.tool,
            type: "Trait",
            configuration: {
              mode: "default",
              allowReplacements: false,
              grants: [],
              choices: [{ count: 1, pool: ["tool:*"] }]
            },
            value: { chosen: [] },
            level: 0,
            title: t("CB.CustomBackground.ToolProficiency"),
            hint: t("CB.CustomBackground.ChooseOneToolProficiency"),
            flags: {}
          },
          [ADVANCEMENT_IDS.feat]: {
            _id: ADVANCEMENT_IDS.feat,
            type: "ItemChoice",
            configuration: {
              choices: { "0": { count: 1, replacement: false } },
              allowDrops: false,
              type: "feat",
              pool: originFeats,
              spell: null,
              restriction: { type: "feat", subtype: "origin", list: [] }
            },
            value: { added: {}, replaced: {} },
            level: 0,
            title: t("CB.CustomBackground.OriginFeat"),
            hint: t("CB.CustomBackground.ChooseOneOriginFeatFromEnabled"),
            flags: {}
          },
          [ADVANCEMENT_IDS.languages]: {
            _id: ADVANCEMENT_IDS.languages,
            type: "Trait",
            configuration: {
              mode: "default",
              allowReplacements: false,
              grants: ["languages:standard:common"],
              choices: [{ count: 2, pool: ["languages:standard:*"] }]
            },
            value: { chosen: ["languages:standard:common"] },
            level: 0,
            title: t("CB.CustomBackground.ChooseLanguages"),
            hint: t("CB.CustomBackground.YourCharacterKnowsCommonPlusTwo"),
            flags: {}
          }
        },
        startingEquipment: gold > 0 ? [{
          type: "currency",
          count: gold,
          key: "gp",
          requiresProficiency: false,
          _id: "cbCustomGold0001",
          group: null,
          sort: 100000
        }] : [],
        wealth: ""
      },
      effects: [],
      flags: {
        [MODULE_ID]: { customBackground: true }
      }
    };
  }

  static isCustom(uuid) {
    return uuid === CUSTOM_BACKGROUND_UUID;
  }
}
