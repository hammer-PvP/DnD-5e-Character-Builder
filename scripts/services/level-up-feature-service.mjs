import { preferredClassSpells } from "./warcraft-content-compatibility.mjs";
import { ContentSourceService } from "./content-source-service.mjs";
import { WildShapePresentationService } from "./wild-shape-presentation-service.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { RuntimeFeatureService } from "./runtime-feature-service.mjs";
import { MODULE_ID, SOURCE_DEFINITIONS } from "../constants.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { LevelUpDraftManager } from "./level-up-draft-manager.mjs";
import { SourceRegistry } from "./source-registry.mjs";
import { FeatureSpellOwnershipService } from "./feature-spell-ownership-service.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { AdditionalCantripEntitlementService } from "./additional-cantrip-entitlement-service.mjs";
import { WildShapeEligibilityService } from "./wild-shape-eligibility-service.mjs";
import { SubclassSpellcastingService } from "./subclass-spellcasting-service.mjs";
import { ManagedItemChoiceLedgerService } from "./managed-item-choice-ledger-service.mjs";
import { independentSource, knownSpellNotes } from "../utils/spell-source.mjs";
import { badgeText } from "../utils/badge-text.mjs";
import { t, tn } from "../utils/i18n.mjs";
import { bindIconPickers } from "../utils/icon-picker.mjs";

const LAND_SPELLS = Object.freeze({
  arid: {
    3: ["Compendium.dnd-players-handbook.spells.Item.phbsplBlur000000", "Compendium.dnd-players-handbook.spells.Item.phbsplBurningHan", "Compendium.dnd-players-handbook.spells.Item.phbsplFireBolt00"],
    5: ["Compendium.dnd-players-handbook.spells.Item.phbsplFireball00"],
    7: ["Compendium.dnd-players-handbook.spells.Item.phbsplBlight0000"],
    9: ["Compendium.dnd-players-handbook.spells.Item.phbsplWallofSton"]
  },
  polar: {
    3: ["Compendium.dnd-players-handbook.spells.Item.phbsplFogCloud00", "Compendium.dnd-players-handbook.spells.Item.phbsplHoldPerson", "Compendium.dnd-players-handbook.spells.Item.phbsplRayofFrost"],
    5: ["Compendium.dnd-players-handbook.spells.Item.phbsplSleetStorm"],
    7: ["Compendium.dnd-players-handbook.spells.Item.phbsplIceStorm00"],
    9: ["Compendium.dnd-players-handbook.spells.Item.phbsplConeofCold"]
  },
  temperate: {
    3: ["Compendium.dnd-players-handbook.spells.Item.phbsplMistyStep0", "Compendium.dnd-players-handbook.spells.Item.phbsplShockingGr", "Compendium.dnd-players-handbook.spells.Item.phbsplSleep00000"],
    5: ["Compendium.dnd-players-handbook.spells.Item.phbsplLightningB"],
    7: ["Compendium.dnd-players-handbook.spells.Item.phbsplFreedomofM"],
    9: ["Compendium.dnd-players-handbook.spells.Item.phbsplTreeStride"]
  },
  tropical: {
    3: ["Compendium.dnd-players-handbook.spells.Item.phbsplAcidSplash", "Compendium.dnd-players-handbook.spells.Item.phbsplRayofSickn", "Compendium.dnd-players-handbook.spells.Item.phbsplWeb0000000"],
    5: ["Compendium.dnd-players-handbook.spells.Item.phbsplStinkingCl"],
    7: ["Compendium.dnd-players-handbook.spells.Item.phbsplPolymorph0"],
    9: ["Compendium.dnd-players-handbook.spells.Item.phbsplInsectPlag"]
  }
});


/**
 * Module-managed Level Up handlers for source features whose complete choice is
 * described in rules text rather than represented by a native Advancement.
 * Runtime triggers are deliberately excluded from this service.
 */
export class LevelUpFeatureService {
  static async restoreDraftSpellChoices(draft, state) {
    const cls = draft.items.get(state.selectedClassId);
    const level = Number(state.targetClassLevel);
    await ManagedItemChoiceLedgerService.restoreDraftChoices(draft, cls, { workflow: "levelUp", level });
    if (!cls) return;
    const updates = [];
    for (const spell of draft.items) {
      if (spell.type !== "spell") continue;
      const choice = spell.getFlag(MODULE_ID, "levelUpSpell");
      if (choice?.category !== "mystic-arcanum" || choice.classItemId !== cls.id
        || choice.transactionId !== state.transactionId || spell.system.method === "atwill") continue;
      const data = spell.toObject();
      this.#configureMysticArcanum(data);
      updates.push({
        _id: spell.id,
        "system.method": data.system.method,
        "system.uses": data.system.uses,
        "system.activities": data.system.activities
      });
    }
    if (updates.length) await draft.updateEmbeddedDocuments("Item", updates);
  }

