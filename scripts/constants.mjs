import { t } from "./utils/i18n.mjs";
export const MODULE_ID = "dnd5e-character-builder";
export const MODULE_VERSION = "0.13.3";
export const MODULE_BUILD = "release-0.13.3";
export const DRAFT_FOLDER_NAME = "Character Builder Drafts";

export const SOURCE_DEFINITIONS = {
  phb2024: {
    id: "phb2024",
    get label() { return t("CB.Constants.PLAYERSHANDBOOK2024"); },
    packageId: "dnd-players-handbook",
    sourceBook: null,
    defaultEnabled: true,
    defaultPriority: 0
  },
  srd52: {
    id: "srd52",
    get label() { return t("CB.Constants.SRD52MODERN"); },
    packageId: "dnd5e",
    sourceBook: "SRD 5.2",
    defaultEnabled: true,
    defaultPriority: 1
  },
  srd51: {
    id: "srd51",
    get label() { return t("CB.Constants.SRD51LEGACY"); },
    packageId: "dnd5e",
    sourceBook: "SRD 5.1",
    defaultEnabled: false,
    defaultPriority: 2
  }
};


export const RULES_MODES = Object.freeze({
  modern2024: {
    id: "modern2024",
    get label() { return t("CB.Constants.ModernDD2024SRD5"); },
    subclassLevelFloor: 3
  },
  legacy2014: {
    id: "legacy2014",
    get label() { return t("CB.Constants.DD5thEdition2014SRD"); },
    subclassLevelFloor: null
  }
});

export const ABILITIES = [
  { key: "str", get label() { return t("CB.Common.Strength"); } },
  { key: "dex", get label() { return t("CB.Common.Dexterity"); } },
  { key: "con", get label() { return t("CB.Common.Constitution"); } },
  { key: "int", get label() { return t("CB.Common.Intelligence"); } },
  { key: "wis", get label() { return t("CB.Common.Wisdom"); } },
  { key: "cha", get label() { return t("CB.Common.Charisma"); } }
];

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const CUSTOM_ARRAY_SLOT_COUNT = 6;
export const SUGGESTED_CUSTOM_ARRAY = Object.freeze([17, 15, 13, 12, 10, 8]);
export const DEFAULT_CUSTOM_BACKGROUND_GOLD = 50;

export function normalizeCustomBackgroundGold(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : DEFAULT_CUSTOM_BACKGROUND_GOLD;
}
/** Manual accepts the highest score of the rules. The Background bonus still stops at 20. */
export const MANUAL_ABILITY_MAXIMUM = 30;
export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_COSTS = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };


export const RULES_ASSISTANCE_DEFINITIONS = Object.freeze([
  Object.freeze({
    key: "portentLongRest",
    ruleId: "portent-long-rest",
    get label() { return t("CB.Constants.WizardPortentGreaterPortent"); },
    get description() { return t("CB.Constants.CharacterKeeperRollsPortentDiceAt"); },
    get tag() { return t("CB.Common.LongRest"); },
    independentOfMaster: true
  }),
  Object.freeze({
    key: "greatWeaponFighting",
    ruleId: "great-weapon-fighting",
    get label() { return t("CB.Common.GreatWeaponFighting"); },
    get description() { return t("CB.Constants.TreatsEligibleWeaponDamageDieResults"); },
    get tag() { return t("CB.Common.Damage"); }
  }),
  Object.freeze({
    key: "thrownWeaponFighting",
    ruleId: "thrown-weapon-fighting",
    get label() { return t("CB.Common.ThrownWeaponFighting"); },
    get description() { return t("CB.Constants.AddsTheFightingStyleDamageBonus"); },
    get tag() { return t("CB.Common.Damage"); }
  }),
  Object.freeze({
    key: "clericPotentSpellcasting",
    ruleId: "cleric-potent-spellcasting",
    get label() { return t("CB.Constants.ClericBlessedStrikesPotentSpellcasting"); },
    get description() { return t("CB.Constants.AddsWisdomToEligibleClericCantrip"); },
    get tag() { return t("CB.Common.Damage"); }
  }),
  Object.freeze({
    key: "druidPotentSpellcasting",
    ruleId: "druid-potent-spellcasting",
    get label() { return t("CB.Constants.DruidElementalFuryPotentSpellcasting"); },
    get description() { return t("CB.Constants.AddsWisdomToEligibleDruidCantrip"); },
    get tag() { return t("CB.Common.Damage"); }
  }),
  Object.freeze({
    key: "empoweredEvocation",
    ruleId: "empowered-evocation",
    get label() { return t("CB.Constants.WizardEmpoweredEvocation"); },
    get description() { return t("CB.Constants.AddsIntelligenceToOneEligibleDamage"); },
    get tag() { return t("CB.Common.Damage"); }
  }),
  Object.freeze({
    key: "bardicInspirationPostFailure",
    ruleId: "bardic-inspiration-post-failure",
    get label() { return t("CB.Constants.BardBardicInspiration"); },
    get description() { return t("CB.Constants.OffersTheRecipientTheSourceBards"); },
    tag: "Post-Roll"
  }),
  Object.freeze({
    key: "mageArmorEffectApplication",
    ruleId: "mage-armor-effect-application",
    get label() { return t("CB.Constants.MageArmorEffectApplication"); },
    get description() { return t("CB.Constants.AppliesAndMaintainsTheNativeMage"); },
    get tag() { return t("CB.Constants.Effect"); }
  }),
  Object.freeze({
    key: "agonizingBlastNativeBinding",
    ruleId: "agonizing-blast-native-binding",
    get label() { return t("CB.Constants.WarlockCantripNativeBinding"); },
    get description() { return t("CB.Constants.MaintainsAgonizingBlastRepellingBlastAnd"); },
    get tag() { return t("CB.Constants.NativeBinding"); }
  }),
  Object.freeze({
    key: "warcraftBeacon",
    ruleId: "warcraft-beacon",
    requiresModule: "dnd-world-warcraft",
    get label() { return t("CB.Constants.HolyPaladinBeaconOfLight"); },
    get description() { return t("CB.Constants.HealTheMarkedAllyForHalf"); },
    get tag() { return t("CB.Common.Healing"); }
  }),
  Object.freeze({
    key: "layOnHandsRemovePoison",
    ruleId: "lay-on-hands-remove-poison",
    get label() { return t("CB.Constants.PaladinLayOnHandsRemovePoison"); },
    get description() { return t("CB.Constants.AfterTheNativeRemovePoisonActivity"); },
    get tag() { return t("CB.Constants.Effect"); }
  }),
  Object.freeze({
    key: "contextualRollModifiers",
    ruleId: "contextual-roll-modifiers",
    get label() { return t("CB.Constants.ContextualRollModifiers"); },
    get description() { return t("CB.Constants.AppliesEphemeralRollModifiersDeclaredBy"); },
    get tag() { return t("CB.Constants.RollContext"); }
  }),
  Object.freeze({
    key: "hexDamageRider",
    ruleId: "hex",
    get label() { return t("CB.Constants.Hex"); },
    get description() { return t("CB.Constants.AppliesTheNativeHexEffectChoice"); },
    get tag() { return t("CB.Constants.DamageContext"); }
  }),
  Object.freeze({
    key: "huntersMarkDamageRider",
    ruleId: "hunters-mark",
    get label() { return t("CB.Constants.HuntersMark"); },
    get description() { return t("CB.Constants.AddsTheSourceOwnedHuntersMark"); },
    get tag() { return t("CB.Constants.DamageContext"); }
  }),
  Object.freeze({
    key: "cuttingWordsReaction",
    ruleId: "cutting-words-reaction",
    get label() { return t("CB.Constants.BardCuttingWords"); },
    get description() { return t("CB.Constants.SupportsManualCuttingWordsAgainstThe"); },
    get tag() { return t("CB.Constants.Reaction"); }
  }),
  Object.freeze({
    key: "concentrationEffectLifecycle",
    ruleId: "concentration-effect-lifecycle",
    get label() { return t("CB.Constants.ConcentrationDependentEffects"); },
    get description() { return t("CB.Constants.KeepsConcentrationChecksAttachedToThe"); },
    get tag() { return t("CB.Constants.EffectLifecycle"); }
  }),
  Object.freeze({
    key: "temporaryTransformationActorCleanup",
    ruleId: "temporary-transformation-actor-cleanup",
    get label() { return t("CB.Constants.TemporaryTransformationActorCleanup"); },
    get description() { return t("CB.Constants.AfterAPlayerReturnsFromA"); },
    get tag() { return t("CB.Common.Maintenance"); }
  }),
  Object.freeze({
    key: "druidWildShapeRestoreLifecycle",
    ruleId: "druid-wild-shape-restore-lifecycle",
    get label() { return t("CB.Constants.DruidWildShapeRestoreLifecycle"); },
    get description() { return t("CB.Constants.KeepsDD5esNativeWildShape"); },
    get tag() { return t("CB.Constants.SourcePolicy"); }
  }),
  Object.freeze({
    key: "summonProfileLevelGuard",
    ruleId: "summon-profile-level-guard",
    get label() { return t("CB.Constants.SummonProfileLevelGuard"); },
    get description() { return t("CB.Constants.BlocksANativeSummonActivityBefore"); },
    get tag() { return t("CB.Constants.UsageGuard"); }
  }),
  Object.freeze({
    key: "weaponMasteryChatAssistance",
    ruleId: "weapon-mastery-chat-assistance",
    get label() { return t("CB.Constants.WeaponMasteryChatAssistance"); },
    get description() { return t("CB.Constants.AddsCompactNativeCardMasteryLinks"); },
    get tag() { return t("CB.Constants.ChatAssistance"); }
  }),
  Object.freeze({
    key: "requireAmmunition",
    ruleId: "require-ammunition",
    get label() { return t("CB.Constants.RequireAmmunition"); },
    get description() { return t("CB.Constants.BlocksAttacksWithWeaponsThatRequire"); },
    get tag() { return t("CB.Constants.UsageGuard"); },
    defaultEnabled: false
  }),
  Object.freeze({
    key: "managedSummons",
    ruleId: "managed-summons",
    get label() { return t("CB.Constants.ManagedSummons"); },
    get description() { return t("CB.Constants.MaterializesNativeDD5eSummonsAs"); },
    get tag() { return t("CB.Constants.SummonLifecycle"); }
  }),
  Object.freeze({
    key: "rangerPrimalCompanion",
    ruleId: "ranger-primal-companion",
    get label() { return t("CB.Constants.RangerPrimalCompanion"); },
    get description() { return t("CB.Constants.ManagedSummonsPolicyForPrimalCompanion"); },
    get tag() { return t("CB.Constants.SourcePolicy"); }
  }),
  Object.freeze({
    key: "paladinFindSteed",
    ruleId: "paladin-find-steed",
    get label() { return t("CB.Constants.PaladinFindSteed"); },
    get description() { return t("CB.Constants.ManagedSummonsPolicyForFindSteed"); },
    get tag() { return t("CB.Constants.SourcePolicy"); }
  }),
  Object.freeze({
    key: "glancingBlows",
    ruleId: "glancing-blows",
    get label() { return t("CB.Common.GlancingBlows"); },
    get description() { return t("CB.Constants.OptionalHomebrewThatMapsFixedAttack"); },
    get tag() { return t("CB.Constants.Homebrew"); },
    defaultEnabled: false,
    configureAction: "configure-glancing-blows",
    get configureLabel() { return t("CB.Constants.Configure"); }
  }),
  Object.freeze({
    key: "healingPotionMaximumAction",
    ruleId: "healing-potion-maximum-action",
    get label() { return t("CB.Constants.HomebrewHealingPotionMaximumHealingAs"); },
    get description() { return t("CB.Constants.AddsAnActionOptionToEligible"); },
    get tag() { return t("CB.Constants.Homebrew"); },
    defaultEnabled: false,
    configureAction: "configure-potions",
    get configureLabel() { return t("CB.Constants.ConfigurePotions"); }
  })
]);

