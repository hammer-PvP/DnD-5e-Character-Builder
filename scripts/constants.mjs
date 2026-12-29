export const MODULE_ID = "dnd5e-character-builder";
export const MODULE_VERSION = "0.13.2";
export const MODULE_BUILD = "release-0.13.2";
export const DRAFT_FOLDER_NAME = "Character Builder Drafts";

export const SOURCE_DEFINITIONS = {
  phb2024: {
    id: "phb2024",
    label: "PLAYER'S HANDBOOK 2024",
    packageId: "dnd-players-handbook",
    sourceBook: null,
    defaultEnabled: true,
    defaultPriority: 0
  },
  srd52: {
    id: "srd52",
    label: "SRD 5.2 MODERN",
    packageId: "dnd5e",
    sourceBook: "SRD 5.2",
    defaultEnabled: true,
    defaultPriority: 1
  },
  srd51: {
    id: "srd51",
    label: "SRD 5.1 LEGACY",
    packageId: "dnd5e",
    sourceBook: "SRD 5.1",
    defaultEnabled: false,
    defaultPriority: 2
  }
};


export const RULES_MODES = Object.freeze({
  modern2024: {
    id: "modern2024",
    label: "Modern D&D (2024 / SRD 5.2)",
    subclassLevelFloor: 3
  },
  legacy2014: {
    id: "legacy2014",
    label: "D&D 5th Edition (2014 / SRD 5.1)",
    subclassLevelFloor: null
  }
});

