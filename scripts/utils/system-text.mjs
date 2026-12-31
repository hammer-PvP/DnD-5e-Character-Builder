import { t } from "./i18n.mjs";

/**
 * D&D5e ships its words in English only. Some of them stand beside the text of Character Builder,
 * which already has them in its own language file: the kinds of proficiency, the kinds of Advancement,
 * the abilities and the groups of armor and weapons. This translates the English word for display.
 * LIMITATION: it can be removed when D&D5e brings its own translations. A module that translates D&D5e
 * already wins, because its words are not in this list. Nothing that is stored may pass through here.
 */
const WORDS = new Map(Object.entries({
  Strength: "CB.Common.Strength", Dexterity: "CB.Common.Dexterity", Constitution: "CB.Common.Constitution",
  Intelligence: "CB.Common.Intelligence", Wisdom: "CB.Common.Wisdom", Charisma: "CB.Common.Charisma",
  "Simple Weapons": "CB.Common.SimpleWeapons", "Martial Weapons": "CB.Common.MartialWeapons",
  "Light Armor": "CB.Common.LightArmor", "Medium Armor": "CB.Common.MediumArmor",
  "Heavy Armor": "CB.Common.HeavyArmor", Shields: "CB.Common.Shields",
  // As D&D5e names the groups in a proficiency. Creature sizes, which also have a "Medium", do not come here.
  Light: "CB.SystemText.Light", Medium: "CB.SystemText.Medium", Heavy: "CB.SystemText.Heavy",
  Simple: "CB.WeaponFilter.Simple", Martial: "CB.WeaponFilter.Martial",
  Language: "CB.SystemText.Language", Languages: "CB.SystemText.Languages",
  "Skill Proficiency": "CB.SystemText.SkillProficiency", "Skill Proficiencies": "CB.CustomBackground.SkillProficiencies",
  "Tool Proficiency": "CB.CustomBackground.ToolProficiency", "Tool Proficiencies": "CB.SystemText.ToolProficiencies",
  "Weapon Proficiency": "CB.SystemText.WeaponProficiency", "Weapon Proficiencies": "CB.LevelUpRules.WeaponProficiencies",
  "Armor Training": "CB.LevelUpRules.ArmorTraining",
  "Saving Throw Proficiency": "CB.SystemText.SavingThrowProficiency", "Saving Throw Proficiencies": "CB.LevelUpRules.SavingThrowProficiencies",
  "Damage Immunity": "CB.SystemText.DamageImmunity", "Damage Immunities": "CB.SystemText.DamageImmunities",
  "Damage Resistance": "CB.SystemText.DamageResistance", "Damage Resistances": "CB.SystemText.DamageResistances",
  "Damage Vulnerability": "CB.SystemText.DamageVulnerability", "Damage Vulnerabilities": "CB.SystemText.DamageVulnerabilities",
  "Damage Modification": "CB.SystemText.DamageModification", "Damage Modifications": "CB.SystemText.DamageModifications",
  "Condition Immunity": "CB.SystemText.ConditionImmunity", "Condition Immunities": "CB.SystemText.ConditionImmunities",
  Trait: "CB.SourceFeatChoices.Trait", Traits: "CB.SystemText.Traits",
  "Ability Score Improvement": "CB.Common.AbilityScoreImprovement", "Epic Boon": "CB.Common.EpicBoon", "Hit Points": "CB.LevelUp.HitPoints",
  "Choose Items": "CB.SystemText.ChooseItems", "Grant Items": "CB.SystemText.GrantItems", "Modify Items": "CB.SystemText.ModifyItems",
  "Scale Value": "CB.SystemText.ScaleValue", Size: "CB.CreationChoice.Size", Subclass: "CB.Common.Subclass",
  "Class Features": "CB.Common.ClassFeatures", "Subclass Features": "CB.SystemText.SubclassFeatures"
}));

export function systemText(text) {
  const key = WORDS.get(text);
  return key ? t(key) : text;
}

/** The name of a kind of Advancement, such as "ItemGrant", from the D&D5e configuration. */
export function advancementTypeText(type) {
  const title = globalThis.CONFIG?.DND5E?.advancementTypes?.[type]?.documentClass?.metadata?.title;
  return title ? systemText(title) : type;
}