export function defaultRulesAssistanceRules() {
  return Object.fromEntries(RULES_ASSISTANCE_DEFINITIONS.filter(rule => !["hex", "hunters-mark"].includes(rule.ruleId)).map(rule => [rule.key, rule.defaultEnabled !== false]));
}

export const GLANCING_BLOW_BAND_DEFINITIONS = Object.freeze([
  Object.freeze({ key: "above", margin: ">= +1", get label() { return t("CB.Constants.AboveAC"); }, defaultMultiplier: 1 }),
  Object.freeze({ key: "exact", margin: "0", get label() { return t("CB.Constants.ExactAC"); }, defaultMultiplier: 0.5 }),
  Object.freeze({ key: "minusOne", margin: "-1", get label() { return t("CB.Constants.OneBelowAC"); }, defaultMultiplier: 0.25 }),
  Object.freeze({ key: "below", margin: "<= -2", get label() { return t("CB.Constants.TwoOrMoreBelowAC"); }, defaultMultiplier: 0 })
]);

export function defaultGlancingBlowsConfig() {
  return {
    bands: Object.fromEntries(GLANCING_BLOW_BAND_DEFINITIONS.map(band => [band.key, {
      enabled: true,
      multiplier: band.defaultMultiplier
    }]))
  };
}

export const PLAYER_SHEET_INTEGRITY_DEFINITIONS = Object.freeze([
  Object.freeze({
    key: "characterDataProficiencies",
    get label() { return t("CB.Constants.CharacterDataProficiencies"); },
    get description() { return t("CB.Constants.PreventPlayersFromManuallyChangingThe"); }
  }),
  Object.freeze({
    key: "inventoryItemEditing",
    get label() { return t("CB.Constants.InventoryItemEditing"); },
    get description() { return t("CB.Constants.PreventPlayersFromManuallyAddingRemoving"); }
  }),
  Object.freeze({
    key: "characterContentProgression",
    get label() { return t("CB.Constants.CharacterContentProgression"); },
    get description() { return t("CB.Constants.PreventPlayersFromManuallyAddingRemovingDuplicating"); }
  }),
  Object.freeze({
    key: "resourcesSpellSlots",
    get label() { return t("CB.Constants.ResourcesSpellSlots"); },
    get description() { return t("CB.Constants.PreventPlayersFromManuallyChangingSpell"); }
  }),
  Object.freeze({
    key: "currency",
    get label() { return t("CB.Common.Currency"); },
    get description() { return t("CB.Constants.PreventPlayersFromManuallyEditingCurrency"); }
  }),
  Object.freeze({
    key: "preparedSpellLimit",
    get label() { return t("CB.Constants.PreparedSpellLimit"); },
    get description() { return t("CB.Constants.EnforceEachEligibleClasssNormalPrepared"); }
  }),
  Object.freeze({
    key: "hitPointFields",
    get label() { return t("CB.Constants.HitPointFields"); },
    get description() { return t("CB.Constants.PreventPlayersFromDirectlyEditingCurrent"); },
    defaultEnabled: false
  })
]);