export const ABILITIES = [
  { key: "str", label: "Strength" },
  { key: "dex", label: "Dexterity" },
  { key: "con", label: "Constitution" },
  { key: "int", label: "Intelligence" },
  { key: "wis", label: "Wisdom" },
  { key: "cha", label: "Charisma" }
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
    label: "Wizard — Portent / Greater Portent",
    description: "Character Keeper rolls Portent dice at Long Rest only when DAS does not own this automation. Does not duplicate DAS rolls.",
    tag: "Long Rest",
    independentOfMaster: true
  }),
  Object.freeze({
    key: "greatWeaponFighting",
    ruleId: "great-weapon-fighting",
    label: "Great Weapon Fighting",
    description: "Treats eligible weapon damage die results of 1 or 2 as 3.",
    tag: "Damage"
  }),
  Object.freeze({
    key: "thrownWeaponFighting",
    ruleId: "thrown-weapon-fighting",
    label: "Thrown Weapon Fighting",
    description: "Adds the fighting style damage bonus to eligible thrown weapon attacks.",
    tag: "Damage"
  }),
  Object.freeze({
    key: "clericPotentSpellcasting",
    ruleId: "cleric-potent-spellcasting",
    label: "Cleric — Blessed Strikes: Potent Spellcasting",
    description: "Adds Wisdom to eligible Cleric cantrip damage rolls.",
    tag: "Damage"
  }),
  Object.freeze({
    key: "druidPotentSpellcasting",
    ruleId: "druid-potent-spellcasting",
    label: "Druid — Elemental Fury: Potent Spellcasting",
    description: "Adds Wisdom to eligible Druid cantrip damage rolls.",
    tag: "Damage"
  }),
  Object.freeze({
    key: "empoweredEvocation",
    ruleId: "empowered-evocation",
    label: "Wizard — Empowered Evocation",
    description: "Adds Intelligence to one eligible damage roll of a Wizard Evocation spell.",
    tag: "Damage"
  }),
  Object.freeze({
    key: "bardicInspirationPostFailure",
    ruleId: "bardic-inspiration-post-failure",
    label: "Bard — Bardic Inspiration",
    description: "Offers the recipient the source Bard's current inspiration die after every eligible D20 Test without revealing hidden success or failure; consumes the effect only when used.",
    tag: "Post-Roll"
  }),
  Object.freeze({
    key: "mageArmorEffectApplication",
    ruleId: "mage-armor-effect-application",
    label: "Mage Armor Effect Application",
    description: "Applies and maintains the native Mage Armor effect on eligible targets.",
    tag: "Effect"
  }),
  Object.freeze({
    key: "agonizingBlastNativeBinding",
    ruleId: "agonizing-blast-native-binding",
    label: "Warlock Cantrip Native Binding",
    description: "Maintains Agonizing Blast, Repelling Blast and Eldritch Spear on their selected cantrips.",
    tag: "Native Binding"
  }),
  Object.freeze({
    key: "warcraftBeacon",
    ruleId: "warcraft-beacon",
    requiresModule: "dnd-world-warcraft",
    label: "Holy Paladin — Beacon of Light",
    description: "Heal the marked ally for half the hit points restored to another creature by this Paladin.",
    tag: "Healing"
  }),
  Object.freeze({
    key: "layOnHandsRemovePoison",
    ruleId: "lay-on-hands-remove-poison",
    label: "Paladin — Lay on Hands: Remove Poison",
    description: "After the native Remove Poison activity spends its Lay on Hands cost, removes the native Poisoned status from the selected target.",
    tag: "Effect"
  }),
  Object.freeze({
    key: "contextualRollModifiers",
    ruleId: "contextual-roll-modifiers",
    label: "Contextual Roll Modifiers",
    description: "Applies ephemeral roll modifiers declared by active effects on the roller or target. Blade Ward and save-gated debuffs use the same generic runtime; future class, spell, and item effects can reuse it.",
    tag: "Roll Context"
  }),
  Object.freeze({
    key: "hexDamageRider",
    ruleId: "hex",
    label: "Hex",
    description: "Applies the native Hex effect choice and its source-owned damage rider.",
    tag: "Damage Context"
  }),
  Object.freeze({
    key: "huntersMarkDamageRider",
    ruleId: "hunters-mark",
    label: "Hunter's Mark",
    description: "Adds the source-owned Hunter's Mark damage rider when its mark is active.",
    tag: "Damage Context"
  }),
  Object.freeze({
    key: "cuttingWordsReaction",
    ruleId: "cutting-words-reaction",
    label: "Bard — Cutting Words",
    description: "Supports manual Cutting Words against the latest eligible hostile D20 roll or final pending damage to a friendly target, without automatic result-revealing prompts.",
    tag: "Reaction"
  }),
  Object.freeze({
    key: "concentrationEffectLifecycle",
    ruleId: "concentration-effect-lifecycle",
    label: "Concentration & Dependent Effects",
    description: "Keeps Concentration checks attached to the concentrating Actor, resolves them after post-roll bonuses, and on final failure waits for an explicit GM Chat decision before native concentration can be dropped.",
    tag: "Effect Lifecycle"
  }),
  Object.freeze({
    key: "temporaryTransformationActorCleanup",
    ruleId: "temporary-transformation-actor-cleanup",
    label: "Temporary Transformation Actor Cleanup",
    description: "After a player returns from a native D&D5e transformation, asks the active GM to remove only the temporary Actor documents proven to belong to that transformation chain. Original characters and source-form Actors are never removed.",
    tag: "Maintenance"
  }),
  Object.freeze({
    key: "druidWildShapeRestoreLifecycle",
    ruleId: "druid-wild-shape-restore-lifecycle",
    label: "Druid — Wild Shape Restore Lifecycle",
    description: "Keeps D&D5e's native Wild Shape transformation and restore mechanics, but clears remaining Wild Shape Temporary HP when the form is restored and invokes native Restore Transformation after native damage reduces the transformed Druid's real HP to 0. Losing only Temporary HP does not end the form.",
    tag: "Source Policy"
  }),
  Object.freeze({
    key: "summonProfileLevelGuard",
    ruleId: "summon-profile-level-guard",
    label: "Summon Profile Level Guard",
    description: "Blocks a native Summon Activity before consumption when none of its source-authored summon profiles is legal at the effective spell/feature level.",
    tag: "Usage Guard"
  }),
  Object.freeze({
    key: "weaponMasteryChatAssistance",
    ruleId: "weapon-mastery-chat-assistance",
    label: "Weapon Mastery Chat Assistance",
    description: "Adds compact native-card mastery links plus deterministic Graze/Cleave damage and Topple DC assistance, without target, turn, or Action Economy tracking.",
    tag: "Chat Assistance"
  }),
  Object.freeze({
    key: "requireAmmunition",
    ruleId: "require-ammunition",
    label: "Require Ammunition",
    description: "Blocks attacks with weapons that require Ammunition when D&D5e reports no eligible ammunition with quantity in the character's inventory. Selection, consumption, magical bonuses, and damage remain entirely native D&D5e behavior.",
    tag: "Usage Guard",
    defaultEnabled: false
  }),
  Object.freeze({
    key: "managedSummons",
    ruleId: "managed-summons",
    label: "Managed Summons",
    description: "Materializes native D&D5e summons as managed linked Actors, reconciles fresh summons to their final derived maximum HP, tracks summon instances, cleans confirmed concentration lifecycles, and asks the GM when an ambiguous non-concentration source is summoned again or reaches 0 HP.",
    tag: "Summon Lifecycle"
  }),
  Object.freeze({
    key: "rangerPrimalCompanion",
    ruleId: "ranger-primal-companion",
    label: "Ranger — Primal Companion",
    description: "Managed Summons policy for Primal Companion: replaces only that Ranger's previous companion and adds a GM-only 0 HP decision with spell-slot revival, removal, or keep options.",
    tag: "Source Policy"
  }),
  Object.freeze({
    key: "paladinFindSteed",
    ruleId: "paladin-find-steed",
    label: "Paladin — Find Steed",
    description: "Managed Summons policy for Find Steed: preserves its source-specific exclusive lifecycle while generic fresh-HP reconciliation is handled by Managed Summons.",
    tag: "Source Policy"
  }),
  Object.freeze({
    key: "glancingBlows",
    ruleId: "glancing-blows",
    label: "Glancing Blows",
    description: "Optional homebrew that maps fixed attack margins around target AC to D&D5e's native damage multipliers. Each margin band can be enabled independently and configured with native 0, ¼, ½, or 1 damage.",
    tag: "Homebrew",
    defaultEnabled: false,
    configureAction: "configure-glancing-blows",
    configureLabel: "Configure"
  }),
  Object.freeze({
    key: "healingPotionMaximumAction",
    ruleId: "healing-potion-maximum-action",
    label: "Homebrew — Healing Potion: Maximum Healing as Action",
    description: "Adds an Action option to eligible Healing Potions that uses the native healing roll with every numeric die maximized. Official potions are recognized automatically; custom potions can be registered by drag and drop.",
    tag: "Homebrew",
    defaultEnabled: false,
    configureAction: "configure-potions",
    configureLabel: "Configure Potions"
  })
]);