  static async buildContext(draft, cls, registry, {
    oldClassLevel,
    newClassLevel,
    maximumSpellLevel,
    pendingSpellOptions = []
  }) {
    const state = LevelUpDraftManager.getState(draft);
    const saved = state.additionalChoices?.features ?? {};
    const identifier = cls.system?.identifier;
    const spellSections = [];
    const targetSpellSections = [];
    const replacementSections = [];
    const optionSections = [];
    let wildShape = this.#emptyWildShape();
    let land = this.#emptyLand();

    if (identifier === "bard") {
      const discoveries = this.#feature(draft, "magical-discoveries");
      if (discoveries && oldClassLevel < 6 && newClassLevel >= 6) {
        const pool = await this.#spellListUnion(["cleric", "druid", "wizard"], registry, draft);
        spellSections.push(this.#spellSection({
          id: "magical-discoveries",
          title: t("CB.LevelUpFeature.MagicalDiscoveries"), ownerLabel: "Magical Discoveries",
          note: t("CB.LevelUpFeature.ChooseTwoCantripsOrLeveledSpells"),
          count: 2,
          pool: pool.filter(option => Number(option.system?.level ?? 0) <= maximumSpellLevel),
          selected: saved.spells?.["magical-discoveries"] ?? [],
          featureItemId: discoveries.id,
          category: "magical-discoveries",
          alwaysPrepared: true,
          sourceItem: "subclass:lore"
        }, registry, draft));
      } else if (discoveries && oldClassLevel >= 6) {
        const pool = await this.#spellListUnion(["cleric", "druid", "wizard"], registry, draft);
        replacementSections.push(this.#featureSpellReplacement({
          id: "magical-discoveries",
          title: t("CB.LevelUpFeature.OptionalMagicalDiscoveriesReplacement"), ownerLabel: "Optional Magical Discoveries Replacement",
          note: t("CB.LevelUpFeature.ReplaceAtMostOneActiveMagical"),
          draft,
          pool: pool.filter(option => Number(option.system?.level ?? 0) <= maximumSpellLevel),
          category: "magical-discoveries",
          featureItemId: discoveries.id,
          selected: saved.replacements?.["magical-discoveries"] ?? null
        }));
      }
    }

    if (identifier === "warlock") {
      const arcanumLevel = this.#mysticArcanumLevel(newClassLevel, oldClassLevel);
      const arcanumFeature = this.#feature(draft, "mystic-arcanum");
      const pool = arcanumFeature && (arcanumLevel || oldClassLevel >= 11)
        ? await this.#classSpellPool("warlock", registry, draft) : [];
      if (arcanumLevel && arcanumFeature) {
        spellSections.push(this.#spellSection({
          id: `mystic-arcanum-${arcanumLevel}`,
          title: t("CB.LevelUpFeature.MysticArcanumSpellLevel", { arcanumLevel }), ownerLabel: `Mystic Arcanum — Spell Level ${arcanumLevel}`,
          note: t("CB.LevelUpFeature.ChooseExactlyOneLevelWarlockSpell", { arcanumLevel }),
          count: 1,
          pool: pool.filter(option => Number(option.system?.level ?? 0) === arcanumLevel),
          selected: saved.spells?.[`mystic-arcanum-${arcanumLevel}`] ?? [],
          featureItemId: arcanumFeature.id,
          category: "mystic-arcanum",
          alwaysPrepared: true,
          exactSpellLevel: arcanumLevel,
          special: "mystic-arcanum",
          sourceItem: "class:warlock"
        }, registry, draft));
      }
      if (arcanumFeature && oldClassLevel >= 11) {
        replacementSections.push(this.#featureSpellReplacement({
          id: "mystic-arcanum",
          title: t("CB.LevelUpFeature.OptionalMysticArcanumReplacement"), ownerLabel: "Optional Mystic Arcanum Replacement",
          note: t("CB.LevelUpFeature.ReplaceAtMostOneMysticArcanum"),
          draft,
          pool: pool.filter(option => Number(option.system?.level ?? 0) >= 6),
          category: "mystic-arcanum",
          featureItemId: arcanumFeature.id,
          selected: saved.replacements?.["mystic-arcanum"] ?? null,
          sameLevel: true
        }));
      }
    }

    if (identifier === "wizard") {
      const mastery = this.#feature(draft, "spell-mastery");
      if (mastery && oldClassLevel < 18 && newClassLevel >= 18) {
        targetSpellSections.push(this.#targetSpellSection({
          id: "spell-mastery-1",
          title: t("CB.LevelUpFeature.SpellMasteryLevel1Spell"), ownerLabel: "Spell Mastery — Level 1 Spell",
          note: t("CB.LevelUpFeature.ChooseALevel1WizardSpell"),
          count: 1,
          items: await this.#wizardSpellbookTargets(draft, cls, { level: 1, actionOnly: true, pendingSpellOptions }),
          selected: saved.targets?.["spell-mastery-1"] ?? [],
          featureItemId: mastery.id,
          category: "spell-mastery",
          special: "spell-mastery",
          exactSpellLevel: 1
        }));
        targetSpellSections.push(this.#targetSpellSection({
          id: "spell-mastery-2",
          title: t("CB.LevelUpFeature.SpellMasteryLevel2Spell"), ownerLabel: "Spell Mastery — Level 2 Spell",
          note: t("CB.LevelUpFeature.ChooseALevel2WizardSpell"),
          count: 1,
          items: await this.#wizardSpellbookTargets(draft, cls, { level: 2, actionOnly: true, pendingSpellOptions }),
          selected: saved.targets?.["spell-mastery-2"] ?? [],
          featureItemId: mastery.id,
          category: "spell-mastery",
          special: "spell-mastery",
          exactSpellLevel: 2
        }));
      }

      const signature = this.#feature(draft, "signature-spells");
      if (signature && oldClassLevel < 20 && newClassLevel >= 20) {
        targetSpellSections.push(this.#targetSpellSection({
          id: "signature-spells",
          title: t("CB.LevelUpFeature.SignatureSpells"), ownerLabel: "Signature Spells",
          note: t("CB.LevelUpFeature.ChooseTwoDifferentLevel3Wizard"),
          count: 2,
          items: await this.#wizardSpellbookTargets(draft, cls, { level: 3, pendingSpellOptions }),
          selected: saved.targets?.["signature-spells"] ?? [],
          featureItemId: signature.id,
          category: "signature-spell",
          special: "signature-spells",
          exactSpellLevel: 3
        }));
      }
    }

    // Additive class-cantrip features are independent entitlements. The raw
    // class ScaleValue remains the normal class progression; every selected
    // feature that adds to cantrips-known receives its own feature-owned
    // acquisition instead of reducing the normal class choice count.
    const additionalCantripGrants = AdditionalCantripEntitlementService.grants(draft, cls);
    if (additionalCantripGrants.length) {
      const pool = await this.#newCantrips(draft, cls, registry);
      const sourceActor = game.actors?.get?.(state.sourceActorId ?? draft.getFlag?.(MODULE_ID, "sourceActorId")) ?? null;
      for (const grant of additionalCantripGrants) {
        const ownedCantrips = this.#exactFeatureSpellOwners(draft, {
          category: grant.category,
          classItemId: cls.id,
          featureItemId: grant.featureItemId
        });
        const nativeItems=CantripAcquisitionService.featureItems(draft,cls,grant);
        const covered=new Set([...ownedCantrips,...nativeItems].map(item=>CantripAcquisitionService.identifier(item)).filter(Boolean));
        const missingCount = Math.max(0, Number(grant.count ?? 0) - covered.size);
        if (!missingCount) continue;
        const existedBefore = Boolean(sourceActor?.items?.get?.(grant.featureItemId));
        const repair = existedBefore && oldClassLevel >= 1;
        const sectionId = `additional-cantrip-${grant.featureItemId ?? grant.key}`;
        const settled = this.#settledCantrips(state, grant, missingCount, pool);
        spellSections.push(this.#spellSection({
          id: sectionId,
          title: repair ? t("CB.LevelUpFeature.RepairMissingCantrip", { featureName: grant.featureName }) : grant.featureName,
          ownerLabel: repair ? `Repair Missing ${grant.featureName} Cantrip` : grant.featureName,
          note: repair
            ? tn("CB.LevelUpFeature.ThisActorOwnsButIsMissing", missingCount, { featureName: grant.featureName, missingCount, clsName: cls.name })
            : tn("CB.LevelUpFeature.ChooseAdditionalCantripsGrantedByThis", missingCount, { missingCount: missingCount === 1 ? "one" : missingCount, clsName: cls.name, featureName: grant.featureName }),
          count: missingCount,
          pool,
          selected: settled ?? saved.spells?.[sectionId] ?? [],
          settled,
          featureItemId: grant.featureItemId,
          category: grant.category,
          prepared: SpellPreparationPolicyService.ALWAYS_PREPARED,
          alwaysPrepared: true,
          sourceItem: `class:${identifier}`,
          accessModel: "additional-cantrip",
          additionalClassCantrip: true,
          classOwned: true,
          repair
        }, registry, draft));
      }
    }

    if (identifier === "druid") {
      wildShape = await this.#wildShapeContext(draft, cls, {
        newClassLevel,
        selected: saved.wildShapeForms ?? []
      });
      land = await this.#landContext(draft, cls, registry, {
        oldClassLevel, newClassLevel,
        selected: saved.land ?? ""
      });
      // Focused existing-Actor reconciliation is applied only to the Level Up
      // Draft. The live Actor remains untouched until the protected commit.
      if (land.current && !land.native) await RuntimeFeatureService.syncLandResistance(draft, land.current);
    }

    if (identifier === "ranger") {
      const huntersPrey = this.#feature(draft, "hunters-prey");
      if (huntersPrey && (oldClassLevel < 3 && newClassLevel >= 3 || !huntersPrey.getFlag(MODULE_ID, "managedFeatureChoice"))) {
        optionSections.push(this.#optionSection({
          id: "hunters-prey",
          title: t("CB.Common.HuntersPrey"),
          note: t("CB.LevelUpFeature.ChooseTheActiveHuntersPreyOption"),
          featureItemId: huntersPrey.id,
          selected: saved.options?.["hunters-prey"] ?? huntersPrey.getFlag(MODULE_ID, "managedFeatureChoice")?.value ?? "",
          options: [
            { value: "colossus-slayer", label: "Colossus Slayer" },
            { value: "horde-breaker", label: "Horde Breaker" }
          ]
        }));
      }
      const defensive = this.#feature(draft, "defensive-tactics");
      if (defensive && (oldClassLevel < 7 && newClassLevel >= 7 || !defensive.getFlag(MODULE_ID, "managedFeatureChoice"))) {
        optionSections.push(this.#optionSection({
          id: "defensive-tactics",
          title: t("CB.Common.DefensiveTactics"),
          note: t("CB.LevelUpFeature.ChooseTheActiveDefensiveTacticsOption"),
          featureItemId: defensive.id,
          selected: saved.options?.["defensive-tactics"] ?? defensive.getFlag(MODULE_ID, "managedFeatureChoice")?.value ?? "",
          options: [
            { value: "escape-the-horde", label: "Escape the Horde" },
            { value: "multiattack-defense", label: "Multiattack Defense" }
          ]
        }));
      }
    }

    const required = spellSections.reduce((sum, section) => sum + section.count, 0)
      + targetSpellSections.reduce((sum, section) => sum + section.count, 0)
      + optionSections.length
      + Number(wildShape.count ?? 0)
      + (land.required ? 1 : 0);
    const selected = spellSections.reduce((sum, section) => sum + section.selectedCount, 0)
      + targetSpellSections.reduce((sum, section) => sum + section.selectedCount, 0)
      + optionSections.filter(section => section.selected).length
      + Number(wildShape.selectedCount ?? 0)
      + (land.required && land.selected ? 1 : 0);
    const replacementsComplete = replacementSections.every(section =>
      Boolean(section.selectedRemoveId) === Boolean(section.selectedAddValue)
    );
    const complete = selected === required && replacementsComplete;
    const hasChoices = required > 0 || replacementSections.some(section => section.available);
    const hasAutomatic = Boolean(land.hasAutomatic);

    return {
      spellSections,
      targetSpellSections,
      replacementSections,
      optionSections,
      wildShape,
      land,
      required,
      selected,
      complete,
      hasChoices,
      hasAutomatic,
      noWork: !hasChoices && !hasAutomatic
    };
  }

  static async #newCantrips(draft, cls, registry) {
    const known = CantripAcquisitionService.known(draft, cls);
    return (await this.#classSpellPool(cls.system?.identifier, registry, draft))
      .filter(option => Number(option.system?.level ?? 0) === 0 && !known.has(String(option.identifier ?? "")));
  }

  static #cantripKey(grant) {
    return `feature-cantrips/${String(grant.sourceUuid ?? grant.category).split(".").at(-1)}`;
  }

  /** What Class Features asked below the feature. Without a complete answer, Spells shows the list. */
  static #settledCantrips(state, grant, count, pool) {
    const picks = CreationPlanService.answers(state).get(this.#cantripKey(grant)) ?? [];
    return picks.length === count && picks.every(value => pool.some(option => option.identifier === value)) ? picks : null;
  }

  /** The cantrips of the features that an answer on Class Features brings, as questions below that answer. */
  static async cantripQuestions(actor, session, owned, registry, state) {
    const cls = actor.items.get(state.selectedClassId);
    const grants = cls ? AdditionalCantripEntitlementService.grants(actor, cls).filter(grant => !owned.has(grant.featureItemId)) : [];
    if (!grants.length) return [];
    const options = registry.groupOptions(await this.#newCantrips(actor, cls, registry)).flatMap(group => group.items.map(item => ({
      value: item.identifier, label: item.name, uuid: item.uuid, img: item.img, group: group.label, reason: "" })));
    return grants.map(grant => {
      const key = this.#cantripKey(grant);
      const count = Math.min(grant.count, options.length);
      const selected = (CreationPlanService.answers(state).get(key) ?? []).filter(value => options.some(option => option.value === value)).slice(0, count);
      return { base: key, key, kind: "item", itemType: "spell", title: count === 1 ? t("CB.Common.Cantrip") : t("CB.Common.Cantrips"), hint: "", count, optional: false, options, selected,
        owners: session.chain(actor.items.get(grant.featureItemId)), beside: true, error: "", complete: selected.length === count };
    });
  }

  static async apply(draft, cls, registry, formData, context, state) {
    const featureChoices = { spells: {}, targets: {}, replacements: {}, options: {}, wildShapeForms: [], land: "" };
    const createdItemIds = [];
    let deleted = 0;

    const additionalClassCantripSelections = new Set();
    for (const section of context.spellSections) {
      const values = section.settled ?? [...new Set(formData.getAll(`levelUp.featureSpell.${section.id}`).map(String))];
      this.#validateExact(values, section.count, section.options, section.title);
      if (section.additionalClassCantrip) {
        const normalClassCantrips = new Set(formData.getAll("levelUp.cantrips").map(String));
        const duplicate = values.find(identifier => normalClassCantrips.has(identifier)
          || additionalClassCantripSelections.has(identifier));
        if (duplicate) {
          throw new Error(t("CB.LevelUpFeature.MustGrantADifferentCantripFrom", { title: section.title, clsName: cls.name }));
        }
        for (const identifier of values) additionalClassCantripSelections.add(identifier);
      }
      featureChoices.spells[section.id] = values;
      const selected = [];
      for (const identifier of values) {
        const option = section.options.find(row => row.identifier === identifier);
        const item = await this.#ensureFeatureSpell(draft, cls, section, option, state);
        if (item.created) createdItemIds.push(item.spell.id);
        selected.push(item.spell);
      }
      const owner = section.featureItemId ? draft.items.get(section.featureItemId) : null;
      if (owner && selected.length) await this.#recordSpellChoice(draft, cls, owner, selected, state, {
        additionalCantrip: section.additionalClassCantrip
      });
    }

    for (const section of context.targetSpellSections) {
      const values = [...new Set(formData.getAll(`levelUp.featureTarget.${section.id}`).map(String))];
      this.#validateExact(values, section.count, section.items, section.title, "id");
      featureChoices.targets[section.id] = values;
      const chosen = values.map(id => {
        if (!String(id).startsWith("pending:")) return draft.items.get(id);
        const identifier = String(id).slice("pending:".length);
        return draft.items.find(item => item.type === "spell" && item.system?.identifier === identifier);
      });
      if (chosen.some(item => !item)) throw new Error(t("CB.LevelUpFeature.ContainsASpellThatNoLonger", { title: section.title }));
      for (let index = 0; index < chosen.length; index++) {
        await this.#applyTargetSpell(draft, cls, section, chosen[index], state, index);
      }
    }

    for (const section of context.replacementSections) {
      if (!section.available) continue;
      const removeId = String(formData.get(`levelUp.featureReplace.${section.id}.remove`) ?? "");
      const addValue = String(formData.get(`levelUp.featureReplace.${section.id}.add`) ?? "");
      if (Boolean(removeId) !== Boolean(addValue)) {
        throw new Error(t("CB.Common.ChooseBothSidesOfOrLeave", { title: section.title }));
      }
      if (!removeId) continue;
      const existing = section.existing.find(row => row.id === removeId);
      const option = section.options.find(row => row.identifier === addValue);
      if (!existing || !option) throw new Error(t("CB.LevelUpFeature.ContainsAnIneligibleSpell", { title: section.title }));
      if (section.sameLevel && Number(existing.level) !== Number(option.system?.level ?? 0)) {
        throw new Error(t("CB.LevelUpFeature.RequiresAReplacementSpellOfLevel", { title: section.title, level: existing.level }));
      }
      const oldSpell = draft.items.get(removeId);
      if (!oldSpell) throw new Error(t("CB.LevelUpFeature.TheSpellSelectedForNoLonger", { title: section.title }));
      const originalLevel = (oldSpell.getFlag(MODULE_ID, "featureSpellOwners") ?? [])
        .find(owner => owner.featureItemId === section.featureItemId && owner.category === section.category)
        ?.acquiredAtClassLevel;
      const remaining = await FeatureSpellOwnershipService.removeOwner(oldSpell, owner =>
        owner.category === section.category && (!section.featureItemId || owner.featureItemId === section.featureItemId)
      );
      if (!remaining.length && oldSpell.getFlag(MODULE_ID, "levelUpSpell")?.category === section.category) {
        await draft.deleteEmbeddedDocuments("Item", [oldSpell.id]);
        deleted++;
      }
      const replacementSection = {
        ...section,
        id: `${section.id}-replacement`,
        alwaysPrepared: section.alwaysPrepared ?? true,
        special: section.category === "mystic-arcanum" ? "mystic-arcanum" : null,
        exactSpellLevel: section.exactSpellLevel ?? Number(option.system?.level ?? 0),
        sourceItem: section.sourceItem
          ?? (section.category === "mystic-arcanum" ? "class:warlock" : "subclass:lore"),
        ability: section.ability ?? null
      };
      const result = await this.#ensureFeatureSpell(draft, cls, replacementSection, option, state);
      if (result.created) createdItemIds.push(result.spell.id);
      const owner = section.featureItemId ? draft.items.get(section.featureItemId) : null;
      if (owner) await this.#recordSpellChoice(draft, cls, owner, [result.spell], state, {
        original: oldSpell, originalLevel
      });
      featureChoices.replacements[section.id] = { removeId, addIdentifier: addValue };
    }

    for (const section of context.optionSections) {
      const value = String(formData.get(`levelUp.featureOption.${section.id}`) ?? "");
      if (!section.options.some(option => option.value === value)) throw new Error(t("CB.LevelUpFeature.Choose", { title: section.title }));
      const feature = draft.items.get(section.featureItemId);
      if (!feature) throw new Error(t("CB.LevelUpFeature.FeatureItemIsMissing", { title: section.title }));
      const selected = section.options.find(option => option.value === value);
      await feature.setFlag(MODULE_ID, "managedFeatureChoice", {
        value,
        label: selected.label,
        classIdentifier: cls.system?.identifier,
        classItemId: cls.id,
        featureItemId: feature.id,
        transactionId: state.transactionId,
        acquiredAtCharacterLevel: state.targetCharacterLevel,
        acquiredAtClassLevel: state.targetClassLevel
      });
      featureChoices.options[section.id] = value;
    }

    if (context.wildShape.count > 0) {
      const values = [...new Set(formData.getAll("levelUp.wildShapeForms").map(String))];
      const feature = draft.items.get(context.wildShape.featureItemId);
      if (!feature) throw new Error(t("CB.LevelUpFeature.WildShapeFeatureItemIsMissing"));
      const additions = await this.saveKnownWildShapeForms(feature, context.wildShape, values);
      featureChoices.wildShapeForms = values;
      if (context.wildShape.repairCount) {
        featureChoices.wildShapeRepair = {
          removed: context.wildShape.invalidForms,
          replacements: additions.map(row => ({ uuid: row.uuid, name: row.name, cr: row.cr }))
        };
      }
    }

    const selectedLand = context.land.required
      ? String(formData.get("levelUp.land") ?? "")
      : context.land.current;
    if (context.land.required && !Object.keys(LAND_SPELLS).includes(selectedLand)) {
      throw new Error(t("CB.LevelUpFeature.ChooseACircleOfTheLand"));
    }
    if (context.land.native && selectedLand) {
      const result = await RuntimeFeatureService.reconcileLand(draft, registry, selectedLand, state.transactionId, {
        force: context.land.required || context.land.newSpells.length > 0,
        context: "levelUp"
      });
      createdItemIds.push(...(result.createdItemIds ?? []));
      featureChoices.land = selectedLand;
    } else if (context.land.featureItemId && selectedLand) {
      const feature = draft.items.get(context.land.featureItemId);
      const shouldConfigureLand = Boolean(context.land.required)
        || !context.land.current
        || context.land.current !== selectedLand;
      // The selected Land is durable character state, not a per-level choice.
      // Rewriting it on every Druid level would make presentation/history code
      // treat the same semantic choice as a fresh acquisition each time.
      if (shouldConfigureLand) {
        await feature?.setFlag(MODULE_ID, "circleLand", {
          land: selectedLand,
          label: this.#humanize(selectedLand),
          classIdentifier: "druid",
          classItemId: cls.id,
          featureItemId: feature.id,
          transactionId: state.transactionId,
          configuredAtDruidLevel: state.targetClassLevel
        });
      }
      const landCreated = await this.#applyLandSpells(draft, cls, registry, feature, selectedLand, state);
      createdItemIds.push(...landCreated);
      await RuntimeFeatureService.syncLandResistance(draft, selectedLand);
      featureChoices.land = selectedLand;
    }

    return { createdItemIds: [...new Set(createdItemIds)], deleted, featureChoices };
  }

  static magicalSecretsActive(draft, newClassLevel) {
    return Number(newClassLevel) >= 10 || Boolean(this.#feature(draft, "magical-secrets"));
  }

  static primalOrderMagicianFeature(draft) {
    return draft.items.find(item => item.type === "feat" && (
      item.system?.identifier === "magician"
      || this.#slug(item.name) === "magician"
      || String(item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource ?? "").endsWith(".Item.phbPrimalOrderMa")
    ));
  }

  static hasPrimalOrderMagician(draft) {
    return Boolean(this.primalOrderMagicianFeature(draft));
  }

  static async magicalSecretsPool(registry,draft) {
    return this.#spellListUnion(["bard", "cleric", "druid", "wizard"], registry, draft);
  }

  static async bardBasePool(registry,draft) {
    return this.#classSpellPool("bard", registry, draft);
  }

  // Kept as delegation points for existing Level Up feature/owner consumers.
  static subclassCaster(draft, classIdentifier) {
    return SubclassSpellcastingService.find(draft, classIdentifier);
  }

  static subclassCasterCantripCount(caster, oldLevel, newLevel) {
    return SubclassSpellcastingService.cantripCount(caster, oldLevel, newLevel);
  }

  static subclassCasterPreparedCount(caster, oldLevel, newLevel) {
    return SubclassSpellcastingService.preparedCount(caster, oldLevel, newLevel);
  }

  static #spellSection(config, registry, draft) {
    const selected = new Set(config.selected ?? []);
    // A cantrip or an Always Prepared spell gains nothing from a second copy. The spells that
    // this same feature already placed on the draft stay available, so the step can be redone.
    const owned = new Set(draft.items.filter(item => item.type === "spell"
      && (Number(item.system?.level ?? 0) === 0 || Number(item.system?.prepared ?? 0) === 2)
      && !(item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(owner => owner.featureItemId === config.featureItemId)
      && this.#sameClass(draft, item, config.featureItemId))
      .map(item => item.system?.identifier));
    const notes = knownSpellNotes(draft);
    const options = config.pool.map(option => ({
      ...option,
      disabled: owned.has(option.identifier) && !selected.has(option.identifier),
      knownNote: notes.get(option.identifier) ?? "",
      checked: selected.has(option.identifier),
      levelLabel: this.#levelLabel(option.system?.level),
      school: option.system?.school ?? ""
    }));
    return {
      ...config,
      options,
      groups: registry.groupOptions(options),
      levelGroups: this.#groupSpellsByLevel(options, registry),
      selectedCount: selected.size
    };
  }

  /** A spell of a feat, a species or another class is a separate copy, so it blocks nothing here. */
  static #sameClass(draft, spell, featureItemId) {
    if (independentSource(spell, draft)) return false;
    const spellClass = CantripAcquisitionService.classFor(draft, spell);
    const featureClass = CantripAcquisitionService.classFor(draft, draft.items.get(featureItemId));
    return !spellClass || !featureClass || spellClass === featureClass;
  }

  static #targetSpellSection(config) {
    const selected = new Set(config.selected ?? []);
    return {
      ...config,
      items: config.items.map(item => ({ ...item, checked: selected.has(item.id) })),
      selectedCount: selected.size
    };
  }

  static #featureSpellReplacement({
    id, title, note, draft, pool, category, featureItemId, selected,
    sameLevel = false, alwaysPrepared = true, sourceItem = null, ability = null,
    exactSpellLevel = null
  }) {
    const existing = draft.items.filter(item => item.type === "spell"
      && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(owner =>
        owner.category === category && (!featureItemId || owner.featureItemId === featureItemId)
      )).map(item => ({ id: item.id, name: item.name, img: item.img, level: Number(item.system?.level ?? 0) }));
    const existingIdentifiers = new Set(draft.items.filter(item => item.type === "spell" && this.#sameClass(draft, item, featureItemId))
      .map(item => item.system?.identifier));
    const notes = knownSpellNotes(draft);
    const options = pool.filter(option => !existingIdentifiers.has(option.identifier)).map(option => ({
      ...option,
      level: Number(option.system?.level ?? 0),
      levelLabel: this.#levelLabel(option.system?.level),
      knownNote: notes.get(option.identifier) ?? ""
    }));
    return {
      id, title, note, category, featureItemId, sameLevel,
      alwaysPrepared, sourceItem, ability, exactSpellLevel,
      available: existing.length > 0 && options.length > 0,
      existing,
      options,
      selectedRemoveId: selected?.removeId ?? "",
      selectedAddValue: selected?.addIdentifier ?? ""
    };
  }

  static #optionSection(config) {
    return config;
  }

  static isTrackedWildShapeActivity(activity) {
    return WildShapeEligibilityService.isTrackedActivity(activity);
  }

  static async availableWildShapeForms(activity, profile = null) {
    const actor = activity.actor;
    const cls = actor.items.find(item => item.type === "class" && item.system.identifier === "druid");
    const feature = WildShapeEligibilityService.feature(actor);
    const limits = WildShapeEligibilityService.resolve(actor, cls, Number(cls.system.levels), { activity, profileId: profile?.id ?? profile?._id ?? null });
    const { forms } = await this.#knownWildShapeForms(feature, limits);
    return forms;
  }

  static async chooseWildShapeForm(forms) {
    if (!forms.length) return null;
    const escape = foundry.utils.escapeHTML;
    const options = WildShapePresentationService.rows(forms).map(row => `<option value="${escape(row.uuid)}" data-img="${escape(row.img ?? "")}">${t("CB.LevelUpFeature.CR", { rowName: escape(row.name), crLabel: escape(row.crLabel), sourceLabel: escape(row.sourceLabel) })}</option>`).join("");
    return foundry.applications.api.DialogV2.wait({
      window: { title: t("CB.LevelUpFeature.WildShapeKnownForms"), modal: true },
      content: `<select name="form" data-icon="fa-paw" aria-label="${t("CB.LevelUpFeature.KnownWildShapeForm")}">${options}</select>`,
      render: (_event, dialog) => bindIconPickers(dialog.element),
      buttons: [
        { action: "select", label: t("CB.LevelUpFeature.SelectForm"), default: true, callback: (_event, button) => new FormData(button.form).get("form") },
        { action: "cancel", label: t("CB.Common.Cancel"), callback: () => null }
      ],
      close: () => null
    });
  }

  static async knownWildShapeContext(actor) {
    const cls = actor.items.find(item => item.type === "class" && item.system.identifier === "druid");
    const level = Number(cls?.system.levels ?? 0);
    return cls ? this.#wildShapeContext(actor, cls, {
      newClassLevel: level, selected: []
    }) : this.#emptyWildShape();
  }

  static async saveKnownWildShapeForms(feature, context, values) {
    this.#validateExact(values, context.count, context.options, t("CB.Common.KnownWildShapeForms"), "uuid");
    const valid = new Set(context.validUuids);
    const seen = new Set();
    const existing = (feature.getFlag(MODULE_ID, "knownWildShapeForms") ?? []).filter(row => {
      if (!valid.has(row.uuid) || seen.has(row.uuid)) return false;
      seen.add(row.uuid);
      return true;
    });
    const additions = values.map(uuid => context.options.find(option => option.uuid === uuid));
    await feature.setFlag(MODULE_ID, "knownWildShapeForms", [...existing, ...additions].map(row => ({
      uuid: row.uuid, name: row.name, img: row.img, cr: row.cr, fly: row.fly, sourceLabel: row.sourceLabel
    })));
    return additions;
  }

  static async #wildShapeContext(draft, cls, { newClassLevel, selected }) {
    const feature = this.#feature(draft, "wild-shape");
    if (!feature || newClassLevel < 2) return this.#emptyWildShape();
    const scales = WildShapeEligibilityService.resolve(draft, cls, newClassLevel);
    if (!scales.tracked) return this.#emptyWildShape();
    const maxCr = scales.maxCr;
    if (maxCr === null) throw new Error(t("CB.LevelUpFeature.WildShapeCRIsMissingOr"));
    const flyAllowed = scales.flyAllowed;
    const { forms, invalidForms, identities } = await this.#knownWildShapeForms(feature, scales);
    const validExisting = new Set(forms.map(row => row.uuid));
    const count = Math.max(0, scales.count - validExisting.size);
    const repairCount = Math.min(count, invalidForms.length);
    const growthCount = count - repairCount;
    if (!count) return { ...this.#emptyWildShape(), featureItemId: feature.id };
    const options = (await RuntimeFeatureService.wildShapeBeastOptions(scales))
      .filter(option => !identities.has(`${option.name.toLowerCase()}:${option.cr}`)).map(option => ({ ...option, checked: selected.includes(option.uuid) }));
    const repairText = repairCount
      ? ` ${tn("CB.LevelUpFeature.ReplaceIncompatibleStoredForms", repairCount, { repairCount, invalidForms: invalidForms.map(row => row.name).join(", ") })}`
      : "";
    const growthText = growthCount
      ? ` ${tn("CB.LevelUpFeature.ChooseNewlyLearnedForms", growthCount, { growthCount })}`
      : "";
    return {
      featureItemId: feature.id,
      count,
      growthCount,
      repairCount,
      invalidForms,
      validUuids: [...validExisting],
      selectedCount: selected.length,
      maxCrLabel: this.#crLabel(maxCr),
      flyAllowed,
      options,
      groups: WildShapePresentationService.crGroups(options),
      note: (flyAllowed ? (options.length < count ? t("CB.LevelUpFeature.MaximumCRFlyingFormsAreEligible", { repairText, growthText, maxCr: this.#crLabel(maxCr) }) : t("CB.LevelUpFeature.MaximumCRFlyingFormsAreEligible2", { repairText, growthText, maxCr: this.#crLabel(maxCr) })) : (options.length < count ? t("CB.LevelUpFeature.MaximumCRFlyingFormsAreNot", { repairText, growthText, maxCr: this.#crLabel(maxCr) }) : t("CB.LevelUpFeature.MaximumCRFlyingFormsAreNotEligible", { repairText, growthText, maxCr: this.#crLabel(maxCr) }))).trim()
    };
  }

  static async #knownWildShapeForms(feature, limits) {
    const identities = new Set();
    const forms = [];
    const invalidForms = [];
    const rows = feature.getFlag(MODULE_ID, "knownWildShapeForms") ?? [];
    for (const row of rows) {
      const document = row?.uuid ? await fromUuid(row.uuid) : null;
      const cr = this.#crNumber(document?.system?.details?.cr);
      const movement = document?.system?.attributes?.movement;
      const fly = Number(movement?.speeds?.fly ?? movement?.fly ?? 0) > 0;
      const identity = `${document?.name?.toLowerCase()}:${cr}`;
      if (!WildShapeEligibilityService.eligible(document, limits) || identities.has(identity)) {
        invalidForms.push({
          uuid: row?.uuid ?? "", name: row?.name ?? document?.name ?? t("CB.LevelUpFeature.UnknownForm"),
          reason: document ? t("CB.LevelUpFeature.ThisFormIsIneligibleOrAlready") : t("CB.LevelUpFeature.TheSourceDocumentCanNoLonger")
        });
      } else {
        forms.push({ uuid: row.uuid, name: document.name, cr, fly });
        identities.add(identity);
      }
    }
    return { forms: WildShapePresentationService.rows(forms), invalidForms, identities };
  }

  static async #landContext(draft, _cls, registry, { oldClassLevel, newClassLevel, selected }) {
    const feature = this.#feature(draft, "circle-of-the-land-spells");
    if (!feature) return this.#emptyLand();
    const landState = RuntimeFeatureService.landState(draft);
    const current = landState.land;
    const required = !current || (!landState.choiceId && oldClassLevel < 3 && newClassLevel >= 3);
    // A land that the source brings by default is not the choice of the player.
    const resolved = required ? selected : selected || current;
    const previews = [];
    for (const value of Object.keys(LAND_SPELLS)) {
      previews.push({
        value,
        label: badgeText(this.#humanize(value)),
        selected: resolved === value,
        levels: landState.choiceId
          ? (await RuntimeFeatureService.nativeLandSpellGroups(registry, landState, value))
            .map(({ level, spells }) => ({ level, label: t("CB.LevelUpFeature.DruidLevel", { level }), spells }))
          : await this.#landProgressionCards(value, registry)
      });
    }
    const newSpells = resolved
      ? previews.find(row => row.value === resolved)?.levels.filter(row => oldClassLevel < row.level && newClassLevel >= row.level) ?? []
      : [];
    return {
      featureItemId: feature.id,
      native: Boolean(landState.choiceId),
      required,
      current,
      currentLabel: badgeText(this.#humanize(current)),
      selected: resolved,
      selectedLabel: badgeText(this.#humanize(resolved)),
      options: previews.map(({ value, label, selected }) => ({ value, label, selected })),
      previews,
      gains: previews.map(({ value, label, levels }) => ({ value, label,
        spells: levels.filter(row => oldClassLevel < row.level && newClassLevel >= row.level).flatMap(row => row.spells) })),
      newSpells,
      hasAutomatic: newSpells.some(row => row.spells.length),
      note: t("CB.LevelUpFeature.ChooseTheLandWhoseCircleSpells")
    };
  }

  static async #landProgressionCards(land, registry) {
    const levels = [];
    for (const [level, configuredUuids] of Object.entries(LAND_SPELLS[land] ?? {})) {
      const spells = [];
      for (const configuredUuid of configuredUuids) {
        let uuid = configuredUuid;
        if (!registry.isUuidAllowed(uuid)) {
          const source = await fromUuid(configuredUuid);
          const preferred = source?.system?.identifier ? registry.preferredOption("spell", source.system.identifier) : null;
          if (!preferred) continue;
          uuid = preferred.uuid;
        }
        const option = registry.findOption(uuid) ?? await this.#optionFromUuid(uuid, registry);
        if (!option) continue;
        spells.push({
          uuid: option.uuid,
          name: option.name,
          img: option.img,
          level: Number(option.system?.level ?? 0),
          levelLabel: this.#levelLabel(option.system?.level),
          sourceLabel: option.sourceLabel ?? option.source?.label ?? t("CB.Common.EnabledSource")
        });
      }
      levels.push({
        level: Number(level),
        label: t("CB.LevelUpFeature.DruidLevel", { level }),
        spells
      });
    }
    return levels.sort((a, b) => a.level - b.level);
  }

  static async #applyLandSpells(draft, cls, registry, feature, land, state) {
    const sourceClassLevel = Number(state.sourceClassLevel ?? Math.max(0, Number(state.targetClassLevel ?? 0) - 1));
    const targetClassLevel = Number(state.targetClassLevel ?? 0);
    const created = [];

    for (const [unlockLevelRaw, configuredUuids] of Object.entries(LAND_SPELLS[land] ?? {})) {
      const unlockLevel = Number(unlockLevelRaw);
      if (unlockLevel > targetClassLevel) continue;
      const newlyUnlocked = sourceClassLevel < unlockLevel && targetClassLevel >= unlockLevel;

      for (const configuredUuid of configuredUuids) {
        let uuid = configuredUuid;
        if (!registry.isUuidAllowed(uuid)) {
          const source = await fromUuid(configuredUuid);
          const preferred = source?.system?.identifier ? registry.preferredOption("spell", source.system.identifier) : null;
          if (!preferred) throw new Error(t("CB.LevelUpFeature.ARequiredCircleSpellIsUnavailable", { land: badgeText(this.#humanize(land)) }));
          uuid = preferred.uuid;
        }
        const option = registry.findOption(uuid) ?? await this.#optionFromUuid(uuid, registry);
        if (!option) throw new Error(t("CB.LevelUpFeature.ARequiredCircleSpellIsUnavailable", { land: badgeText(this.#humanize(land)) }));

        // Circle Spells are durable grants. Once an exact Land owner exists,
        // later Druid levels must not re-add that owner merely because the spell
        // remains unlocked. This keeps ownership lifecycle metadata and visual
        // badges idempotent. Missing expected grants are still repaired.
        const alreadyOwned = draft.items.some(item => item.type === "spell"
          && item.system?.identifier === option.identifier
          && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(existing =>
            existing.category === "circle-of-the-land-spells"
            && existing.classItemId === cls.id
            && existing.featureItemId === feature.id
          ));
        if (alreadyOwned) continue;
        if (!newlyUnlocked && unlockLevel > sourceClassLevel) continue;

        const section = {
          id: `circle-land-${land}`,
          title: t("CB.LevelUpFeature.LandSpells", { land: badgeText(this.#humanize(land)) }), ownerLabel: `${this.#humanize(land)} Land Spells`,
          category: "circle-of-the-land-spells",
          featureItemId: feature.id,
          alwaysPrepared: true,
          sourceItem: "subclass:land"
        };
        const result = await this.#ensureFeatureSpell(draft, cls, section, option, state);
        if (result.created) created.push(result.spell.id);
      }
    }
    return created;
  }

  static async #recordSpellChoice(draft, cls, owner, items, state, {
    additionalCantrip = false, original = null, originalLevel = null
  } = {}) {
    const options = { classIdentifier: cls.system.identifier, workflow: "levelUp" };
    if (!ManagedItemChoiceLedgerService.hasManagedSpellChoices(owner, options)) return;
    if (additionalCantrip) {
      const selection = draft.items.filter(item => item.type === "spell"
        && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(row =>
          row.featureItemId === owner.id && row.classItemId === cls.id));
      const grant=AdditionalCantripEntitlementService.grants(draft,cls).find(row=>row.featureItemId===owner.id);
      if(grant) for(const item of CantripAcquisitionService.featureItems(draft,cls,grant)) if(!selection.some(row=>row.id===item.id))selection.push(item);
      const classLevel = Number(state.targetClassLevel);
      return ManagedItemChoiceLedgerService.reconcile(draft, owner, [{ items: selection }], {
        ...options, throughLevel: classLevel
      });
    }
    return ManagedItemChoiceLedgerService.reconcile(draft, owner, [{
      items, level: state.targetClassLevel, original, originalLevel
    }], options);
  }

  static async #ensureFeatureSpell(draft, cls, section, option, state) {
    if (!option) throw new Error(t("CB.LevelUpFeature.ContainsAnUnavailableSpell", { title: section.title }));
    const owner = this.#ownerRecord(cls, section, state, option);
    let spell = draft.items.find(item => item.type === "spell"
      && item.system?.identifier === option.identifier
      && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(existing =>
        existing.category === owner.category
        && existing.classItemId === owner.classItemId
        && existing.subclassItemId === owner.subclassItemId
        && existing.featureItemId === owner.featureItemId
      ));
    let created = false;
    if (!spell) {
      const document = await fromUuid(option.uuid);
      if (!document) throw new Error(t("CB.Common.UnableToLoad", { optionName: option.name }));
      const data = document.toObject();
      delete data._id;
      data.system ??= {};
      data.system.ability = this.#spellAbility(cls.system?.identifier, section);
      data.system.method = cls.system?.identifier === "warlock" ? "pact" : "spell";
      SpellPreparationPolicyService.applyToData(data, {
        alwaysPrepared: section.alwaysPrepared,
        explicitPrepared: section.prepared,
        category: section.category,
        accessModel: section.accessModel ?? ""
      });
      data.system.sourceItem = section.sourceItem ?? `class:${cls.system?.identifier}`;
      data.flags ??= {};
      data.flags.dnd5e ??= {};
      data.flags.dnd5e.sourceId = document.uuid;
      data.flags[MODULE_ID] ??= {};
      data.flags[MODULE_ID].featureGrantedSpell = true;
      data.flags[MODULE_ID].featureSpellOwners = [owner];
      if (section.additionalClassCantrip) {
        data.flags[MODULE_ID].classSpellAccess = true;
        data.flags[MODULE_ID].classIdentifier = cls.system?.identifier;
        data.flags[MODULE_ID].classItemId = cls.id;
        data.flags[MODULE_ID].accessModel = section.accessModel ?? "additional-cantrip";
        data.flags[MODULE_ID].category = section.category;
      }
      data.flags[MODULE_ID].levelUpSpell = {
        transactionId: state.transactionId,
        classIdentifier: cls.system?.identifier,
        classItemId: cls.id,
        acquiredAtCharacterLevel: state.targetCharacterLevel,
        acquiredAtClassLevel: state.targetClassLevel,
        category: section.category,
        featureItemId: section.featureItemId ?? null,
        sourceUuid: document.uuid
      };
      if (section.special === "mystic-arcanum") this.#configureMysticArcanum(data);
      [spell] = await draft.createEmbeddedDocuments("Item", [data]);
      created = true;
    } else {
      await FeatureSpellOwnershipService.addOwner(spell, owner, {
        prepared: section.alwaysPrepared ? 2 : null
      });
      if (section.special === "mystic-arcanum") {
        const data = spell.toObject();
        this.#configureMysticArcanum(data);
        await spell.update({
          "system.method": data.system.method,
          "system.uses": data.system.uses,
          "system.activities": data.system.activities,
          "system.prepared": 2
        });
      }
    }
    return { spell, created };
  }

  static async #applyTargetSpell(draft, cls, section, spell, state, index) {
    const sourceUuid = spell.getFlag("dnd5e", "sourceId") ?? spell._stats?.compendiumSource ?? null;
    const owner = this.#ownerRecord(cls, section, state, {
      uuid: sourceUuid,
      identifier: spell.system?.identifier,
      name: spell.name,
      system: { level: spell.system?.level }
    });
    if (section.special === "signature-spells") {
      const feature = draft.items.get(section.featureItemId);
      const trackers = this.#signatureTrackers(feature);
      owner.signaturePosition = index + 1;
      owner.trackerActivityId = trackers[index]?.id ?? null;
      owner.trackerActivityName = trackers[index]?.name ?? null;
    }
    if (section.special === "spell-mastery") {
      owner.freeCastAtBaseLevel = true;
      owner.unlimitedFreeCast = true;
      owner.requireSlot = false;
    }
    await FeatureSpellOwnershipService.addOwner(spell, owner, { prepared: 2 });
    const feature = draft.items.get(section.featureItemId);
    if (feature && ["spell-mastery", "signature-spells"].includes(section.special)) {
      await this.#applyNativeEnchantment(spell, feature, section.special);
    }
  }

  static async #applyNativeEnchantment(spell, feature, special) {
    const existing = spell.effects?.find(effect => effect.getFlag(MODULE_ID, "managedEnchantment") === special);
    if (existing) return;
    const profile = feature.effects?.find(effect => effect.type === "enchantment")
      ?? feature.effects?.contents?.find(effect => effect.type === "enchantment");
    if (!profile) return;
    const data = profile.toObject();
    const profileId = data._id;
    delete data._id;
    data.disabled = false;
    data.flags ??= {};
    data.flags.dnd5e ??= {};
    data.flags.dnd5e.enchantmentProfile = profileId;
    const sourceActorId = feature.actor?.getFlag(MODULE_ID, "sourceActorId") ?? feature.actor?.id;
    const liveFeatureUuid = sourceActorId ? `Actor.${sourceActorId}.Item.${feature.id}` : feature.uuid;
    data.origin = liveFeatureUuid;
    data.flags.core ??= {};
    data.flags.core.originText = liveFeatureUuid;
    data.flags[MODULE_ID] ??= {};
    data.flags[MODULE_ID].managedEnchantment = special;
    await spell.createEmbeddedDocuments("ActiveEffect", [data], {
      characterBuilderManagedEnchantment: true
    });
  }

  static #configureMysticArcanum(data) {
    data.system.method = "atwill";
    data.system.uses ??= {};
    data.system.uses.max = "1";
    data.system.uses.spent ??= 0;
    data.system.uses.recovery = [{ period: "lr", type: "recoverAll" }];
    for (const activity of Object.values(data.system.activities ?? {})) {
      if (!activity.consumption) activity.consumption = {};
      // The raw source can omit the flag when it uses the native default (true).
      if (activity.consumption.spellSlot === false) continue;
      activity.consumption.spellSlot = false;
      activity.consumption.targets ??= [];
      if (!activity.consumption.targets.some(target => target.type === "itemUses")) {
        activity.consumption.targets.push({ type: "itemUses", target: "", value: "1", scaling: {} });
      }
      activity.consumption.scaling ??= { allowed: false };
      activity.consumption.scaling.allowed = false;
    }
  }

  static #ownerRecord(cls, section, state, option) {
    const classOwnedCategories = new Set([
      "spell-mastery", "signature-spell", "mystic-arcanum", "primal-order-magician"
    ]);
    const subclassItemId = section.classOwned || classOwnedCategories.has(section.category)
      ? null
      : this.subclassCaster(cls.actor, cls.system?.identifier)?.subclass?.id ?? null;
    return {
      category: section.category,
      label: section.ownerLabel ?? section.title,
      classIdentifier: cls.system?.identifier,
      classItemId: cls.id,
      subclassItemId,
      featureItemId: section.featureItemId ?? null,
      ownerItemId: section.featureItemId ?? cls.id,
      transactionId: state.transactionId,
      acquiredAtCharacterLevel: Number(state.targetCharacterLevel),
      acquiredAtClassLevel: Number(state.targetClassLevel),
      sourceUuid: option.uuid ?? null,
      spellLevel: Number(option.system?.level ?? section.exactSpellLevel ?? 0),
      alwaysPrepared: Boolean(section.alwaysPrepared),
      requireSlot: section.special === "mystic-arcanum" ? false : null
    };
  }

  static async #wizardSpellbookTargets(draft, cls, { level, actionOnly = false, pendingSpellOptions = [] }) {
    const rows = draft.items.filter(item => item.type === "spell"
      && Number(item.system?.level ?? 0) === Number(level)
      && this.#spellBelongsToWizard(item, cls)
      && (!actionOnly || this.#isActionSpell(item))
    ).map(item => ({
      id: item.id,
      identifier: item.system?.identifier,
      name: item.name,
      img: item.img,
      level: Number(item.system?.level ?? 0),
      levelLabel: this.#levelLabel(item.system?.level),
      sourceUuid: item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource ?? null,
      pending: false
    }));
    const existingIdentifiers = new Set(rows.map(row => row.identifier));
    for (const option of pendingSpellOptions ?? []) {
      if (Number(option.system?.level ?? 0) !== Number(level) || existingIdentifiers.has(option.identifier)) continue;
      if (actionOnly) {
        const document = await fromUuid(option.uuid);
        if (!document || !this.#isActionSpell(document)) continue;
      }
      rows.push({
        id: `pending:${option.identifier}`,
        identifier: option.identifier,
        name: option.name,
        img: option.img,
        level: Number(option.system?.level ?? 0),
        levelLabel: this.#levelLabel(option.system?.level),
        sourceUuid: option.uuid,
        pending: true
      });
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  }

  static #spellBelongsToWizard(item, cls) {
    const classIdentifier = item.getFlag(MODULE_ID, "classSpellAccess")?.classIdentifier
      ?? item.getFlag(MODULE_ID, "levelUpSpell")?.classIdentifier
      ?? (String(item.system?.sourceItem ?? "").startsWith("class:") ? String(item.system.sourceItem).slice(6) : null);
    return classIdentifier === "wizard" && (!cls?.id || item.getFlag(MODULE_ID, "classSpellAccess")?.classItemId === cls.id
      || item.getFlag(MODULE_ID, "levelUpSpell")?.classItemId === cls.id
      || !item.getFlag(MODULE_ID, "classSpellAccess")?.classItemId);
  }

  static #isActionSpell(item) {
    if (String(item.system?.activation?.type ?? "") === "action") return true;
    const activities = item.system?.activities?.values ? [...item.system.activities.values()] : Object.values(item.system?.activities ?? {});
    return activities.some(activity => String(activity.activation?.type ?? "") === "action");
  }

  static #signatureTrackers(feature) {
    const activities = feature?.system?.activities?.values
      ? [...feature.system.activities.values()]
      : Object.values(feature?.system?.activities ?? {});
    return activities.filter(activity => /expend (first|second) spell/i.test(activity.name ?? ""))
      .sort((a, b) => /first/i.test(a.name ?? "") ? -1 : /first/i.test(b.name ?? "") ? 1 : 0)
      .map(activity => ({ id: activity.id ?? activity._id, name: activity.name }));
  }

  static async #classSpellPool(identifier, registry, draft) {
    const spellLists = globalThis.dnd5e?.registry?.spellLists;
    if (!spellLists) throw new Error(t("CB.Common.TheDD5eSpellListRegistry"));
    for (let attempt = 0; attempt < 20 && !spellLists.ready; attempt++) await new Promise(resolve => setTimeout(resolve, 50));
    const list = spellLists.forType("class", identifier);
    if (!list) return [];
    return preferredClassSpells(list,registry,identifier,draft).sort((a, b) => Number(a.system?.level ?? 0) - Number(b.system?.level ?? 0)
      || a.name.localeCompare(b.name, game.i18n.lang));
  }

  static async #spellListUnion(identifiers, registry, draft) {
    const rows = await Promise.all(identifiers.map(identifier => this.#classSpellPool(identifier, registry, draft)));
    const byIdentifier = new Map();
    for (const option of rows.flat()) {
      const current = byIdentifier.get(option.identifier);
      if (!current || option.sourceRank < current.sourceRank) byIdentifier.set(option.identifier, option);
    }
    return [...byIdentifier.values()].sort((a, b) => Number(a.system?.level ?? 0) - Number(b.system?.level ?? 0)
      || a.name.localeCompare(b.name, game.i18n.lang));
  }

  static async #optionFromUuid(uuid, registry) {
    const document = await fromUuid(uuid);
    if (!document) return null;
    const source = registry.sourceForUuid(uuid);
    return {
      id: document.id,
      uuid,
      name: document.name,
      img: document.img,
      type: document.type,
      identifier: document.system?.identifier ?? this.#slug(document.name),
      sourceId: source?.sourceId ?? "world",
      sourceLabel: source?.sourceLabel ?? ContentSourceService.labelForDocument(document),
      sourceRank: source?.sourceRank ?? 999,
      system: document.system?.toObject ? document.system.toObject() : foundry.utils.deepClone(document.system ?? {})
    };
  }

  static #exactFeatureSpellOwners(draft, { category, classItemId, featureItemId }) {
    return draft.items.filter(item => item.type === "spell"
      && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(owner =>
        owner.category === category
        && owner.classItemId === classItemId
        && owner.featureItemId === featureItemId
      ));
  }

  static #groupSpellsByLevel(options, registry) {
    const levels = new Map();
    for (const option of options) {
      const level = Number(option.system?.level ?? 0);
      const rows = levels.get(level) ?? [];
      rows.push(option);
      levels.set(level, rows);
    }
    return [...levels.entries()].sort(([a], [b]) => a - b).map(([level, rows]) => ({
      level,
      label: level === 0 ? t("CB.Common.CantripsSpellLevel0") : t("CB.Common.SpellLevel", { level }),
      groups: registry.groupOptions(rows),
      count: rows.length
    }));
  }

  static #feature(draft, identifier) {
    return draft.items.find(item => item.type === "feat" && (
      item.system?.identifier === identifier || this.#slug(item.name) === identifier
    ));
  }

  static #mysticArcanumLevel(newLevel, oldLevel) {
    const levels = { 11: 6, 13: 7, 15: 8, 17: 9 };
    return oldLevel < newLevel ? levels[newLevel] ?? 0 : 0;
  }

  static #crNumber(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
    const text = String(value).trim();
    if (!text) return null;
    if (text.includes("/")) {
      const parts = text.split("/");
      if (parts.length !== 2) return null;
      const numerator = Number(parts[0]);
      const denominator = Number(parts[1]);
      const result = numerator / denominator;
      return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0 && result >= 0
        ? result
        : null;
    }
    const result = Number(text);
    return Number.isFinite(result) && result >= 0 ? result : null;
  }

  static #crLabel(value) {
    const fractions = [[0.125, "1/8"], [0.25, "1/4"], [0.5, "1/2"]];
    return fractions.find(([number]) => Math.abs(number - value) < 0.001)?.[1] ?? String(value);
  }

  static #validateExact(selected, expected, options, label, key = "identifier") {
    if (selected.length !== expected) throw new Error(tn("CB.LevelUpFeature.RequiresExactlySelections", expected, { label, expected }));
    const allowed = new Set(options.filter(option => !option.disabled).map(option => String(option[key])));
    const invalid = selected.find(value => !allowed.has(String(value)));
    if (invalid) throw new Error(t("CB.LevelUpFeature.ContainsAnUnavailableSelection", { label }));
  }

  static #spellAbility(classIdentifier, section) {
    if (section.ability) return section.ability;
    return { bard: "cha", cleric: "wis", druid: "wis", paladin: "cha", ranger: "wis", sorcerer: "cha", warlock: "cha", wizard: "int", fighter: "int", rogue: "int" }[classIdentifier] ?? "";
  }

  static #levelLabel(level) {
    const value = Number(level ?? 0);
    return value === 0 ? t("CB.Common.Cantrip") : t("CB.Common.Level2", { value });
  }

  static #humanize(value) {
    return String(value ?? "").split(/[-_]/g).filter(Boolean)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  }

  static #slug(value) {
    return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  static #emptyWildShape() {
    return {
      featureItemId: null, count: 0, growthCount: 0, repairCount: 0,
      invalidForms: [], invalidUuids: [], selectedCount: 0,
      options: [], groups: [], note: "", maxCrLabel: "", flyAllowed: false
    };
  }

  static #emptyLand() {
    return { featureItemId: null, required: false, current: "", currentLabel: "", selected: "", selectedLabel: "", options: [], previews: [], newSpells: [], hasAutomatic: false, note: "" };
  }
}