export function defaultPlayerSheetIntegrityRules() {
  return Object.fromEntries(PLAYER_SHEET_INTEGRITY_DEFINITIONS.map(rule => [rule.key, rule.defaultEnabled !== false]));
}


export const CURRENCY_CP = Object.freeze({
  pp: 1000,
  gp: 100,
  ep: 50,
  sp: 10,
  cp: 1
});

/**
 * PHB 2024 spell access models. Each class is assigned to a reusable strategy rather than
 * receiving its own implementation. Third-party sources can be supported later through adapters.
 */
export const SPELL_ACCESS_MODELS = {
  fullList: new Set(["cleric", "druid", "paladin", "ranger"]),
  limited: new Set(["bard", "sorcerer", "warlock"]),
  spellbook: new Set(["wizard"])
};

// Spell access and the rules timing for changing prepared spells are separate
// concerns. Paladin and Ranger keep full-list access, select their initial/expanded
// ordinary prepared list during progression, then may replace one spell after a Long
// Rest. Cleric/Druid/Wizard retain their class-specific Long Rest preparation policy.
export const SPELL_PREPARATION_CADENCES = Object.freeze({
  longRest: "longRest",
  longRestReplaceOne: "longRestReplaceOne",
  levelUp: "levelUp",
  special: "special"
});

export const SPELL_PREPARATION_CADENCE_BY_CLASS = Object.freeze({
  bard: SPELL_PREPARATION_CADENCES.levelUp,
  cleric: SPELL_PREPARATION_CADENCES.longRest,
  druid: SPELL_PREPARATION_CADENCES.longRest,
  paladin: SPELL_PREPARATION_CADENCES.longRestReplaceOne,
  ranger: SPELL_PREPARATION_CADENCES.longRestReplaceOne,
  sorcerer: SPELL_PREPARATION_CADENCES.levelUp,
  warlock: SPELL_PREPARATION_CADENCES.levelUp,
  wizard: SPELL_PREPARATION_CADENCES.longRest
});