export function defaultRulesAssistanceRules() {
  return Object.fromEntries(RULES_ASSISTANCE_DEFINITIONS.filter(rule => !["hex", "hunters-mark"].includes(rule.ruleId)).map(rule => [rule.key, rule.defaultEnabled !== false]));
}

export const GLANCING_BLOW_BAND_DEFINITIONS = Object.freeze([
  Object.freeze({ key: "above", margin: ">= +1", label: "Above AC", defaultMultiplier: 1 }),
  Object.freeze({ key: "exact", margin: "0", label: "Exact AC", defaultMultiplier: 0.5 }),
  Object.freeze({ key: "minusOne", margin: "-1", label: "One Below AC", defaultMultiplier: 0.25 }),
  Object.freeze({ key: "below", margin: "<= -2", label: "Two or More Below AC", defaultMultiplier: 0 })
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
    label: "Character Data & Proficiencies",
    description: "Prevent players from manually changing the character name, portrait, biography, abilities, skills, saving throw proficiencies, languages, traits, senses, movement, and other structural Actor data. Normal HP and other gameplay-state use remain available."
  }),
  Object.freeze({
    key: "inventoryItemEditing",
    label: "Inventory & Item Editing",
    description: "Prevent players from manually adding, removing, duplicating, editing, or changing quantities and uses of weapons, equipment, consumables, containers, loot, and tools. Normal use, consumption, equip, attune, favorites, and sorting remain available."
  }),
  Object.freeze({
    key: "characterContentProgression",
    label: "Character Content & Progression",
    description: "Prevent players from manually adding, removing, duplicating, or editing spells, feats, species, backgrounds, class features, Active Effects, and unauthorized native Advancement changes. Normal casting and feature use remain available."
  }),
  Object.freeze({
    key: "resourcesSpellSlots",
    label: "Resources & Spell Slots",
    description: "Prevent players from manually changing spell slots, Actor resources, Heroic Inspiration, and chat-card resource refunds. Normal consumption, rests, and automated recovery remain available."
  }),
  Object.freeze({
    key: "currency",
    label: "Currency",
    description: "Prevent players from manually editing currency amounts on the character or in containers. Native Currency Manager conversion and transfers, Item Piles, and authorized automated transactions remain available."
  }),
  Object.freeze({
    key: "preparedSpellLimit",
    label: "Prepared Spell Limit",
    description: "Enforce each eligible class's normal prepared-spell count. This numeric cap is independent from Unprepared Spell Usage and preparation timing. Always Prepared and feature-granted spells do not count against this limit."
  }),
  Object.freeze({
    key: "hitPointFields",
    label: "Hit Point Fields",
    description: "Prevent players from directly editing Current HP, Maximum HP, Temporary HP, and Temporary HP Maximum on the character sheet. Native damage, healing, rests, Activities, automation, and GM edits remain available.",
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