export const UNPREPARED_SPELL_USAGE_MODES = Object.freeze({
  off: "off",
  combatOnly: "combatOnly",
  always: "always"
});

/**
 * Primary abilities used by the 2024 multiclass prerequisite rule. An entry containing
 * multiple arrays means either group qualifies (Fighter: Strength OR Dexterity). A single
 * array containing multiple abilities means every listed ability is required.
 */
export const MULTICLASS_PRIMARY_ABILITIES = Object.freeze({
  barbarian: [["str"]],
  bard: [["cha"]],
  cleric: [["wis"]],
  druid: [["wis"]],
  fighter: [["str"], ["dex"]],
  monk: [["dex", "wis"]],
  paladin: [["str", "cha"]],
  ranger: [["dex", "wis"]],
  rogue: [["dex"]],
  sorcerer: [["cha"]],
  warlock: [["cha"]],
  wizard: [["int"]]
});

export const WIZARD_SCHOOLS = Object.freeze({
  abjuration: "abj",
  conjuration: "con",
  divination: "div",
  enchantment: "enc",
  evocation: "evo",
  illusion: "ill",
  necromancy: "nec",
  transmutation: "trs"
});

export function defaultSettings() {
  return {
    promptOnCreate: true,
    rulesMode: "modern2024",
    shopBonusGold: 0,
    customBackgroundGold: DEFAULT_CUSTOM_BACKGROUND_GOLD,
    sourcePackPriority: null,
    sourceGroupPriority: null,
    sources: Object.values(SOURCE_DEFINITIONS).map(source => ({
      id: source.id,
      enabled: source.defaultEnabled,
      priority: source.defaultPriority
    })),
    abilityMethods: {
      pointBuy: true,
      standardArray: true,
      customArray: false,
      roll: true,
      manual: false
    },
    customArray: [15, 14, 13, 12, 10, 8],
    rollAbilityScores: {
      mode: "limited",
      limit: 2
    },
    // Legacy mirror retained so worlds upgrading from older settings remain readable.
    rollSets: 2,
    levelUpMode: "milestone",
    levelUpReadySound: "",
    allowMulticlassing: true,
    enforceMulticlassRequirements: true,
    enableFeats: true,
    enableAbilityScoreImprovement: true,
    enableEpicBoons: true,
    enableGrantEpicBoons: false,
    epicBoonsOnlyForEligible: true,
    allowSpellScrollScribing: true,
    chargeWizardScribingCosts: true,
    requireArcanaCheckForSpellScrollScribing: true,
    chargeScribingCostOnFailedCheck: true,
    manageSpellPreparationWithKeeper: true,
    spellcastingRules: {},
    halfLongRestRecoveryOnShortRest: false,
    shortRestHomebrewCooldownMinutes: 5,
    blindSkillToolChecks: false,
    gmManagedRestAccess: false,
    restManagement: { shortMinutes: 60, longMinutes: 480, startHour: 6 },
    requireSeparateSurvivalServings: false,
    survivalManagement: { nutrition: { enabled: false, grace: 4, penalty: 1 }, hydration: { enabled: false, grace: 0, penalty: 1 } },
    playerSheetIntegrity: false,
    playerSheetIntegrityConfig: {
      rules: defaultPlayerSheetIntegrityRules(),
      // New usage restrictions are opt-in so updating an existing protected
      // world never changes normal spell usage until the GM chooses a mode.
      unpreparedSpellUsage: UNPREPARED_SPELL_USAGE_MODES.off
    },
    assistWithDiceAutomation: false,
    rulesAssistance: {
      rules: defaultRulesAssistanceRules(),
      managedSummons: {
        organizeFolders: true
      },
      glancingBlows: defaultGlancingBlowsConfig(),
      healingPotionMaximumAction: {
        customPotions: []
      }
    },
    hitPointAdvancement: {
      methods: {
        roll: true,
        average: true,
        maximum: true
      },
      defaultMethod: "average",
      minimumAverageOnRoll: true,
      lockRoll: true
    }
  };
}
