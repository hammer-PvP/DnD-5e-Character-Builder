import { optionError } from "../utils/errors.mjs";
import { preferredClassSpells } from "./warcraft-content-compatibility.mjs";
import { WildShapePresentationService } from "./wild-shape-presentation-service.mjs";
import { WildShapeEligibilityService } from "./wild-shape-eligibility-service.mjs";
import { ContentSourceService } from "./content-source-service.mjs";
import { runeContext, bloodRuneRest, inscribeWeapon, validateRuneWeapon } from "./warcraft-runeforging-service.mjs";
import { AdvancementChoiceAnnotationService } from "./advancement-choice-annotation-service.mjs";
import { ManagedAdvancementRegistry } from "./managed-advancement-registry.mjs";
import { AdditionalNativeSpellProgressionService } from "./additional-native-spell-progression-service.mjs";
import { CURRENCY_CP, MODULE_ID } from "../constants.mjs";
import { FeatureSpellOwnershipService } from "./feature-spell-ownership-service.mjs";
import { PactOfTheTomeService } from "./pact-of-the-tome-service.mjs";
import { RuntimeBadgeReconciliationService } from "./runtime-badge-reconciliation-service.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { RestDecisionAssistanceService } from "./rest-decision-assistance-service.mjs";
import { RulesAssistanceSettingsService } from "./rules-assistance-settings-service.mjs";
import { LongRestSpellPreparationService } from "./long-rest-spell-preparation-service.mjs";
import { MemorizeSpellService } from "./memorize-spell-service.mjs";
import { HighElfCantripService } from "./high-elf-cantrip-service.mjs";
import { WarBondManagementService } from "./war-bond-management-service.mjs";
import { writeAdvancementRecords, writeAdvancementValue, readAdvancementRecords, weaponMasteryChoices, weaponMasteryBaseItem, weaponMasteryLabel } from "../utils/advancement-utils.mjs";
import { badgeText } from "../utils/badge-text.mjs";
import { t, tn } from "../utils/i18n.mjs";
import { traitPicture } from "../utils/icon-picker.mjs";

// These words go into flags and badges of the sheet, so they stay in English. badgeText shows them.
const LAND_LABELS = Object.freeze({ arid: "Arid", polar: "Polar", temperate: "Temperate", tropical: "Tropical" });
const LAND_RESISTANCES = Object.freeze({ arid: "fire", polar: "cold", temperate: "lightning", tropical: "poison" });
const LAND_SPELLS = Object.freeze({
  arid: {
    3: ["blur", "burning-hands", "fire-bolt"], 5: ["fireball"], 7: ["blight"], 9: ["wall-of-stone"]
  },
  polar: {
    3: ["fog-cloud", "hold-person", "ray-of-frost"], 5: ["sleet-storm"], 7: ["ice-storm"], 9: ["cone-of-cold"]
  },
  temperate: {
    3: ["misty-step", "shocking-grasp", "sleep"], 5: ["lightning-bolt"], 7: ["freedom-of-movement"], 9: ["tree-stride"]
  },
  tropical: {
    3: ["acid-splash", "ray-of-sickness", "web"], 5: ["stinking-cloud"], 7: ["polymorph"], 9: ["insect-plague"]
  }
});

/**
 * Pure action discovery/context plus focused post-rest mutations. Every method
 * reads the live Actor as source of truth and never changes class levels, XP,
 * Hit Dice, or Level Up history.
 */
export class RuntimeFeatureService {
  static managesPortent() {
    return RulesAssistanceSettingsService.ruleEnabled("portent-long-rest");
  }

  static restOperations(session) {
    return Object.values(session?.operations ?? {}).filter(operation =>
      operation.actionId !== "portent" || this.managesPortent());
  }

  static async actions(actor, restType, registry, session = null) {
    const type = restType === "short" ? "short" : "long";
    const rows = [];
    rows.push(...await RestDecisionAssistanceService.actions(actor, type, session));
    rows.push(...LongRestSpellPreparationService.actions(actor, type, session));
    const add = (id, label, feature, kind, description, options = {}) => {
      if (rows.some(row => row.id === id)) return;
      rows.push({
        id, label, kind, description,
        img: options.img ?? feature?.img ?? "icons/svg/upgrade.svg",
        featureItemId: feature?.id ?? null,
        complete: Boolean(session?.completedActionIds?.includes(id)),
        native: Boolean(options.native),
        nativeActivityName: options.nativeActivityName ?? null,
        order: Number(options.order ?? 100)
      });
    };

    const highElfCantrip = HighElfCantripService.action(actor, type, session);
    if (highElfCantrip) rows.push(highElfCantrip);

    const mastery = type === "long" ? this.#masteryClasses(actor)[0] : null;
    if (mastery) {
      add("weapon-mastery", t("CB.Common.WeaponMastery"), mastery.feature ?? mastery.cls, "weapon-mastery",
        t("CB.RuntimeFeature.PracticeWeaponDrillsAndReplaceOne"), { order: 10 });
    }

    const aspect = this.#feature(actor, "aspect-of-the-wilds");
    if (type === "long" && aspect) add("aspect-of-the-wilds", t("CB.RuntimeFeature.AspectOfTheWilds"), aspect, "effect-choice",
      t("CB.RuntimeFeature.ChooseOwlPantherOrSalmonFor"), { order: 20 });

    const land = this.#feature(actor, "circle-of-the-land-spells");
    if (type === "long" && land) add("change-land", t("CB.RuntimeFeature.ChangeLand"), land, "land",
      t("CB.RuntimeFeature.ChangeTheCirclesLandCircleSpells"), { order: 30 });

    const wildShape = this.#feature(actor, "wild-shape");
    if (type === "long" && wildShape && (wildShape.getFlag(MODULE_ID, "knownWildShapeForms") ?? []).length) {
      add("replace-wild-shape-form", t("CB.Common.KnownWildShapeForms"), wildShape, "wild-shape-form",
        t("CB.RuntimeFeature.ReplaceOneKnownBeastFormWith"), { order: 40 });
    }

    const tome = PactOfTheTomeService.findInvocation(actor);
    if (tome && ["short", "long"].includes(type)) add("pact-of-the-tome", t("CB.Common.PactOfTheTome"), tome, "pact-of-the-tome",
      t("CB.RuntimeFeature.ReformTheSameBookOfShadows"), { order: 50 });

    const starMap = this.#feature(actor, "star-map");
    if (starMap && ["short", "long"].includes(type)) add("star-map", t("CB.RuntimeFeature.StarMap"), starMap, "native-feature",
      t("CB.RuntimeFeature.IfThePreviousStarMapWas"), {
        native: true, nativeActivityName: "Create Star Chart", order: 55
      });

    const resilience = this.#feature(actor, "fiendish-resilience");
    if (resilience && ["short", "long"].includes(type)) add("fiendish-resilience", t("CB.RuntimeFeature.FiendishResilience"), resilience, "fiendish-resilience",
      t("CB.RuntimeFeature.ChooseTheDamageTypeResistedUntil"), { order: 60 });

    const huntersPrey = this.#feature(actor, "hunters-prey");
    if (huntersPrey && ["short", "long"].includes(type)) add("hunters-prey", t("CB.Common.HuntersPrey"), huntersPrey, "activity-choice",
      t("CB.RuntimeFeature.ChooseColossusSlayerOrHordeBreaker"), { order: 70 });

    const defensive = this.#feature(actor, "defensive-tactics");
    if (defensive && ["short", "long"].includes(type)) add("defensive-tactics", t("CB.Common.DefensiveTactics"), defensive, "activity-choice",
      t("CB.RuntimeFeature.ChooseEscapeTheHordeOrMultiattack"), { order: 80 });

    const rune = type === "long" ? runeContext(actor) : null;
    if (rune) add("runeforging", rune.rune.name, rune.rune, "rune-manager",
      t("CB.RuntimeFeature.ChooseTheWeaponToInscribeAt"), { order: 12 });
    const warBond = this.#feature(actor, "war-bond");
    if (type === "short" && warBond && WarBondManagementService.canManage(actor)) add("war-bond", t("CB.Common.WarBond"), warBond, "war-bond-manager",
      t("CB.RuntimeFeature.ManageTheSourceNativeWeaponBonds"), { order: 90 });

    const primalCompanion = this.#feature(actor, "primal-companion");
    if (type === "long" && primalCompanion) add("primal-companion", t("CB.RuntimeFeature.PrimalCompanion"), primalCompanion, "native-feature",
      t("CB.RuntimeFeature.OpenTheSourceNativeSummonCompanion"), {
        native: true, nativeActivityName: "Summon Companion", order: 97
      });

    const wizard = this.#class(actor, "wizard");
    const memorizeSpell = MemorizeSpellService.feature(actor);
    if (type === "short" && wizard && memorizeSpell && MemorizeSpellService.available(actor)) {
      add("memorize-spell", t("CB.Common.MemorizeSpell"), memorizeSpell, "memorize-spell",
        t("CB.RuntimeFeature.SwapExactlyOnePreparedLevel1"), { order: 95 });
    }
    if (type === "long" && wizard) {
      if (this.#normalClassSpells(actor, "wizard", { level: 0 }).length) {
        add("replace-wizard-cantrip", t("CB.Common.ReplaceCantrip"), this.#classFeature(actor, "spellcasting", "wizard"), "replace-cantrip",
          t("CB.RuntimeFeature.ReplaceOneWizardCantripLearnedThrough"), { order: 100 });
      }
      const mastery = this.#feature(actor, "spell-mastery");
      if (mastery && this.#spellMasterySpells(actor).length === 2) {
        add("spell-mastery", t("CB.RuntimeFeature.SpellMastery"), mastery, "spell-mastery",
          t("CB.RuntimeFeature.ReplaceOneMasteredSpellWithAnother"), { order: 110 });
      }
      if (this.#settings().allowSpellScrollScribing !== false && (await this.#scribeSources(actor, registry)).length) {
        add("scribe-spell", t("CB.Common.ScribeSpellToSpellbook"), this.#classFeature(actor, "spellcasting", "wizard"), "scribe-spell",
          t("CB.Common.CopyAnEligibleWrittenWizardSpell"), { img: this.#comprehendLanguagesIcon(registry), order: 140 });
      }
    }

    const cosmic = this.#feature(actor, "cosmic-omen");
    if (type === "long" && cosmic) add("cosmic-omen", t("CB.RuntimeFeature.CosmicOmen"), cosmic, "roll-cosmic-omen",
      t("CB.RuntimeFeature.RollAPublicOmenAndRecord"), { order: 120 });

    const portent = this.#feature(actor, "portent");
    if (type === "long" && portent && this.managesPortent()) add("portent", t("CB.RuntimeFeature.Portent"), portent, "roll-portent",
      t("CB.RuntimeFeature.RollAndPubliclyRecordTheNew"), { order: 130 });

    return rows.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, game.i18n.lang));
  }

  static async actionContext(actor, action, registry, session = null) {
    if (RestDecisionAssistanceService.isManagedAction(action?.id)) {
      return RestDecisionAssistanceService.actionContext(actor, action, session);
    }
    const operation = session?.operations?.[action.id]?.payload ?? null;
    if (LongRestSpellPreparationService.isActionId(action?.id)) {
      return LongRestSpellPreparationService.context(actor, action, operation);
    }
    switch (action.kind) {
      case "weapon-mastery": return { ...action, masteryGroups: await this.#masteryContext(actor, registry, operation) };
      case "effect-choice": return { ...action, effectChoice: this.#effectChoiceContext(actor.items.get(action.featureItemId), operation) };
      case "fiendish-resilience": return { ...action, fiendishResilience: this.#fiendishResilienceContext(actor.items.get(action.featureItemId), operation) };
      case "activity-choice": return { ...action, activityChoice: this.#activityChoiceContext(actor.items.get(action.featureItemId), operation) };
      case "land": return { ...action, landContext: await this.#landContext(actor, registry, operation) };
      case "wild-shape-form": return { ...action, wildShapeContext: await this.#wildShapeContext(actor, operation) };
      case "pact-of-the-tome": {
        const cls = this.#class(actor, "warlock");
        const payload = operation ?? {};
        const tome = await PactOfTheTomeService.buildContext(actor, registry, {
          mode: "maintenance",
          selectedCantrips: payload.selectedCantrips ?? [],
          selectedRituals: payload.selectedRituals ?? [],
          transactionId: session?.id ?? null,
          classItem: cls
        });
        return { ...action, pactOfTheTome: tome };
      }
      case "replace-cantrip": return { ...action, replaceCantrip: await this.#replaceCantripContext(actor, registry, operation) };
      case "replace-high-elf-cantrip": return { ...action, highElfCantrip: await HighElfCantripService.context(actor, registry, operation) };
      case "spell-mastery": return { ...action, spellMastery: this.#spellMasteryContext(actor, operation) };
      case "roll-cosmic-omen": return { ...action, rollContext: this.#cosmicOmenContext(actor, session) };
      case "roll-portent": return { ...action, rollContext: this.#portentContext(actor, session) };
      case "scribe-spell": return { ...action, scribeContext: await this.#scribeContext(actor, registry, operation) };
      case "war-bond-manager": return {
        ...action,
        feature: this.#itemSummary(actor.items.get(action.featureItemId)),
        warBondContext: await WarBondManagementService.context(actor, { featureItemId: action.featureItemId })
      };
      case "memorize-spell": return { ...action, memorizeSpell: MemorizeSpellService.context(actor, operation) };
      case "native-feature": return { ...action, feature: this.#itemSummary(actor.items.get(action.featureItemId)) };
      default: return action;
    }
  }

  static async performPublicRoll(actor, actionId, session) {
    if (actionId === "portent" && !this.managesPortent()) return null;
    if (session?.rollLocks?.[actionId]) return session.rollLocks[actionId];
    if (actionId === "cosmic-omen") {
      const roll = await (new Roll("1d6")).evaluate();
      const total = Number(roll.total);
      const omen = total % 2 === 0 ? "Weal" : "Woe";
      await roll.toMessage({
        speaker: ChatMessage.getSpeaker({ actor }),
        flavor: t(total % 2 === 0 ? "CB.RuntimeFeature.CosmicOmenWealEven" : "CB.RuntimeFeature.CosmicOmenWoeOdd")
      });
      return { formula: "1d6", results: [total], omen, rolledAt: Date.now(), rolledBy: game.user.id };
    }
    if (actionId === "portent") {
      const count = this.#feature(actor, "greater-portent") ? 3 : 2;
      const rolls = [];
      for (let index = 0; index < count; index++) {
        const roll = await (new Roll("1d20")).evaluate();
        rolls.push(roll);
      }
      const results = rolls.map(roll => Number(roll.total));
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dnd5e chat-card"><header class="card-header flexrow"><img src="${this.#feature(actor, "portent")?.img ?? "icons/magic/perception/eye-ringed-glow-angry-large-red.webp"}" alt=""><h3>${t("CB.RuntimeFeature.Portent")}</h3></header><div class="card-content"><p>${t("CB.RuntimeFeature.NewPortentResults", { results: results.join(", ") })}</p></div></div>`,
        rolls
      });
      return { formula: `${count} × 1d20`, results, rolledAt: Date.now(), rolledBy: game.user.id };
    }
    throw new Error(t("CB.RuntimeFeature.ThisCharacterKeeperActionHasNo"));
  }

  static async invokeNativeFeature(actor, actionId) {

    const feature = this.#feature(actor, actionId);
    if (!feature) throw new Error(t("CB.RuntimeFeature.TheSourceNativeFeatureCouldNot"));
    const activityNames = {
      "war-bond": "Bond with Weapon",
      "primal-companion": "Summon Companion",
      "star-map": "Create Star Chart"
    };
    const targetName = activityNames[actionId] ?? null;
    if (targetName) {
      const activities = feature.system?.activities;
      const target = activities?.getName?.(targetName)
        ?? [...(activities?.values?.() ?? [])].find(activity => String(activity.name ?? "") === targetName)
        ?? Object.values(activities ?? {}).find(activity => String(activity.name ?? "") === targetName);
      if (!target?.use) throw new Error(t("CB.RuntimeFeature.TheSourceNativeActivityCouldNot", { targetName, featureName: feature.name }));
      return target.use({});
    }
    return feature.use({ chooseActivity: true });
  }

  static restLifecycleRequired(actor, restType) {
    if (restType !== "long") return false;
    const cosmic = this.#feature(actor, "cosmic-omen");
    const portent = this.#feature(actor, "portent");
    const resourceful = this.#feature(actor, "resourceful");
    const needsHeroicInspiration = Boolean(resourceful && actor.system?.attributes?.inspiration !== true);
    return Boolean(runeContext(actor)?.bonds.length || cosmic?.getFlag(MODULE_ID, "activeCosmicOmen")
      || portent?.getFlag(MODULE_ID, "portentResults")
      || needsHeroicInspiration);
  }

  static async applyRestLifecycle(actor, restType, operations = [], transactionId = null) {
    if (restType !== "long") return [];
    const staged = new Set((operations ?? []).map(operation => operation.actionId));
    if (!staged.has("runeforging")) await bloodRuneRest(actor);
    const results = [];
    const rows = [
      { actionId: "cosmic-omen", identifier: "cosmic-omen", flag: "activeCosmicOmen", badgeKind: "runtime-cosmic-omen" },
      { actionId: "portent", identifier: "portent", flag: "portentResults", badgeKind: "runtime-portent" }
    ];
    for (const row of rows) {
      const feature = this.#feature(actor, row.identifier);
      if (!feature || staged.has(row.actionId)) continue;
      const hadState = Boolean(feature.getFlag(MODULE_ID, row.flag));
      if (!hadState) continue;
      await feature.unsetFlag(MODULE_ID, row.flag);
      await this.#removeRuntimeBadge(feature, row.badgeKind);
      results.push({
        changed: true,
        lifecycle: "expired-at-long-rest",
        actionId: row.actionId,
        featureItemId: feature.id,
        transactionId
      });
    }

    const resourceful = this.#feature(actor, "resourceful");
    if (resourceful && actor.system?.attributes?.inspiration !== true) {
      await actor.update({ "system.attributes.inspiration": true }, {
        characterBuilderRuntimeManagement: true,
        characterBuilderResourceful: true
      });
      results.push({
        changed: true,
        lifecycle: "resourceful-heroic-inspiration",
        actionId: "resourceful",
        featureItemId: resourceful.id,
        transactionId
      });
    }
    return results;
  }

  static async validateOperation(actor, registry, actionId, payload = {}, session = null) {
    if (actionId === "portent" && !this.managesPortent()) throw new Error(t("CB.RuntimeFeature.PortentIsDelegatedToDASOr"));
    if (actionId === "runeforging") return validateRuneWeapon(actor, payload);
    if (RestDecisionAssistanceService.isManagedAction(actionId)) {
      return RestDecisionAssistanceService.validateOperation(actor, actionId, payload, session);
    }
    if (LongRestSpellPreparationService.isActionId(actionId)) {
      return LongRestSpellPreparationService.validateOperation(actor, actionId, payload);
    }
    if (actionId === HighElfCantripService.actionId) {
      return HighElfCantripService.validate(actor, registry, payload);
    }
    switch (actionId) {
      case "fiendish-resilience": {
        const feature = this.#feature(actor, "fiendish-resilience");
        const context = this.#fiendishResilienceContext(feature, payload);
        if (!context.options.some(option => option.id === payload?.effectId)) {
          throw new Error(t("CB.RuntimeFeature.ChooseAValidFiendishResilienceDamage"));
        }
        return true;
      }
      case "pact-of-the-tome": {
        const cls = this.#class(actor, "warlock");
        const context = await PactOfTheTomeService.buildContext(actor, registry, {
          mode: "maintenance",
          selectedCantrips: payload.selectedCantrips ?? [],
          selectedRituals: payload.selectedRituals ?? [],
          classItem: cls
        });
        PactOfTheTomeService.validateSelection(
          context,
          payload.selectedCantrips ?? [],
          payload.selectedRituals ?? []
        );
        return true;
      }
      case "memorize-spell":
        MemorizeSpellService.validate(actor, payload);
        return true;
      case "scribe-spell": {
        const settings = this.#settings();
        if (settings.allowSpellScrollScribing === false) throw new Error(t("CB.RuntimeFeature.SpellScrollScribingIsDisabledBy"));
        const sourceItem = actor.items.get(payload?.sourceItemId);
        if (!sourceItem || Number(sourceItem.system?.quantity ?? 1) < 1) throw new Error(t("CB.RuntimeFeature.TheSelectedSpellScrollIsNo"));
        const candidate = (await this.#scribeSources(actor, registry)).find(row =>
          row.sourceItemId === sourceItem.id && row.spellUuid === payload?.spellUuid
        );
        if (!candidate) throw new Error(t("CB.RuntimeFeature.ThatSpellScrollIsNoLonger"));
        const effectiveCostGp = settings.chargeWizardScribingCosts === false ? 0 : Number(candidate.costGp ?? 0);
        if (this.#currencyCp(actor) < effectiveCostGp * 100) throw new Error(t("CB.Common.NotEnoughCurrencyToPayGP", { effectiveCostGp }));
        return true;
      }
      default:
        return true;
    }
  }

  static async applyOperation(actor, registry, actionId, payload, transactionId, session = null) {
    if (actionId === "portent" && !this.managesPortent()) throw new Error(t("CB.RuntimeFeature.PortentIsDelegatedToDASOr"));
    if (RestDecisionAssistanceService.isRecoveryAction(actionId)) {
      return RestDecisionAssistanceService.applyPreparedRecovery(actor, actionId, payload, transactionId, session);
    }
    if (RestDecisionAssistanceService.isPostRestAction(actionId)) {
      return RestDecisionAssistanceService.applyPostRestNative(actor, actionId, transactionId);
    }
    if (LongRestSpellPreparationService.isActionId(actionId)) {
      return LongRestSpellPreparationService.applyOperation(actor, actionId, payload, transactionId);
    }
    switch (actionId) {
      case "runeforging": return inscribeWeapon(actor, payload);
      case "weapon-mastery": return this.#applyMastery(actor, registry, payload);
      case "aspect-of-the-wilds":
      case "fiendish-resilience": return this.#applyEffectChoice(actor, actionId, payload, transactionId);
      case "memorize-spell": return MemorizeSpellService.apply(actor, payload, transactionId);
      case "hunters-prey":
      case "defensive-tactics": return this.#applyActivityChoice(actor, actionId, payload, transactionId);
      case "change-land": return this.#applyLand(actor, registry, payload, transactionId);
      case "replace-wild-shape-form": return this.#applyWildShapeForm(actor, payload, transactionId);
      case "pact-of-the-tome": {
        const result = await PactOfTheTomeService.apply(actor, registry, {
          mode: "maintenance",
          selectedCantrips: payload.selectedCantrips ?? [],
          selectedRituals: payload.selectedRituals ?? [],
          transactionId,
          characterLevel: this.#actorLevel(actor),
          classLevel: Number(this.#class(actor, "warlock")?.system?.levels ?? 0),
          classItem: this.#class(actor, "warlock")
        });
        await this.#reconcilePactOfTheTomeBadge(actor, transactionId);
        return result;
      }
      case "replace-wizard-cantrip": return this.#applyCantripReplacement(actor, registry, payload, transactionId);
      case "replace-high-elf-cantrip": return HighElfCantripService.apply(actor, registry, payload, transactionId);
      case "spell-mastery": return this.#applySpellMastery(actor, payload, transactionId);
      case "cosmic-omen": return this.#applyRollState(actor, "cosmic-omen", payload, transactionId);
      case "portent": return this.#applyRollState(actor, "portent", payload, transactionId);
      case "scribe-spell": return this.#applyScribeSpell(actor, registry, payload, transactionId);
      default: throw new Error(t("CB.RuntimeFeature.UnsupportedCharacterKeeperAction", { actionId }));
    }
  }

  static async externalScribeContext(actor, registry) {
    return this.#scribeContext(actor, registry, null);
  }

  static async applyExternalScribe(actor, registry, payload, transactionId) {
    return this.#applyScribeSpell(actor, registry, payload, transactionId);
  }

  static #feature(actor, identifier) {
    return actor?.items?.find(item => item.type === "feat" && String(item.system?.identifier ?? "") === identifier) ?? null;
  }

  static #classFeature(actor, featureIdentifier, classIdentifier) {
    const cls = this.#class(actor, classIdentifier);
    const candidates = actor?.items?.filter(item => item.type === "feat"
      && String(item.system?.identifier ?? "") === featureIdentifier) ?? [];
    if (!candidates.length) return null;
    if (!cls) return candidates.length === 1 ? candidates[0] : null;
    return candidates.find(item => {
      const root = String(item.getFlag("dnd5e", "advancementRoot")
        ?? item.getFlag("dnd5e", "advancementOrigin") ?? "");
      return root.split(".")[0] === cls.id;
    }) ?? candidates.find(item => String(item.system?.requirements ?? "").toLowerCase().includes(classIdentifier))
      ?? (candidates.length === 1 ? candidates[0] : null);
  }

  static #class(actor, identifier) {
    return actor?.items?.find(item => item.type === "class" && String(item.system?.identifier ?? "") === identifier) ?? null;
  }

  static #actorLevel(actor) {
    return actor.items.filter(item => item.type === "class").reduce((sum, item) => sum + Number(item.system?.levels ?? 0), 0);
  }

  static #masteryClasses(actor) {
    return weaponMasteryChoices(actor).flatMap(group => {
      const currentCount = new Set(group.rows.flatMap(row => [...row.value.chosen])).size;
      const rule = this.#weaponMasteryRule(group.cls, currentCount);
      return rule ? [{ ...group, rule }] : [];
    });
  }

  static #weaponMasteryRule(cls, currentCount) {
    const identifier = String(cls?.system?.identifier ?? "");
    const rules = {
      barbarian: { maxChanges: 1, meleeOnly: true, requiresProficiency: false },
      fighter: { maxChanges: 1, meleeOnly: false, requiresProficiency: false },
      paladin: { maxChanges: currentCount, meleeOnly: false, requiresProficiency: true },
      ranger: { maxChanges: currentCount, meleeOnly: false, requiresProficiency: true },
      rogue: { maxChanges: currentCount, meleeOnly: false, requiresProficiency: true }
    };
    const rule = rules[identifier];
    if (!rule || currentCount < 1) return null;
    return { ...rule, identifier, maxChanges: Math.max(1, Math.min(currentCount, Number(rule.maxChanges ?? 1))) };
  }

  static #actorHasWeaponProficiency(actor, option) {
    const type = String(option.system?.type?.value ?? "");
    const category = type.startsWith("simple") ? "sim" : type.startsWith("martial") ? "mar" : null;
    const baseItem = String(option.system?.type?.baseItem || option.identifier || "");
    const values = actor.system?.traits?.weaponProf?.value ?? [];
    const has = value => values?.has ? values.has(value) : Array.from(values ?? []).includes(value);
    return Boolean((category && has(category)) || (baseItem && has(baseItem)));
  }

  static #weaponAllowedForMastery(actor, rule, option) {
    const type = String(option.system?.type?.value ?? "");
    if (!["simpleM", "simpleR", "martialM", "martialR"].includes(type)) return false;
    if (rule.meleeOnly && !["simpleM", "martialM"].includes(type)) return false;
    if (rule.requiresProficiency && !this.#actorHasWeaponProficiency(actor, option)) return false;
    return Boolean(option.system?.type?.baseItem || option.identifier);
  }

  static #weaponCandidates(registry) {
    const candidates = registry.optionsByType("weapon", option => ["simpleM", "simpleR", "martialM", "martialR"].includes(option.system?.type?.value) && (option.system?.type?.baseItem || option.identifier)).flatMap(group => group.items)
      .map(option => {
        const baseItem = option.system?.type?.baseItem || option.identifier;
        const masteryId = String(option.system?.mastery ?? "");
        const masteryLabel = this.#weaponMasteryLabel(masteryId);
        return {
          ...option,
          baseItem,
          category: String(option.system?.type?.value ?? "").startsWith("simple") ? "sim" : "mar",
          masteryId,
          masteryLabel,
          displayLabel: masteryLabel ? `${option.name} — ${masteryLabel}` : option.name
        };
      });
    const unique = new Map();
    for (const option of candidates) if (!unique.has(option.baseItem)) unique.set(option.baseItem, option);
    return [...unique.values()].sort((a, b) =>
      Number(a.sourceRank ?? 999) - Number(b.sourceRank ?? 999)
      || a.name.localeCompare(b.name, game.i18n.lang)
    );
  }

  static async #masteryContext(actor, registry, operation) {
    const classRows = this.#masteryClasses(actor);
    const currentAll = new Set([...(actor.system?.traits?.weaponProf?.mastery?.value ?? [])].map(weaponMasteryBaseItem));
    const candidates = this.#weaponCandidates(registry);
    const candidateByBase = new Map(candidates.map(option => [String(option.baseItem), option]));
    const savedChanges = operation?.changes ?? [];
    return classRows.map(({ cls, rows, rule }) => {
      const currentChoices = rows.flatMap(row => (row.value?.chosen ?? []).map(key => {
        const baseItem = weaponMasteryBaseItem(key);
        const option = candidateByBase.get(baseItem);
        return {
          key,
          advancementId: row.id,
          baseItem,
          name: option?.name ?? weaponMasteryLabel(key),
          masteryLabel: option?.masteryLabel ?? "",
          label: option?.displayLabel ?? weaponMasteryLabel(key),
          sourceId: option?.sourceId ?? "current",
          sourceLabel: option?.sourceLabel ?? t("CB.RuntimeFeature.CurrentChoices"),
          sourceRank: option?.sourceRank ?? 999
        };
      }));
      const saved = savedChanges.filter(change => change.classItemId === cls.id).slice(0, rule.maxChanges);
      const changeSlots = Array.from({ length: rule.maxChanges }, (_unused, index) => ({
        index,
        selectedOldKey: saved[index]?.oldKey ?? "",
        selectedNewKey: saved[index]?.newKey ?? ""
      }));
      const options = candidates.filter(option => this.#weaponAllowedForMastery(actor, rule, option)).map(option => ({
        ...option,
        masteryKey: `weapon:${option.category}:${option.baseItem}`,
        disabled: currentAll.has(option.baseItem)
      }));
      return {
        classItemId: cls.id,
        classIdentifier: rule.identifier,
        className: cls.name,
        classLevel: Number(cls.system?.levels ?? 0),
        currentChoices,
        currentChoiceGroups: this.#groupMasteryOptions(currentChoices),
        currentCount: currentChoices.length,
        maxChanges: rule.maxChanges,
        oneChange: rule.maxChanges === 1,
        changeSlots,
        options,
        optionGroups: this.#groupMasteryOptions(options)
      };
    });
  }

  static #groupMasteryOptions(options) {
    const groups = new Map();
    for (const option of options ?? []) {
      const id = String(option.sourceId ?? "current");
      const group = groups.get(id) ?? {
        id,
        label: option.sourceLabel ?? t("CB.RuntimeFeature.CurrentChoices"),
        rank: Number(option.sourceRank ?? 999),
        items: []
      };
      group.items.push({ ...option, img: traitPicture(option.masteryKey ?? option.key) });
      groups.set(id, group);
    }
    return [...groups.values()]
      .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, game.i18n.lang))
      .map(group => ({
        ...group,
        items: group.items.sort((a, b) => String(a.name ?? a.label).localeCompare(String(b.name ?? b.label), game.i18n.lang))
      }));
  }

  static #effectChoiceContext(feature, operation) {
    if (!feature) return { options: [], selected: "" };
    const featureSummary = this.#itemSummary(feature);
    const options = feature.effects.map(effect => {
      const change = effect.system?.changes?.find(row => ["system.traits.dr.value", "attributes.senses.darkvision", "system.attributes.movement.speed"].includes(row.key));
      const label = String(effect.name ?? "").replace(/^.*?:\s*/, "").replace(/^Aspect of the\s+/i, "");
      return {
        id: effect.id,
        label,
        img: effect.img ?? feature.img,
        active: !effect.disabled,
        value: change?.value ?? label.toLowerCase(),
        referenceUuid: featureSummary?.referenceUuid ?? featureSummary?.uuid ?? null
      };
    });
    return {
      feature: featureSummary,
      current: options.find(option => option.active)?.label ?? t("CB.Common.None"),
      selected: operation?.effectId ?? options.find(option => option.active)?.id ?? "",
      options
    };
  }

  static #fiendishResilienceContext(feature, operation) {
    if (!feature) return { feature: null, current: t("CB.Common.None"), selected: "", options: [], damageTypes: 0 };
    const featureSummary = this.#itemSummary(feature);
    const options = [...(feature.effects ?? [])].map(effect => {
      const change = effect.system?.changes?.find(row => row.key === "system.traits.dr.value");
      if (!change) return null;
      const value = String(change.value ?? "").trim().toLowerCase();
      if (!value || value === "force") return null;
      const label = String(effect.name ?? value).replace(/^.*?:\s*/, "");
      return {
        id: effect.id,
        label,
        img: effect.img ?? feature.img,
        active: !effect.disabled,
        value,
        referenceUuid: featureSummary?.referenceUuid ?? featureSummary?.uuid ?? null
      };
    }).filter(Boolean).sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
    const current = options.find(option => option.active);
    const requested = operation?.effectId;
    const selected = options.some(option => option.id === requested) ? requested : current?.id ?? "";
    return {
      feature: featureSummary,
      current: current?.label ?? t("CB.Common.None"),
      selected,
      options,
      damageTypes: options.length
    };
  }

  static #activityChoiceContext(feature, operation) {
    if (!feature) return { options: [], selected: "", current: "" };
    const featureSummary = this.#itemSummary(feature);
    const definitions = feature.system?.identifier === "hunters-prey"
      ? [
          { value: "colossus-slayer", label: "Colossus Slayer" },
          { value: "horde-breaker", label: "Horde Breaker" }
        ]
      : feature.system?.identifier === "defensive-tactics"
        ? [
            { value: "escape-the-horde", label: "Escape the Horde" },
            { value: "multiattack-defense", label: "Multiattack Defense" }
          ]
        : [];
    const activities = feature.system?.activities?.values ? [...feature.system.activities.values()] : Object.values(feature.system?.activities ?? {});
    const byLabel = new Map(activities.map(activity => [String(activity.name ?? "").toLowerCase(), activity]));
    const options = definitions.map(definition => {
      const activity = byLabel.get(definition.label.toLowerCase());
      return {
        ...definition,
        id: activity?.id ?? activity?._id ?? null,
        img: activity?.img || feature.img,
        referenceUuid: featureSummary?.referenceUuid ?? featureSummary?.uuid ?? null
      };
    });
    const current = feature.getFlag(MODULE_ID, "managedFeatureChoice") ?? {};
    return {
      feature: featureSummary,
      current: current.value ?? "",
      currentLabel: current.label ?? options.find(option => option.value === current.value)?.label ?? t("CB.RuntimeFeature.NotRecorded"),
      selected: operation?.value ?? operation?.label ?? current.value ?? "",
      options
    };
  }

  static async #landContext(actor, registry, operation) {
    const landState = this.landState(actor);
    const { feature, land: current } = landState;
    const selected = operation?.land ?? current;
    const druidLevel = Number(this.#class(actor, "druid")?.system?.levels ?? 0);
    const lands = [];
    for (const [id, name] of Object.entries(LAND_LABELS)) {
      const label = badgeText(name);
      const spellGroups = [];
      const levels = landState.choiceId
        ? await this.nativeLandSpellGroups(registry, landState, id)
        : Object.entries(LAND_SPELLS[id]).map(([level, identifiers]) => ({
          level: Number(level), spells: identifiers.map(identifier => registry.preferredOption("spell", identifier))
            .filter(Boolean).map(option => {
              const level = Number(option.system?.level ?? 0);
              return { ...option, level, levelLabel: level ? t("CB.Common.Level", { level }) : t("CB.Common.Cantrip") };
            })
        }));
      for (const { level, spells } of levels) {
        spells.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, game.i18n.lang));
        const bySpellLevel = new Map();
        for (const spell of spells) {
          const rows = bySpellLevel.get(spell.level) ?? [];
          rows.push(spell);
          bySpellLevel.set(spell.level, rows);
        }
        const spellCircles = [...bySpellLevel.entries()]
          .sort(([a], [b]) => a - b)
          .map(([spellLevel, rows]) => ({
            spellLevel,
            label: spellLevel === 0 ? t("CB.Common.Cantrip") : t("CB.RuntimeFeature.SpellLevel", { spellLevel }),
            isCantrip: spellLevel === 0,
            spells: rows
          }));
        spellGroups.push({
          druidLevel: Number(level),
          unlocked: druidLevel >= Number(level),
          spells,
          spellCircles,
          splitBySpellLevel: Number(level) === 3 && spellCircles.length > 1
        });
      }
      lands.push({ id, label, resistance: this.#humanize(LAND_RESISTANCES[id]), selected: id === selected, current: id === current, spellGroups });
    }
    return {
      feature: this.#itemSummary(feature),
      current,
      currentLabel: LAND_LABELS[current] ? badgeText(LAND_LABELS[current]) : t("CB.RuntimeFeature.NotRecorded"),
      selected,
      lands: lands.map(land => ({
        ...land,
        img: feature?.img ?? "icons/svg/leaf.svg",
        referenceUuid: this.#itemReferenceUuid(feature)
      })),
      druidLevel
    };
  }

  static async #wildShapeContext(actor, operation) {
    const feature = this.#feature(actor, "wild-shape");
    const current = foundry.utils.deepClone(feature?.getFlag(MODULE_ID, "knownWildShapeForms") ?? []);
    const druidLevel = Number(this.#class(actor, "druid")?.system?.levels ?? 0);
    const limits = this.#wildShapeLimits(actor, druidLevel);
    const { maxCr, flyAllowed } = limits;
    const beasts = await this.wildShapeBeastOptions(limits);
    const replacingId = operation?.oldUuid ?? "";
    const otherForms = current.filter(row => row.uuid !== replacingId);
    const existingUuids = new Set(otherForms.map(row => row.uuid).filter(Boolean));
    const existingKeys = new Set(otherForms.map(row => this.#wildShapeKey(row)).filter(Boolean));
    return {
      current: WildShapePresentationService.rows(current),
      replacingId,
      selectedUuid: operation?.newUuid ?? "",
      maxCrLabel: this.#crLabel(maxCr),
      flyAllowed,
      options: beasts.map(option => ({
        ...option,
        disabled: existingUuids.has(option.uuid) || existingKeys.has(this.#wildShapeKey(option))
      }))
    };
  }

  static async #replaceCantripContext(actor, registry, operation) {
    const current = this.#normalClassSpells(actor, "wizard", { level: 0 }).map(item => {
      const dependent = this.#cantripDependencyReason(actor, item);
      return {
        id: item.id, name: item.name, img: item.img, identifier: item.system?.identifier,
        uuid: item.uuid,
        sourceUuid: this.#itemReferenceUuid(item),
        disabled: Boolean(dependent), disabledReason: dependent
      };
    });
    const pool = (await this.#classSpellPool("wizard", registry, actor)).filter(option => Number(option.system?.level ?? 0) === 0);
    const owned = new Set(actor.items.filter(item => item.type === "spell").map(item => item.system?.identifier));
    const oldId = operation?.oldItemId ?? "";
    const oldIdentifier = current.find(row => row.id === oldId)?.identifier;
    return {
      current,
      oldItemId: oldId,
      newUuid: operation?.newUuid ?? "",
      options: pool.map(option => ({ ...option, levelLabel: t("CB.Common.Cantrip"), disabled: owned.has(option.identifier) && option.identifier !== oldIdentifier }))
    };
  }

  static #spellMasteryContext(actor, operation) {
    const feature = this.#feature(actor, "spell-mastery");
    const current = this.#spellMasterySpells(actor).map(item => ({
      id: item.id,
      name: item.name,
      img: item.img,
      level: Number(item.system?.level ?? 0),
      uuid: item.uuid,
      referenceUuid: this.#itemReferenceUuid(item)
    }));
    const oldId = operation?.oldItemId ?? "";
    const old = current.find(row => row.id === oldId);
    const candidates = this.#normalClassSpells(actor, "wizard")
      .filter(item => [1, 2].includes(Number(item.system?.level ?? 0)))
      .filter(item => this.#isActionSpell(item))
      .filter(item => !current.some(row => row.id === item.id) || item.id === oldId)
      .filter(item => !old || Number(item.system?.level ?? 0) === old.level)
      .map(item => ({
        id: item.id,
        name: item.name,
        img: item.img,
        level: Number(item.system?.level ?? 0),
        levelLabel: t("CB.Common.Level", { level: item.system.level }),
        uuid: item.uuid,
        referenceUuid: this.#itemReferenceUuid(item)
      }));
    return { feature: this.#itemSummary(feature), current, oldItemId: oldId, newItemId: operation?.newItemId ?? "", candidates };
  }

  static #cosmicOmenContext(actor, session) {
    const locked = session?.rollLocks?.["cosmic-omen"] ?? null;
    const feature = this.#feature(actor, "cosmic-omen");
    const active = feature?.getFlag(MODULE_ID, "activeCosmicOmen") ?? null;
    // The omen is stored in English for everyone. Only this copy, for the screen, is translated.
    const shown = roll => roll && { ...roll, omen: badgeText(roll.omen) };
    return { feature: this.#itemSummary(feature), locked: shown(locked), active: shown(active), count: 1, formula: "1d6" };
  }

  static #portentContext(actor, session) {
    const locked = session?.rollLocks?.portent ?? null;
    const feature = this.#feature(actor, "portent");
    const active = feature?.getFlag(MODULE_ID, "portentResults") ?? null;
    const count = this.#feature(actor, "greater-portent") ? 3 : 2;
    return { feature: this.#itemSummary(feature), locked, active, count, formula: `${count} × 1d20` };
  }

  static async #scribeContext(actor, registry, operation) {
    const settings = this.#settings();
    const enabled = settings.allowSpellScrollScribing !== false;
    const rawSources = enabled ? await this.#scribeSources(actor, registry) : [];
    const chargeCosts = settings.chargeWizardScribingCosts !== false;
    const requireArcanaCheck = settings.requireArcanaCheckForSpellScrollScribing !== false;
    const chargeOnFailedCheck = settings.chargeScribingCostOnFailedCheck !== false;
    const availableCp = this.#currencyCp(actor);
    const arcanaBonus = this.#arcanaBonus(actor);
    const sources = rawSources.map(row => {
      const rulesCostGp = Number(row.costGp ?? 0);
      const effectiveCostGp = chargeCosts ? rulesCostGp : 0;
      const remainingCp = availableCp - (effectiveCostGp * 100);
      return {
        ...row,
        rulesCostGp,
        effectiveCostGp,
        displayCostGp: effectiveCostGp,
        costLabel: chargeCosts ? t("CB.Common.CoinGP", { amount: effectiveCostGp }) : t("CB.RuntimeFeature.0GPRulesCostGPWaived", { rulesCostGp }),
        affordable: remainingCp >= 0,
        availableGpLabel: this.#formatGpFromCp(availableCp),
        remainingGpLabel: remainingCp >= 0 ? this.#formatGpFromCp(remainingCp) : t("CB.RuntimeFeature.InsufficientCurrency"),
        requireArcanaCheck,
        arcanaBonus,
        arcanaBonusLabel: arcanaBonus >= 0 ? `+${arcanaBonus}` : String(arcanaBonus),
        chargeOnFailedCheck,
        failureCostLabel: !requireArcanaCheck
          ? t("CB.RuntimeFeature.NoFailureIsPossible")
          : !chargeCosts
            ? t("CB.RuntimeFeature.NoGPIsChargedBecauseScribing")
            : chargeOnFailedCheck
              ? t("CB.RuntimeFeature.GPIsChargedOnFailure", { effectiveCostGp })
              : t("CB.RuntimeFeature.CurrencyIsPreservedOnFailure")
      };
    });
    const selected = sources.find(row => row.sourceItemId === operation?.sourceItemId
      && (!operation?.spellUuid || row.spellUuid === operation.spellUuid)) ?? null;
    return {
      enabled,
      sources,
      selectedSourceItemId: operation?.sourceItemId ?? "",
      selected,
      chargeCosts,
      requireArcanaCheck,
      chargeOnFailedCheck,
      rulesCostGp: Number(selected?.rulesCostGp ?? 0),
      effectiveCostGp: Number(selected?.effectiveCostGp ?? 0),
      timeHours: Number(selected?.timeHours ?? 0),
      availableGpLabel: this.#formatGpFromCp(availableCp),
      remainingGpLabel: selected?.remainingGpLabel ?? this.#formatGpFromCp(availableCp),
      arcanaBonus,
      arcanaBonusLabel: arcanaBonus >= 0 ? `+${arcanaBonus}` : String(arcanaBonus),
      affordable: selected?.affordable ?? true,
      icon: this.#comprehendLanguagesIcon(registry),
      emptyMessage: enabled
        ? (sources.length ? "" : await this.#scribeEmptyMessage(actor, registry))
        : t("CB.RuntimeFeature.SpellScrollScribingIsDisabledBy")
    };
  }

  static async #applyMastery(actor, registry, payload) {
    const requested = (payload?.changes ?? []).filter(change => change.oldKey && change.newKey && change.oldKey !== change.newKey);
    if (!requested.length) return { changed: false };

    const classRows = new Map(this.#masteryClasses(actor).map(row => [row.cls.id, row]));
    const candidates = this.#weaponCandidates(registry);
    const candidateByBase = new Map(candidates.map(option => [String(option.baseItem), option]));
    const grouped = new Map();
    for (const change of requested) {
      const rows = grouped.get(change.classItemId) ?? [];
      rows.push(change);
      grouped.set(change.classItemId, rows);
    }

    for (const [classItemId, changes] of grouped) {
      const classRow = classRows.get(classItemId);
      if (!classRow) throw new Error(t("CB.RuntimeFeature.TheClassThatOwnsThisWeapon"));
      if (changes.length > classRow.rule.maxChanges) {
        throw new Error(tn("CB.RuntimeFeature.MasteryChangeLimit", classRow.rule.maxChanges, { className: classRow.cls.name, count: classRow.rule.maxChanges }));
      }
      if (new Set(changes.map(change => change.oldKey)).size !== changes.length) {
        throw new Error(t("CB.RuntimeFeature.CannotReplaceTheSameWeaponMastery", { clsName: classRow.cls.name }));
      }
      if (new Set(changes.map(change => change.newKey)).size !== changes.length) {
        throw new Error(t("CB.RuntimeFeature.CannotChooseTheSameReplacementWeapon", { clsName: classRow.cls.name }));
      }
      for (const change of changes) {
        const baseItem = weaponMasteryBaseItem(change.newKey);
        const option = candidateByBase.get(baseItem);
        if (!option || !this.#weaponAllowedForMastery(actor, classRow.rule, option)) {
          throw new Error(t("CB.RuntimeFeature.IsNotAnEligibleWeaponMastery", { displayLabel: option?.displayLabel ?? weaponMasteryLabel(change.newKey), clsName: classRow.cls.name }));
        }
        const expected = `weapon:${option.category}:${option.baseItem}`;
        if (change.newKey !== expected) throw new Error(t("CB.RuntimeFeature.TheSelectedWeaponMasteryKeyDoes"));
      }
    }

    const updates = new Map();
    const projected = [];
    for (const { cls, rows, owners } of classRows.values()) {
      const changes = grouped.get(cls.id) ?? [];
      const replacements = new Map(changes.map(change => [change.oldKey, change.newKey]));
      const found = new Set();
      for (const row of rows) {
        const active = [...row.value.chosen];
        projected.push(...active.map(key => {
          if (replacements.has(key)) found.add(key);
          const selected = replacements.get(key) ?? key;
          return weaponMasteryBaseItem(selected) ?? selected;
        }));
      }
      for (const change of changes) {
        if (!found.has(change.oldKey)) throw new Error(t("CB.RuntimeFeature.NoLongerOwnsMastery", { clsName: cls.name, oldKey: weaponMasteryLabel(change.oldKey) }));
      }

      // Also update a stale mirrored choice, so replacing the active choice
      // cannot cause a legacy copy of the old selection to reappear.
      if (!found.size) continue;
      const replacementsByWeapon = new Map(changes.map(change => [weaponMasteryBaseItem(change.oldKey), change.newKey]));
      if (replacementsByWeapon.has(null)) throw new Error(t("CB.RuntimeFeature.ASelectedWeaponMasteryCouldNot"));
      for (const owner of owners) {
        const records = readAdvancementRecords(owner);
        let changed = false;
        for (const [id, record] of Object.entries(records)) {
          if (record.type !== "Trait" || record.configuration?.mode !== "mastery") continue;
          const chosen = [...(record.value?.chosen ?? [])]
            .map(key => replacementsByWeapon.get(weaponMasteryBaseItem(key)) ?? key);
          if (!chosen.some((key, index) => key !== record.value.chosen[index])) continue;
          records[id] = { ...record, value: { ...record.value, chosen } };
          changed = true;
        }
        if (changed) updates.set(owner, records);
      }
    }
    if (new Set(projected).size !== projected.length) {
      throw optionError(t("CB.RuntimeFeature.TheSameWeaponCannotBeSelected"));
    }
    for (const [owner, records] of updates) {
      await writeAdvancementRecords(owner, records, { characterBuilderRuntimeManagement: true });
    }
    const currentRepresented = new Set(projected.map(weaponMasteryBaseItem).filter(Boolean));
    const removedWeapons = new Set(requested.map(change => weaponMasteryBaseItem(change.oldKey)));
    const existing = new Set([...(actor.system?.traits?.weaponProf?.mastery?.value ?? [])].filter(key => {
      const base = weaponMasteryBaseItem(key);
      return !removedWeapons.has(base) && (!currentRepresented.has(base) || key === base);
    }));
    for (const value of currentRepresented) existing.add(value);
    await actor.update({ "system.traits.weaponProf.mastery.value": [...existing] }, { characterBuilderRuntimeManagement: true });
    await AdvancementChoiceAnnotationService.refreshWeaponMastery(actor);
    return { changed: true, changes: requested };
  }

  static async #applyEffectChoice(actor, identifier, payload, transactionId) {
    const feature = this.#feature(actor, identifier);
    if (!feature) throw new Error(t("CB.RuntimeFeature.TheFeatureIsNoLongerPresent"));
    const effectId = payload?.effectId;
    if (!feature.effects.get(effectId)) throw new Error(t("CB.RuntimeFeature.ChooseAValidFeatureOption"));
    const updates = feature.effects.map(effect => ({ _id: effect.id, disabled: effect.id !== effectId }));
    await feature.updateEmbeddedDocuments("ActiveEffect", updates, { characterBuilderRuntimeManagement: true });
    const selected = feature.effects.get(effectId)?.name?.replace(/^.*?:\s*/, "").replace(/^Aspect of the\s+/i, "") ?? t("CB.Common.Selected");
    await feature.setFlag(MODULE_ID, "managedFeatureChoice", {
      label: selected, transactionId, classIdentifier: identifier === "aspect-of-the-wilds" ? "barbarian" : "warlock",
      changedAt: Date.now(), changedBy: game.user.id, context: "restManagement"
    });
    await this.#setRuntimeBadge(feature, `runtime-${identifier}`, feature.name, [selected], "fa-solid fa-list-check", transactionId);
    return { changed: true, selected };
  }

  static async #applyActivityChoice(actor, identifier, payload, transactionId) {
    const feature = this.#feature(actor, identifier);
    if (!feature) throw new Error(t("CB.RuntimeFeature.TheFeatureIsNoLongerPresent"));
    const context = this.#activityChoiceContext(feature, payload);
    const selected = context.options.find(row => row.value === payload?.value || row.label === payload?.label);
    if (!selected) throw new Error(t("CB.RuntimeFeature.ChooseAValidFeatureOption"));
    const classItem = this.#class(actor, "ranger");
    await feature.setFlag(MODULE_ID, "managedFeatureChoice", {
      value: selected.value, label: selected.label, transactionId, classIdentifier: "ranger", classItemId: classItem?.id ?? null,
      acquiredAtCharacterLevel: this.#actorLevel(actor), acquiredAtClassLevel: Number(classItem?.system?.levels ?? 0),
      changedAt: Date.now(), changedBy: game.user.id, context: "restManagement"
    });
    await this.#setRuntimeBadge(feature, `runtime-${identifier}`, feature.name, [selected.label], "fa-solid fa-list-check", transactionId);
    return { changed: true, selected: selected.value, label: selected.label };
  }

  static landState(actor) {
    const feature = this.#feature(actor, "circle-of-the-land-spells");
    const saved = feature?.getFlag(MODULE_ID, "circleLand");
    const choice = Object.entries(readAdvancementRecords(feature)).find(([, row]) =>
      ManagedAdvancementRegistry.descriptor(row, {
        owner: feature, classIdentifier: "druid", workflow: "levelUp"
      })?.handler === "circle-land");
    const choiceId = choice?.[0];
    const row = choice?.[1];
    const ids = Object.keys(row?.value?.added?.["3"] ?? {});
    const origin = `${feature?.id}.${choiceId}`;
    const landItems = choice ? actor.items.filter(item => item.type === "feat"
      && (ids.includes(item.id) || item.getFlag("dnd5e", "advancementOrigin") === origin)) : [];
    const nativeLand = landItems.length === 1 ? landItems[0].system.identifier?.replace(/-land$/, "") : "";
    const recorded = ids.length === 1 ? landItems.find(item => item.id === ids[0]
      && item.getFlag("dnd5e", "advancementOrigin") === origin) : null;
    const recordedLand = recorded?.system.identifier?.replace(/-land$/, "");
    const savedLand = saved?.id || saved?.land;
    const land = LAND_LABELS[recordedLand] ? recordedLand : savedLand || nativeLand;
    const needsRepair = Boolean(choice && LAND_LABELS[land]
      && ((savedLand && savedLand !== land) || nativeLand !== land || ids.length !== 1 || ids[0] !== landItems[0]?.id
        || landItems[0]?.getFlag("dnd5e", "advancementOrigin") !== origin));
    return { feature, choiceId, row, ids, origin, landItems, nativeLand, land, needsRepair };
  }

  static async #nativeLandPlan(registry, state, land, level) {
    if (!state.choiceId) return null;
    const sources = await Promise.all(state.row.configuration.pool.map(entry => fromUuid(entry.uuid)));
    const candidates = sources.filter(item => item?.type === "feat" && item.system?.identifier === `${land}-land`);
    if (candidates.length !== 1 || !registry.isUuidAllowed(candidates[0].uuid)) {
      throw new Error(t("CB.RuntimeFeature.TheSelectedTerrainDoesNotResolve"));
    }
    const [source] = candidates;
    const data = source.toObject();
    const preserve = state.landItems.find(item => item.system.identifier === source.system.identifier
      && (item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource) === source.uuid);
    const advancement = readAdvancementRecords(source);
    const desired = [];
    for (const [grantId, grant] of Object.entries(advancement ?? {})) {
      if (grant.type !== "ItemGrant" || Number(grant.level ?? 0) > level) continue;
      for (const entry of grant.configuration?.items ?? []) {
        if (entry.optional) continue;
        const document = await fromUuid(entry.uuid);
        const option = registry.isUuidAllowed(entry.uuid)
          ? (registry.findOption(entry.uuid) ?? (document ? { uuid: document.uuid, name: document.name } : null))
          : registry.preferredOption("spell", document?.system?.identifier);
        if (document?.type !== "spell" || !option) throw new Error(t("CB.RuntimeFeature.ARequiredCircleSpellCouldNot"));
        desired.push({
          identifier: document.system.identifier, option, grantId, configuredUuid: entry.uuid,
          level: Number(grant.level ?? 0), document
        });
      }
    }
    return { data, source, preserve, advancement, desired };
  }

  static async nativeLandSpellGroups(registry, state, land) {
    const plan = await this.#nativeLandPlan(registry, state, land, Infinity);
    const levels = new Map();
    for (const { document, option, level } of plan.desired) {
      const spells = levels.get(level) ?? [];
      const spellLevel = Number(document.system.level ?? 0);
      spells.push({
        uuid: option.uuid, name: option.name, img: option.img ?? document.img,
        level: spellLevel, levelLabel: spellLevel ? t("CB.Common.Level3", { spellLevel }) : t("CB.Common.Cantrip"),
        sourceLabel: option.sourceLabel ?? option.source?.label ?? t("CB.Common.EnabledSource")
      });
      levels.set(level, spells);
    }
    return [...levels.entries()].sort(([a], [b]) => a - b).map(([level, spells]) => ({ level, spells }));
  }

  static async reconcileLand(actor, registry, land, transactionId, { force = false, context = "restManagement" } = {}) {
    return this.#applyLand(actor, registry, { land, force, context }, transactionId);
  }

  static async #applyLand(actor, registry, payload, transactionId) {
    const land = String(payload?.land ?? "");
    if (!LAND_LABELS[land]) throw new Error(t("CB.RuntimeFeature.ChooseAValidCircleOfThe"));
    const cls = this.#class(actor, "druid");
    const subclass = actor.items.find(item => item.type === "subclass" && (item.system?.identifier === "land" || item.system?.classIdentifier === "druid" && /land/i.test(item.name)));
    const feature = this.#feature(actor, "circle-of-the-land-spells");
    if (!cls || !feature) throw new Error(t("CB.RuntimeFeature.CircleOfTheLandOwnershipCould"));
    const landState = this.landState(actor);
    if (landState.land === land && !payload.force && !landState.needsRepair) {
      await this.syncLandResistance(actor, land, landState.landItems[0]);
      return { changed: false, land, reason: "unchanged" };
    }

    const level = Number(cls.system?.levels ?? 0);
    const native = await this.#nativeLandPlan(registry, landState, land, level);
    const identifiers = Object.entries(LAND_SPELLS[land])
      .filter(([minimum]) => level >= Number(minimum)).flatMap(([, rows]) => rows);
    const desired = native?.desired ?? identifiers.map(identifier => ({
      identifier, option: registry.preferredOption("spell", identifier)
    }));
    if (desired.some(row => !row.option)) throw new Error(t("CB.RuntimeFeature.OneOrMoreCircleSpellsCould"));
    const resolved = await Promise.all(desired.map(async row => ({ ...row, source: await fromUuid(row.option.uuid) })));
    if (resolved.some(row => row.source?.type !== "spell")) throw new Error(t("CB.RuntimeFeature.ARequiredCircleSpellCouldNotBe"));
    const landIds = new Set(landState.landItems.map(item => item.id));
    const isLandOwner = owner => landIds.has(owner.ownerItemId)
      || (owner.category === "circle-of-the-land-spells"
        && (owner.featureItemId === feature.id || landIds.has(owner.featureItemId)));
    const old = actor.items.filter(item => item.type === "spell" && (
      (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(isLandOwner)
      || landIds.has(item.getFlag("dnd5e", "advancementOrigin")?.split(".")[0])
      || (item.getFlag(MODULE_ID, "mergedItemGrants") ?? []).some(receipt => landIds.has(receipt.ownerItemId))
      || landState.landItems.some(landItem => Object.values(readAdvancementRecords(landItem))
        .some(grant => Object.hasOwn(grant.value?.added ?? {}, item.id)))));
    let activeLand = native?.preserve ?? null;
    if (native && !activeLand) {
      const data = native.data;
      delete data._id;
      data.flags ??= {};
      data.flags.dnd5e = { ...data.flags.dnd5e, sourceId: native.source.uuid,
        advancementOrigin: landState.origin,
        advancementRoot: feature.getFlag("dnd5e", "advancementRoot") ?? landState.origin };
      [activeLand] = await actor.createEmbeddedDocuments("Item", [data], { characterBuilderRuntimeManagement: true });
      if (!activeLand) throw new Error(t("CB.RuntimeFeature.TheSelectedLandCouldNotBe"));
    }
    const oldRecords = [];
    for (const spell of old) {
      const removedOwners = foundry.utils.deepClone((spell.getFlag(MODULE_ID, "featureSpellOwners") ?? []).filter(isLandOwner));
      const runtime = spell.getFlag(MODULE_ID, "runtimeManagementSpell");
      const dedicated = runtime?.category === "circle-of-the-land-spells"
        || String(spell.system?.sourceItem ?? "") === "subclass:land"
        || (Boolean(native) && landIds.has(spell.getFlag("dnd5e", "advancementOrigin")?.split(".")[0])
          && !this.#isNormalDruidSpellAcquisition(spell, cls));
      const origin = spell.getFlag("dnd5e", "advancementOrigin");
      const normal = this.#isNormalDruidSpellAcquisition(spell, cls);
      const updates = {};
      const dataPath = `flags.${MODULE_ID}`;
      const del = foundry.data.operators.ForcedDeletion;
      const replace = foundry.data.operators.ForcedReplacement;
      if (landIds.has(origin?.split(".")[0]) && (normal || !dedicated)) {
        updates["flags.dnd5e.advancementOrigin"] = new del();
        updates["flags.dnd5e.advancementRoot"] = new del();
        if (normal) updates["system.sourceItem"] = "class:druid";
      }
      if (landIds.has(spell.getFlag(MODULE_ID, "itemGrantInstance")?.ownerItemId)) {
        updates[`${dataPath}.itemGrantInstance`] = new del();
      }
      const receipts = spell.getFlag(MODULE_ID, "mergedItemGrants") ?? [];
      const activeReceipts = receipts.filter(receipt => !landIds.has(receipt.ownerItemId));
      if (activeReceipts.length !== receipts.length) {
        updates[`${dataPath}.mergedItemGrants`] = replace.create(activeReceipts);
      }
      const preparation = spell.getFlag(MODULE_ID, "alwaysPreparedReconciliation");
      if (preparation?.grants?.some(grant => landIds.has(grant.ownerItemId))) {
        const grants = preparation.grants.filter(grant => !landIds.has(grant.ownerItemId));
        updates[`${dataPath}.alwaysPreparedReconciliation`] = replace.create({
          ...preparation, grants, alwaysPrepared: grants.length > 0
        });
      }
      if (Object.keys(updates).length) await spell.update(updates, { characterBuilderRuntimeManagement: true });
      oldRecords.push({ spellId: spell.id, identifier: spell.system?.identifier, dedicated, removedOwners });

      const remaining = await FeatureSpellOwnershipService.removeOwner(
        spell,
        isLandOwner
      );

      // v0.9.9b and earlier could overwrite the original previousPrepared value
      // while reapplying the same Land owner on later Druid levels. During an
      // explicit Change Land transaction, never leave a normal Druid spell in
      // an invalid Always Prepared state after its Land owner is gone. Prefer a
      // recorded reconciliation snapshot; otherwise use the neutral full-list
      // state (Not Prepared) because the historical prior state is unknowable.
      if (!remaining.some(owner => owner.alwaysPrepared)
        && Number(spell.system?.level ?? 0) > 0
        && Number(spell.system?.prepared ?? 0) === 2
        && this.#isNormalDruidSpellAcquisition(spell, cls)) {
        const recordedPrevious = spell.getFlag(MODULE_ID, "alwaysPreparedReconciliation")
          ?.normalAcquisition?.previousPrepared;
        const removedPrevious = [...removedOwners].reverse()
          .find(owner => Number.isFinite(Number(owner.previousPrepared)))?.previousPrepared;
        const restore = Number.isFinite(Number(removedPrevious))
          ? Number(removedPrevious)
          : Number.isFinite(Number(recordedPrevious))
            ? Number(recordedPrevious)
            : 0;
        await spell.update({ "system.prepared": restore }, {
          characterBuilderRuntimeManagement: true,
          characterBuilderLandPreparationRestore: true
        });
      }
    }

    const activeLandSpellIds = new Set();
    const createdItemIds = [];
    const reusedItemIds = [];

    const grants = {};
    const attach = async (spell, grantId, configuredUuid, source) => {
      if (!grantId || !activeLand) return;
      (grants[grantId] ??= {})[spell.id] = configuredUuid;
      const receipt = {
        ownerItemId: activeLand.id, advancementId: grantId,
        advancementOrigin: `${activeLand.id}.${grantId}`,
        configuredUuid, sourceUuid: source.uuid, transactionId
      };
      if (this.#isNormalDruidSpellAcquisition(spell, cls)) {
        const receipts = spell.getFlag(MODULE_ID, "mergedItemGrants") ?? [];
        await spell.setFlag(MODULE_ID, "mergedItemGrants", [...receipts
          .filter(row => row.advancementOrigin !== receipt.advancementOrigin), receipt]);
        return;
      }
      await spell.update({
        "system.sourceItem": `feat:${activeLand.system.identifier}`,
        "flags.dnd5e.advancementOrigin": receipt.advancementOrigin,
        "flags.dnd5e.advancementRoot": feature.getFlag("dnd5e", "advancementRoot") ?? landState.origin,
        [`flags.${MODULE_ID}.itemGrantInstance`]: { ...receipt, reconciled: true }
      });
    };
    for (const { identifier, source, grantId, configuredUuid } of resolved) {

      let spell = actor.items.find(item => item.type === "spell"
        && item.system?.identifier === identifier
        && this.#isNormalDruidSpellAcquisition(item, cls));

      // If there is no normal Druid acquisition, reuse a dedicated Land spell
      // from the previous state when the same spell remains desired. This keeps
      // document identity stable without treating independent species/feat casts
      // as normal Druid acquisitions.
      if (!spell) {
        const reusable = oldRecords.find(row => row.identifier === identifier && row.dedicated
          && actor.items.get(row.spellId)?.getFlag(MODULE_ID, "featureSpellOwners")?.length === 0);
        if (reusable) spell = actor.items.get(reusable.spellId);
      }

      const owner = {
        category: "circle-of-the-land-spells",
        label: `${LAND_LABELS[land]} Land Spells`,
        classIdentifier: "druid",
        classItemId: cls.id,
        subclassItemId: subclass?.id ?? null,
        featureItemId: feature.id,
        ownerItemId: activeLand?.id ?? feature.id,
        ...(grantId ? { advancementId: grantId, nativeGrant: true } : {}),
        transactionId,
        acquiredAtCharacterLevel: this.#actorLevel(actor),
        acquiredAtClassLevel: level,
        sourceUuid: source.uuid,
        spellLevel: Number(source.system?.level ?? 0),
        alwaysPrepared: true
      };

      if (spell) {
        await FeatureSpellOwnershipService.addOwner(spell, owner, { prepared: 2 });
        if (String(spell.system?.sourceItem ?? "") === "subclass:land"
          || spell.getFlag(MODULE_ID, "runtimeManagementSpell")?.category === "circle-of-the-land-spells") {
          await spell.update({
            "system.ability": "wis",
            "system.method": "spell",
            "system.prepared": 2,
            "system.sourceItem": "subclass:land",
            [`flags.${MODULE_ID}.runtimeManagementSpell`]: {
              transactionId,
              category: "circle-of-the-land-spells",
              land,
              classItemId: cls.id,
              featureItemId: feature.id,
              sourceUuid: source.uuid
            }
          }, { characterBuilderRuntimeManagement: true });
        }
        await attach(spell, grantId, configuredUuid, source);
        activeLandSpellIds.add(spell.id);
        reusedItemIds.push(spell.id);
        continue;
      }

      const data = source.toObject();
      delete data._id;
      data.system ??= {};
      data.system.ability = "wis";
      data.system.method = "spell";
      data.system.prepared = 2;
      data.system.sourceItem = "subclass:land";
      data.flags ??= {};
      data.flags.dnd5e ??= {};
      data.flags.dnd5e.sourceId = source.uuid;
      data.flags[MODULE_ID] = {
        ...(data.flags[MODULE_ID] ?? {}),
        featureGrantedSpell: true,
        featureSpellOwners: [owner],
        runtimeManagementSpell: {
          transactionId,
          category: "circle-of-the-land-spells",
          land,
          classItemId: cls.id,
          featureItemId: feature.id,
          sourceUuid: source.uuid
        }
      };
      const [created] = await actor.createEmbeddedDocuments("Item", [data], { characterBuilderRuntimeManagement: true });
      await attach(created, grantId, configuredUuid, source);
      activeLandSpellIds.add(created.id);
      createdItemIds.push(created.id);
    }

    const deleteIds = oldRecords
      .filter(row => row.dedicated && !activeLandSpellIds.has(row.spellId))
      .map(row => actor.items.get(row.spellId))
      .filter(Boolean)
      .filter(spell => !(spell.getFlag(MODULE_ID, "featureSpellOwners") ?? []).length)
      .map(spell => spell.id);
    if (deleteIds.length) {
      await actor.deleteEmbeddedDocuments("Item", [...new Set(deleteIds)], {
        characterBuilderRuntimeManagement: true,
        deleteContents: false
      });
    }

    if (native) {
      for (const [id, added] of Object.entries(grants)) {
        native.advancement[id].value = { ...native.advancement[id].value, added };
      }
      await writeAdvancementRecords(activeLand, native.advancement, { characterBuilderRuntimeManagement: true });
      await activeLand.update({
        "flags.dnd5e.advancementOrigin": landState.origin,
        "flags.dnd5e.advancementRoot": feature.getFlag("dnd5e", "advancementRoot") ?? landState.origin
      });
      await writeAdvancementValue(feature, landState.choiceId, {
        ...landState.row.value, added: { "3": { [activeLand.id]: native.source.uuid } }
      }, { characterBuilderRuntimeManagement: true });
      const obsolete = landState.landItems.filter(item => item.id !== activeLand.id).map(item => item.id);
      if (obsolete.length) await actor.deleteEmbeddedDocuments("Item", obsolete, { deleteContents: false, characterBuilderRuntimeManagement: true });
    }

    await feature.setFlag(MODULE_ID, "circleLand", {
      id: land,
      land,
      label: LAND_LABELS[land],
      resistance: LAND_RESISTANCES[land],
      transactionId,
      classItemId: cls.id,
      subclassItemId: subclass?.id ?? null,
      configuredAtDruidLevel: level,
      changedAt: Date.now(),
      changedBy: game.user.id,
      context: payload.context ?? "restManagement"
    });

    await this.syncLandResistance(actor, land, activeLand);

    await this.#reconcileLandSpellBadges(actor, feature, cls, land, transactionId);
    await this.#setRuntimeBadge(feature, "circle-land", "Land", [LAND_LABELS[land]], "fa-solid fa-leaf", transactionId);
    return {
      changed: true,
      land,
      createdItemIds: native && !native.preserve ? [activeLand.id, ...createdItemIds] : createdItemIds,
      reusedItemIds: [...new Set(reusedItemIds)],
      deletedItemIds: [...new Set(deleteIds)]
    };
  }

  static async syncLandResistance(actor, land, nativeLand = null) {
    const ward = this.#feature(actor, "natures-ward");
    if (!ward) return false;
    const resistance = LAND_RESISTANCES[land];
    const effects = item => item?.effects?.contents ?? [...(item?.effects ?? [])];
    const landEffects = effects(ward).filter(effect => /^Nature's Ward:/i.test(effect.name ?? ""));
    const changesResistance = effect => {
      const changes = effect.system?.changes ?? effect.changes ?? [];
      return Array.from(changes.values?.() ?? Object.values(changes)).some(change =>
        change.key === "system.traits.dr.value" && String(change.value).toLowerCase() === resistance
      );
    };

    // PHB 3.0 places the level-gated resistance on each Land Item.
    // Earlier PHB data placed all four toggleable effects on Nature's Ward.
    const nativeEffect = effects(nativeLand).find(effect => effect.transfer && changesResistance(effect));
    const legacyEffect = landEffects.find(effect => changesResistance(effect)
      || String(effect.name ?? "").split(":").at(-1)?.trim().toLowerCase() === land);
    if (!nativeEffect && !legacyEffect) {
      throw new Error(t("CB.RuntimeFeature.NaturesWardDoesNotContainThe", { land: this.#humanize(land) }));
    }
    if (nativeEffect?.disabled) {
      await nativeLand.updateEmbeddedDocuments("ActiveEffect", [{ _id: nativeEffect.id, disabled: false }], {
        characterBuilderNatureWard: true
      });
    }

    const updates = landEffects.flatMap(effect => {
      const disabled = Boolean(nativeEffect || effect.id !== legacyEffect?.id);
      return effect.disabled === disabled ? [] : [{ _id: effect.id, disabled }];
    });
    if (updates.length) await ward.updateEmbeddedDocuments("ActiveEffect", updates, { characterBuilderNatureWard: true });
    return Boolean(nativeEffect?.disabled || updates.length);
  }

  static #isNormalDruidSpellAcquisition(spell, cls) {
    if (!spell || spell.type !== "spell" || !cls) return false;
    const moduleFlags = spell.flags?.[MODULE_ID] ?? {};
    const itemCreator = spell.flags?.["dnd5e-item-creator"] ?? spell.flags?.itemCreator ?? null;
    if (itemCreator) return false;

    if (moduleFlags.classSpellAccess === true
      && !["additional-cantrip", "class-feature-cantrip"].includes(moduleFlags.accessModel)
      && !(moduleFlags.featureSpellOwners ?? []).some(owner => owner.category === "primal-order-magician")
      && (moduleFlags.classIdentifier === "druid" || moduleFlags.classItemId === cls.id)) return true;

    const levelUp = moduleFlags.levelUpSpell;
    if (levelUp?.classIdentifier === "druid" && levelUp?.classItemId === cls.id && !levelUp.featureItemId) return true;

    const reconciliation = moduleFlags.alwaysPreparedReconciliation?.normalAcquisition;
    if (reconciliation?.classIdentifier === "druid"
      && (!reconciliation.classItemId || reconciliation.classItemId === cls.id)) return true;

    return false;
  }

  static async #reconcileLandSpellBadges(actor, feature, cls, land, transactionId) {
    const owned = actor.items.filter(item => item.type === "spell"
      && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(owner =>
        owner.category === "circle-of-the-land-spells" && owner.featureItemId === feature.id
      ));
    const additions = owned.map(spell => ({
      itemId: spell.id,
      badge: RuntimeBadgeReconciliationService.runtimeBadge({
        targetItem: spell,
        category: "Circle of the Land Spell",
        values: [spell.name],
        kind: "feature-spell",
        icon: "fa-solid fa-leaf",
        transactionId,
        classIdentifier: "druid",
        classLevel: Number(cls.system?.levels ?? 0),
        sourceItemId: feature.id,
        advancementId: feature.id,
        advancementType: "ManagedFeatureSpell",
        advancementTitle: `${LAND_LABELS[land]} Land Spells`,
        label: "Circle of the Land Spell",
        tooltip: `${LAND_LABELS[land]} Land Spells · ${spell.name}`
      })
    }));

    await RuntimeBadgeReconciliationService.reconcile(actor, {
      matches: (_item, existing) => {
        const category = this.#normalizeName(existing?.category ?? existing?.advancementTitle);
        return existing?.kind === "feature-spell"
          && (category === "circle of the land spell"
            || (existing?.sourceItemId === feature.id && /land spell/i.test(String(existing?.advancementTitle ?? ""))));
      },
      additions
    });
  }

  static async #applyWildShapeForm(actor, payload, transactionId) {
    const feature = this.#feature(actor, "wild-shape");
    if (!feature) throw new Error(t("CB.RuntimeFeature.WildShapeIsNoLongerPresent"));
    const current = foundry.utils.deepClone(feature.getFlag(MODULE_ID, "knownWildShapeForms") ?? []);
    const index = current.findIndex(row => row.uuid === payload?.oldUuid);
    if (index < 0) throw new Error(t("CB.RuntimeFeature.ChooseAKnownFormToReplace"));
    const druidLevel = Number(this.#class(actor, "druid")?.system?.levels ?? 0);
    const limits = this.#wildShapeLimits(actor, druidLevel);
    const eligible = await this.wildShapeBeastOptions(limits);
    const option = eligible.find(row => row.uuid === payload?.newUuid);
    if (!option) throw new Error(t("CB.RuntimeFeature.TheSelectedBeastIsNotAn"));
    const source = await fromUuid(option.uuid);
    if (!source || source.type !== "npc") throw new Error(t("CB.RuntimeFeature.ChooseAValidBeastForm"));
    const cr = this.#crNumber(source.system?.details?.cr);
    const fly = Number(source.system?.attributes?.movement?.speeds?.fly ?? source.system?.attributes?.movement?.fly ?? 0) > 0;
    if (!WildShapeEligibilityService.eligible(source, limits)) {
      throw optionError(t("CB.RuntimeFeature.TheSelectedBeastIsNotEligible"));
    }
    const selectedKey = this.#wildShapeKey({ name: source.name, cr, uuid: source.uuid });
    if (current.some((row, rowIndex) => rowIndex !== index
      && (row.uuid === source.uuid || this.#wildShapeKey(row) === selectedKey))) {
      throw new Error(t("CB.RuntimeFeature.ThatBeastIsAlreadyAKnown"));
    }
    current[index] = {
      uuid: source.uuid, name: source.name, img: source.img, cr, fly,
      sourceId: option.sourceId, sourceLabel: option.sourceLabel
    };
    await feature.setFlag(MODULE_ID, "knownWildShapeForms", current);
    await feature.setFlag(MODULE_ID, "knownWildShapeFormsLastChange", { transactionId, changedAt: Date.now(), changedBy: game.user.id });
    await this.#setRuntimeBadge(feature, "known-forms", "Known Forms", current.map(row => row.name), "fa-solid fa-paw", transactionId);
    return { changed: true, forms: current };
  }

  static async #applyCantripReplacement(actor, registry, payload, transactionId) {
    const oldSpell = actor.items.get(payload?.oldItemId);
    if (!oldSpell || oldSpell.type !== "spell" || Number(oldSpell.system?.level ?? -1) !== 0 || !this.#isNormalClassSpell(oldSpell, "wizard")) throw new Error(t("CB.RuntimeFeature.ChooseAValidWizardCantripTo"));
    const dependencyReason = this.#cantripDependencyReason(actor, oldSpell);
    if (dependencyReason) throw new Error(dependencyReason);
    const option = registry.findOption(payload?.newUuid) ?? registry.sourceForUuid(payload?.newUuid);
    const source = option ? await fromUuid(option.uuid) : await fromUuid(payload?.newUuid);
    if (!source || source.type !== "spell" || Number(source.system?.level ?? -1) !== 0) throw new Error(t("CB.Common.ChooseAValidWizardCantrip"));
    const pool = await this.#classSpellPool("wizard", registry, actor);
    if (!pool.some(row => row.uuid === source.uuid)) throw new Error(t("CB.Common.TheReplacementMustBeAWizard"));
    if (actor.items.some(item => item.type === "spell" && item.id !== oldSpell.id && item.system?.identifier === source.system?.identifier)) throw new Error(t("CB.RuntimeFeature.ThisActorAlreadyKnowsThatCantrip"));
    const cls = this.#class(actor, "wizard");
    const data = source.toObject(); delete data._id;
    data.system ??= {}; data.system.ability = "int"; data.system.method = "spell";
    SpellPreparationPolicyService.applyToData(data, {
      category: "cantrip-replacement",
      accessModel: "spellbook"
    });
    data.system.sourceItem = "class:wizard";
    data.flags ??= {}; data.flags.dnd5e ??= {}; data.flags.dnd5e.sourceId = source.uuid;
    data.flags[MODULE_ID] = {
      ...(data.flags[MODULE_ID] ?? {}), classSpellAccess: true, classIdentifier: "wizard", classItemId: cls?.id ?? null,
      accessModel: "spellbook", category: "cantrip", runtimeManagementSpell: {
        transactionId, category: "cantrip-replacement", replacedItemId: oldSpell.id,
        replacedIdentifier: oldSpell.system?.identifier, sourceUuid: source.uuid
      }
    };
    await actor.deleteEmbeddedDocuments("Item", [oldSpell.id], { characterBuilderRuntimeManagement: true, deleteContents: false });
    const [created] = await actor.createEmbeddedDocuments("Item", [data], { characterBuilderRuntimeManagement: true });
    return { changed: true, deletedItemId: oldSpell.id, createdItemId: created.id };
  }

  static async #applySpellMastery(actor, payload, transactionId) {
    const oldSpell = actor.items.get(payload?.oldItemId);
    const newSpell = actor.items.get(payload?.newItemId);
    const feature = this.#feature(actor, "spell-mastery");
    const cls = this.#class(actor, "wizard");
    const current = this.#spellMasterySpells(actor);
    if (!feature || !current.includes(oldSpell)) throw new Error(t("CB.RuntimeFeature.ChooseOneOfTheCurrentSpell"));
    if (!newSpell || !this.#isNormalClassSpell(newSpell, "wizard") || Number(newSpell.system?.level ?? 0) !== Number(oldSpell.system?.level ?? -1) || !this.#isActionSpell(newSpell)) throw new Error(t("CB.RuntimeFeature.ChooseAnEligibleWizardSpellOf"));
    if (current.some(spell => spell.id === newSpell.id)) throw new Error(t("CB.RuntimeFeature.ThatSpellIsAlreadyMastered"));
    await FeatureSpellOwnershipService.removeOwner(oldSpell, owner => owner.category === "spell-mastery" && owner.featureItemId === feature.id);
    const oldEffects = oldSpell.effects.filter(effect => effect.getFlag(MODULE_ID, "managedEnchantment") === "spell-mastery").map(effect => effect.id);
    if (oldEffects.length) await oldSpell.deleteEmbeddedDocuments("ActiveEffect", oldEffects, { characterBuilderRuntimeManagement: true });
    const owner = {
      category: "spell-mastery", label: "Spell Mastery", classIdentifier: "wizard", classItemId: cls?.id ?? null,
      subclassItemId: null, featureItemId: feature.id, ownerItemId: feature.id, transactionId,
      acquiredAtCharacterLevel: this.#actorLevel(actor), acquiredAtClassLevel: Number(cls?.system?.levels ?? 0),
      sourceUuid: newSpell.getFlag("dnd5e", "sourceId") ?? newSpell._stats?.compendiumSource ?? null,
      spellLevel: Number(newSpell.system?.level ?? 0), alwaysPrepared: true, freeCastAtBaseLevel: true,
      unlimitedFreeCast: true, requireSlot: false
    };
    await FeatureSpellOwnershipService.addOwner(newSpell, owner, { prepared: 2 });
    await this.#applyNativeEnchantment(newSpell, feature, "spell-mastery");
    await this.#reconcileSpellMasteryBadges(actor, feature, cls, transactionId);
    return { changed: true, oldItemId: oldSpell.id, newItemId: newSpell.id };
  }

  static async #applyRollState(actor, identifier, payload, transactionId) {
    const feature = this.#feature(actor, identifier);
    if (!feature) throw new Error(t("CB.RuntimeFeature.TheRolledFeatureIsNoLonger"));
    if (!Array.isArray(payload?.results) || !payload.results.length) throw new Error(t("CB.RuntimeFeature.RollThisFeatureBeforeConfirmingIt"));
    const flag = identifier === "portent" ? "portentResults" : "activeCosmicOmen";
    const data = { ...foundry.utils.deepClone(payload), transactionId, activeAt: Date.now(), activeBy: game.user.id };
    await feature.setFlag(MODULE_ID, flag, data);
    const values = identifier === "portent" ? payload.results.map(String) : [payload.omen];
    await this.#setRuntimeBadge(feature, `runtime-${identifier}`, feature.name, values, identifier === "portent" ? "fa-solid fa-dice-d20" : "fa-solid fa-star", transactionId);
    return { changed: true, data };
  }

  static async #applyScribeSpell(actor, registry, payload, transactionId) {
    const settings = this.#settings();
    if (settings.allowSpellScrollScribing === false) {
      throw new Error(t("CB.RuntimeFeature.SpellScrollScribingIsDisabledBy"));
    }

    const sourceItem = actor.items.get(payload?.sourceItemId);
    if (!sourceItem) throw new Error(t("CB.RuntimeFeature.TheSelectedSpellScrollIsNo"));
    if (Number(sourceItem.system?.quantity ?? 1) < 1) throw new Error(t("CB.RuntimeFeature.TheSelectedSpellScrollHasNo"));

    const sources = await this.#scribeSources(actor, registry);
    const candidate = sources.find(row => row.sourceItemId === sourceItem.id && row.spellUuid === payload?.spellUuid);
    if (!candidate) throw new Error(t("CB.RuntimeFeature.ThatSpellScrollIsNoLonger"));

    const cls = this.#class(actor, "wizard");
    if (!cls) throw new Error(t("CB.RuntimeFeature.ScribeSpellRequiresAtLeastOne"));
    const level = Number(candidate.level ?? 0);
    const maxLevel = Math.min(9, Math.ceil(Number(cls.system?.levels ?? 0) / 2));
    if (level < 1 || level > maxLevel) {
      throw new Error(t("CB.RuntimeFeature.ThisWizardCanPrepareSpellsOnly", { maxLevel, level }));
    }

    const rulesCostGp = level * 50;
    const chargeCosts = settings.chargeWizardScribingCosts !== false;
    const effectiveCostGp = chargeCosts ? rulesCostGp : 0;
    const requireArcanaCheck = settings.requireArcanaCheckForSpellScrollScribing !== false;
    const chargeOnFailedCheck = settings.chargeScribingCostOnFailedCheck !== false;
    const costCp = effectiveCostGp * 100;
    if (this.#currencyCp(actor) < costCp) throw new Error(t("CB.Common.NotEnoughCurrencyToPayGP", { effectiveCostGp }));

    const preferred = registry?.preferredOption?.("spell", candidate.identifier) ?? null;
    if (!preferred || preferred.uuid !== candidate.spellUuid) {
      throw new Error(t("CB.RuntimeFeature.ThePreferredOfficialSpellSourceIs"));
    }
    const source = await registry.document(preferred.uuid);
    if (!source || source.type !== "spell") throw new Error(t("CB.RuntimeFeature.TheOfficialSpellDocumentCouldNot"));
    if (String(source.system?.identifier ?? "") !== String(candidate.identifier ?? "")) {
      throw new Error(t("CB.RuntimeFeature.TheWrittenSpellNoLongerMatches"));
    }
    if (Number(source.system?.level ?? -1) !== level) {
      throw new Error(t("CB.RuntimeFeature.TheWrittenSpellLevelNoLonger"));
    }
    if (!(await this.#spellOnClassList(candidate.identifier, "wizard", registry, actor))) {
      throw new Error(t("CB.RuntimeFeature.TheSelectedWrittenSpellIsNot"));
    }
    if (this.#normalClassSpells(actor, "wizard").some(item => item.system?.identifier === source.system?.identifier)) {
      throw new Error(t("CB.RuntimeFeature.ThatSpellIsAlreadyPresentIn"));
    }

    const arcanaDc = 10 + level;
    let arcanaTotal = null;
    let success = true;
    if (requireArcanaCheck) {
      const rolls = await actor.rollSkill({ skill: "arc", ability: "int" }, { configure: false });
      const roll = rolls?.[0] ?? null;
      if (!roll) throw new Error(t("CB.RuntimeFeature.TheIntelligenceArcanaCheckWasCancelled"));
      arcanaTotal = Number(roll.total ?? 0);
      success = arcanaTotal >= arcanaDc;
    }

    const chargedGp = success
      ? effectiveCostGp
      : (requireArcanaCheck && chargeOnFailedCheck ? effectiveCostGp : 0);
    if (chargedGp) {
      const updates = this.#currencyDeductionUpdates(actor, chargedGp, "gp");
      await actor.update(updates, { characterBuilderRuntimeManagement: true });
    }

    const quantity = Number(sourceItem.system?.quantity ?? 1);
    if (quantity > 1) await sourceItem.update({ "system.quantity": quantity - 1 }, { characterBuilderRuntimeManagement: true });
    else await actor.deleteEmbeddedDocuments("Item", [sourceItem.id], { characterBuilderRuntimeManagement: true, deleteContents: true });

    let created = null;
    if (success) {
      const data = source.toObject();
      delete data._id;
      data.system ??= {};
      data.system.ability = "int";
      data.system.method = "spell";
      data.system.prepared = 0;
      data.system.sourceItem = "class:wizard";
      data.flags ??= {};
      data.flags.dnd5e ??= {};
      data.flags.dnd5e.sourceId = source.uuid;
      data.flags[MODULE_ID] = {
        ...(data.flags[MODULE_ID] ?? {}),
        classSpellAccess: true,
        classIdentifier: "wizard",
        classItemId: cls.id,
        accessModel: "spellbook",
        category: "spellbook",
        runtimeManagementSpell: {
          transactionId,
          category: "scribe-spell",
          sourceItemId: sourceItem.id,
          sourceUuid: source.uuid,
          writtenSourceUuid: candidate.writtenSpellUuid,
          scribedAt: Date.now(),
          rulesCostGp,
          chargedGp,
          timeHours: level * 2,
          checkRequired: requireArcanaCheck,
          arcanaDc: requireArcanaCheck ? arcanaDc : null,
          arcanaTotal
        }
      };
      [created] = await actor.createEmbeddedDocuments("Item", [data], { characterBuilderRuntimeManagement: true });
    }

    const icon = this.#escapeHtml(this.#comprehendLanguagesIcon(registry));
    const spellName = this.#escapeHtml(source.name);
    const resultLabel = success ? (requireArcanaCheck ? t("CB.Common.Success") : t("CB.Common.AutomaticSuccess")) : t("CB.Common.Failure");
    const checkMarkup = requireArcanaCheck
      ? `<div class="cb-scribe-chat-check"><span>${t("CB.RuntimeFeature.IntelligenceArcana")}</span><strong>${t("CB.RuntimeFeature.VsDC", { arcanaTotal, arcanaDc, resultLabel })}</strong></div>`
      : `<div class="cb-scribe-chat-check"><span>${t("CB.Common.Resolution")}</span><strong>${t("CB.RuntimeFeature.AutomaticSuccessArcanaCheckDisabledBy")}</strong></div>`;
    const currencyText = chargedGp
      ? t("CB.RuntimeFeature.GPSpent", { chargedGp })
      : (!chargeCosts ? t("CB.RuntimeFeature.GPCostWaivedByTheGM") : (!success ? t("CB.RuntimeFeature.CurrencyPreservedOnFailure") : t("CB.RuntimeFeature.NoGPSpent")));
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<article class="cb-scribe-chat-card"><header><img src="${icon}" alt=""><div><span>${t("CB.Common.ScribeSpellToSpellbook")}</span><h3>${spellName}</h3><small>${t("CB.RuntimeFeature.LevelSpellHours", { level, level2: level * 2 })}</small></div></header>${checkMarkup}<ul><li><i class="fa-solid fa-scroll"></i><span>${t("CB.RuntimeFeature.SpellScrollDestroyed")}</span></li><li><i class="fa-solid fa-coins"></i><span>${this.#escapeHtml(currencyText)}</span></li><li><i class="fa-solid fa-book"></i><span>${(success ? t("CB.RuntimeFeature.AddedToTheSpellbook", { spellName }) : t("CB.RuntimeFeature.WasNotCopied", { spellName }))}</span></li></ul></article>`
    });

    return {
      changed: true,
      success,
      automaticSuccess: !requireArcanaCheck,
      createdItemId: created?.id ?? null,
      consumedSourceItemId: sourceItem.id,
      sourceUuid: source.uuid,
      writtenSourceUuid: candidate.writtenSpellUuid,
      rulesCostGp,
      chargedGp,
      timeHours: level * 2,
      checkRequired: requireArcanaCheck,
      arcanaDc: requireArcanaCheck ? arcanaDc : null,
      arcanaTotal
    };
  }

  static async #scribeEmptyMessage(actor, registry) {
    if (this.#settings().allowSpellScrollScribing === false) return t("CB.RuntimeFeature.SpellScrollScribingIsDisabledBy");
    const cls = this.#class(actor, "wizard");
    if (!cls) return t("CB.RuntimeFeature.ScribeSpellRequiresAtLeastOne");
    const scrolls = actor.items.filter(item => item.type === "consumable"
      && (String(item.system?.type?.value ?? "").toLowerCase() === "scroll"
        || /spell scroll|scroll of/i.test(item.name)));
    if (!scrolls.length) return t("CB.RuntimeFeature.NoCompatibleSpellScrollIsCurrently");

    const maxLevel = Math.min(9, Math.ceil(Number(cls.system?.levels ?? 0) / 2));
    const known = new Set(this.#normalClassSpells(actor, "wizard").map(item => item.system?.identifier));
    let resolvedCount = 0;
    let wizardCount = 0;
    let knownCount = 0;
    let aboveLevelCount = 0;

    for (const scroll of scrolls) {
      const candidates = await this.#resolveWrittenScrollSpells(scroll, registry);
      resolvedCount += candidates.length;
      for (const candidate of candidates) {
        if (!(await this.#spellOnClassList(candidate.identifier, "wizard", registry, actor))) continue;
        wizardCount += 1;
        if (known.has(candidate.identifier)) knownCount += 1;
        else if (Number(candidate.level ?? 0) > maxLevel) aboveLevelCount += 1;
      }
    }

    if (!resolvedCount) return t("CB.RuntimeFeature.SpellScrollsWereFoundButTheir");
    if (!wizardCount) return t("CB.RuntimeFeature.WrittenSpellsWereFoundButNone");
    if (knownCount === wizardCount) return t("CB.RuntimeFeature.EveryCompatibleWrittenWizardSpellIn");
    if (aboveLevelCount) return t("CB.RuntimeFeature.AWrittenWizardSpellWasFound", { maxLevel });
    return t("CB.Common.NoEligibleWrittenWizardSpellIs");
  }

  static async #scribeSources(actor, registry) {
    if (this.#settings().allowSpellScrollScribing === false) return [];
    const cls = this.#class(actor, "wizard");
    if (!cls || !registry) return [];
    const maxLevel = Math.min(9, Math.ceil(Number(cls.system?.levels ?? 0) / 2));
    const known = new Set(this.#normalClassSpells(actor, "wizard").map(item => item.system?.identifier));
    const rows = [];
    const claimed = new Set();

    for (const sourceItem of actor.items.filter(item => item.type === "consumable")) {
      const type = String(sourceItem.system?.type?.value ?? "").toLowerCase();
      if (!(type === "scroll" || /spell scroll|scroll of/i.test(sourceItem.name))) continue;

      const writtenCandidates = await this.#resolveWrittenScrollSpells(sourceItem, registry);
      for (const written of writtenCandidates) {
        const level = Number(written.level ?? 0);
        const identifier = String(written.identifier ?? "");
        if (!identifier || level < 1 || level > maxLevel || known.has(identifier)) continue;
        if (!(await this.#spellOnClassList(identifier, "wizard", registry, actor))) continue;

        // The written Item identifies the spell, while the spell added to the
        // Actor comes from the highest-priority enabled Builder source.
        const preferred = registry.preferredOption("spell", identifier);
        if (!preferred) continue;
        const preferredLevel = Number(preferred.system?.level ?? level);
        if (!Number.isFinite(preferredLevel) || preferredLevel !== level) continue;
        const key = `${sourceItem.id}:${identifier}`;
        if (claimed.has(key)) continue;
        claimed.add(key);
        rows.push({
          sourceItemId: sourceItem.id,
          sourceItemName: sourceItem.name,
          sourceItemImg: sourceItem.img,
          spellUuid: preferred.uuid,
          spellName: preferred.name,
          spellImg: preferred.img,
          identifier,
          level,
          levelLabel: t("CB.Common.Level", { level }),
          costGp: level * 50,
          timeHours: level * 2,
          arcanaDc: 10 + level,
          sourceUuid: preferred.uuid,
          writtenSpellUuid: written.writtenSpellUuid ?? preferred.uuid,
          detectionMethod: written.detectionMethod
        });
      }
    }
    return rows.sort((a, b) => a.level - b.level || a.spellName.localeCompare(b.spellName, game.i18n.lang));
  }

  static async #resolveWrittenScrollSpells(sourceItem, registry) {
    const resolved = new Map();
    const explicitUuids = new Set();
    const activities = sourceItem.system?.activities?.values
      ? [...sourceItem.system.activities.values()]
      : Object.values(sourceItem.system?.activities ?? {});
    for (const activity of activities) {
      const uuid = activity?.spell?.uuid ?? activity?.system?.spell?.uuid ?? null;
      if (uuid) explicitUuids.add(String(uuid));
    }
    const effects = sourceItem.effects?.contents ?? [...(sourceItem.effects ?? [])];
    for (const effect of effects) {
      const origin = String(effect?.origin ?? effect?._source?.origin ?? "");
      if (origin) explicitUuids.add(origin);
    }

    for (const uuid of explicitUuids) {
      let writtenSpell = null;
      try {
        const document = await fromUuid(uuid);
        writtenSpell = document?.type === "spell" ? document : (document?.parent?.type === "spell" ? document.parent : null);
      } catch (_error) { writtenSpell = null; }
      if (!writtenSpell) continue;
      const identifier = String(writtenSpell.system?.identifier ?? "");
      const level = Number(writtenSpell.system?.level ?? 0);
      if (!identifier || !Number.isFinite(level) || level < 1) continue;
      resolved.set(identifier, {
        identifier,
        level,
        writtenSpellUuid: writtenSpell.uuid ?? uuid,
        detectionMethod: "official-document-link"
      });
    }

    // D&D5e 5.3.3 materializes many native Spell Scrolls as ordinary
    // activities (attack/save/utility) without activity.spell.uuid. In that
    // native format, resolve the exact spell name and level against enabled
    // official source indexes, accepting only one unambiguous identifier.
    const scrollLevel = this.#nativeScrollLevel(sourceItem);
    const scrollSpellName = this.#nativeScrollSpellName(sourceItem.name);
    if (scrollLevel >= 1 && scrollSpellName) {
      const matches = this.#registrySpellOptions(registry).filter(option =>
        Number(option.system?.level ?? -1) === scrollLevel
        && this.#normalizeName(option.name) === this.#normalizeName(scrollSpellName)
      );
      const identifiers = [...new Set(matches.map(option => String(option.identifier ?? "")).filter(Boolean))];
      if (identifiers.length === 1 && !resolved.has(identifiers[0])) {
        const preferred = registry.preferredOption("spell", identifiers[0]);
        if (preferred && Number(preferred.system?.level ?? -1) === scrollLevel) {
          resolved.set(identifiers[0], {
            identifier: identifiers[0],
            level: scrollLevel,
            writtenSpellUuid: preferred.uuid,
            detectionMethod: "native-scroll-name-level"
          });
        }
      }
    }

    return [...resolved.values()];
  }

  static #nativeScrollLevel(sourceItem) {
    const value = sourceItem.getFlag?.("dnd5e", "spellLevel")?.value
      ?? sourceItem.getFlag?.("dnd5e", "spellLevel")?.base
      ?? sourceItem.flags?.dnd5e?.spellLevel?.value
      ?? sourceItem.flags?.dnd5e?.spellLevel?.base;
    const level = Number(value);
    return Number.isFinite(level) ? level : 0;
  }

  static #nativeScrollSpellName(name) {
    const text = String(name ?? "").trim();
    const match = text.match(/^(?:spell\s+scroll\s*:\s*|scroll\s+of\s+)(.+)$/i);
    return String(match?.[1] ?? "").trim();
  }

  static #registrySpellOptions(registry) {
    return registry.optionsByType("spell").flatMap(group => group.items ?? []);
  }

  static #normalizeName(value) {
    return String(value ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/gi, " ")
      .trim()
      .toLowerCase();
  }

  static #normalClassSpells(actor, classIdentifier, { level = null } = {}) {
    return actor.items.filter(item => item.type === "spell"
      && (level == null || Number(item.system?.level ?? -1) === Number(level))
      && this.#isNormalClassSpell(item, classIdentifier));
  }

  static #isNormalClassSpell(item, classIdentifier) {
    const owners = item.getFlag(MODULE_ID, "featureSpellOwners") ?? [];
    if (owners.length) return false;
    const identifier = item.getFlag(MODULE_ID, "classIdentifier")
      ?? item.getFlag(MODULE_ID, "classSpellAccess")?.classIdentifier
      ?? item.getFlag(MODULE_ID, "levelUpSpell")?.classIdentifier
      ?? (String(item.system?.sourceItem ?? "").startsWith("class:") ? String(item.system.sourceItem).slice(6) : null);
    return identifier === classIdentifier;
  }

  static #cantripDependencyReason(actor, spell) {
    const augments = spell?.getFlag?.(MODULE_ID, "eldritchInvocationAugments") ?? [];
    if (augments.length) return t("CB.RuntimeFeature.CannotBeReplacedWhileItIs", { spellName: spell.name, augments: augments.map(row => row.name).filter(Boolean).join(", ") || t("CB.RuntimeFeature.AnEldritchInvocation") });
    const dependent = actor.items.find(item => item.type === "feat"
      && item.getFlag(MODULE_ID, "invocationInstance")?.targetCantripItemId === spell?.id);
    return dependent ? t("CB.RuntimeFeature.CannotBeReplacedWhileItIsTargeted", { spellName: spell.name, dependentName: dependent.name }) : "";
  }

  static #spellMasterySpells(actor) {
    const feature = this.#feature(actor, "spell-mastery");
    if (!feature) return [];
    return actor.items.filter(item => item.type === "spell" && (item.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(owner => owner.category === "spell-mastery" && owner.featureItemId === feature.id));
  }

  static #isActionSpell(item) {
    if (String(item.system?.activation?.type ?? "") === "action") return true;
    const activities = item.system?.activities?.values ? [...item.system.activities.values()] : Object.values(item.system?.activities ?? {});
    return activities.some(activity => String(activity.activation?.type ?? "") === "action");
  }

  static #mordenkainensSwordIcon(registry) {
    const options = this.#registrySpellOptions(registry);
    const match = options.find(option => option.sourceId === "phb2024"
      && (this.#normalizeName(option.name) === "mordenkainens sword"
        || this.#normalizeName(option.identifier) === "mordenkainens sword"));
    return match?.img ?? "icons/weapons/swords/sword-runed-glowing.webp";
  }

  static #comprehendLanguagesIcon(registry) {
    const direct = registry?.optionsForKey?.("spell", "comprehend-languages") ?? [];
    const named = this.#registrySpellOptions(registry).filter(option =>
      this.#normalizeName(option.name) === "comprehend languages"
      || this.#normalizeName(option.identifier) === "comprehend languages"
    );
    const options = direct.length ? direct : named;
    return options.find(option => option.sourceId === "phb2024")?.img
      ?? options.find(option => option.sourceId === "srd52")?.img
      ?? options[0]?.img
      ?? "systems/dnd5e/icons/svg/ink-pot.svg";
  }

  static #arcanaBonus(actor) {
    const derived = Number(actor.system?.skills?.arc?.total ?? actor.system?.skills?.arc?.mod);
    if (Number.isFinite(derived)) return derived;
    const intelligence = Number(actor.system?.abilities?.int?.value ?? 10);
    const abilityModifier = Math.floor((intelligence - 10) / 2);
    const proficiencyMultiplier = Number(actor.system?.skills?.arc?.value ?? 0);
    const proficiencyBonus = Number(actor.system?.attributes?.prof
      ?? Math.ceil(Math.max(1, this.#actorLevel(actor)) / 4) + 1);
    return abilityModifier + Math.floor(proficiencyMultiplier * proficiencyBonus);
  }

  static #formatGpFromCp(cp) {
    const value = Number(cp ?? 0) / 100;
    return Number.isInteger(value) ? t("CB.Common.CoinGP", { amount: value }) : t("CB.RuntimeFeature.GPEquivalent", { toFixed: value.toFixed(2).replace(/\.00$/, "") });
  }

  static #escapeHtml(value) {
    return foundry.utils.escapeHTML(String(value ?? ""));
  }

  static async #reconcileSpellMasteryBadges(actor, feature, cls, transactionId) {
    const mastered = this.#spellMasterySpells(actor);
    const additions = mastered.map(spell => ({
      itemId: spell.id,
      badge: RuntimeBadgeReconciliationService.runtimeBadge({
        targetItem: spell,
        category: "Spell Mastery",
        values: [spell.name],
        kind: "feature-spell",
        icon: "fa-solid fa-infinity",
        transactionId,
        classIdentifier: "wizard",
        classLevel: Number(cls?.system?.levels ?? 0),
        sourceItemId: feature.id,
        advancementId: feature.id,
        advancementType: "ManagedFeatureSpell",
        advancementTitle: "Spell Mastery",
        label: "Spell Mastery",
        tooltip: `Spell Mastery · ${spell.name} · Free at base level; upcasting requires a spell slot`
      })
    }));
    await RuntimeBadgeReconciliationService.reconcile(actor, {
      matches: (_item, existing) => {
        const category = this.#normalizeName(existing?.category ?? existing?.advancementTitle);
        return category === "spell mastery"
          || existing?.kind === "runtime-spell-mastery"
          || (existing?.kind === "feature-spell" && category === "spell mastery");
      },
      additions
    });
  }

  static async #reconcilePactOfTheTomeBadge(actor, transactionId) {
    const invocation = PactOfTheTomeService.findInvocation(actor);
    if (!invocation) return;
    const instance = invocation.getFlag(MODULE_ID, "invocationInstance") ?? {};
    const cantrips = (instance.selectedCantrips ?? []).map(row => row?.name ?? row).filter(Boolean);
    const rituals = (instance.selectedRituals ?? []).map(row => row?.name ?? row).filter(Boolean);
    const values = [...new Set([...cantrips, ...rituals])];
    const cls = this.#class(actor, "warlock");
    const badge = RuntimeBadgeReconciliationService.runtimeBadge({
      targetItem: invocation,
      category: invocation.name,
      values,
      kind: "invocation-choice",
      icon: "fa-solid fa-eye",
      transactionId,
      classIdentifier: "warlock",
      classLevel: Number(cls?.system?.levels ?? 0),
      sourceItemId: cls?.id ?? invocation.id,
      advancementId: instance.advancementId ?? invocation.id,
      advancementType: "ManagedInvocationChoice",
      advancementTitle: invocation.name
    });
    await RuntimeBadgeReconciliationService.reconcile(actor, {
      matches: (item, existing) => {
        if (item.id !== invocation.id && existing?.targetItemId !== invocation.id) return false;
        const category = this.#normalizeName(existing?.category ?? existing?.advancementTitle);
        return existing?.kind === "invocation-choice"
          && (category === this.#normalizeName(invocation.name)
            || existing?.advancementId === (instance.advancementId ?? invocation.id));
      },
      additions: badge ? [{ itemId: invocation.id, badge }] : []
    });
  }

  static async #applyNativeEnchantment(spell, feature, special) {
    const existing = spell.effects.find(effect => effect.getFlag(MODULE_ID, "managedEnchantment") === special);
    if (existing) return;
    const profile = feature.effects.find(effect => effect.type === "enchantment");
    if (!profile) return;
    const data = profile.toObject(); const profileId = data._id; delete data._id;
    data.disabled = false; data.flags ??= {}; data.flags.dnd5e ??= {}; data.flags.dnd5e.enchantmentProfile = profileId;
    data.origin = feature.uuid; data.flags.core ??= {}; data.flags.core.originText = feature.uuid;
    data.flags[MODULE_ID] ??= {}; data.flags[MODULE_ID].managedEnchantment = special;
    await spell.createEmbeddedDocuments("ActiveEffect", [data], { characterBuilderRuntimeManagement: true });
  }

  static async #removeRuntimeBadge(item, kind) {
    const current = foundry.utils.deepClone(item.getFlag(MODULE_ID, "advancementChoiceBadges") ?? []);
    const filtered = current.filter(badge => badge.kind !== kind);
    if (filtered.length === current.length) return;
    await item.setFlag(MODULE_ID, "advancementChoiceBadges", filtered);
  }

  static async #setRuntimeBadge(item, kind, category, values, icon, transactionId) {
    const distinct = [...new Set(values.filter(Boolean))];

    if (kind === "known-forms" && item.actor) {
      const druidLevel = Number(this.#class(item.actor, "druid")?.system?.levels ?? 0);
      const knownFormCount = (item.getFlag(MODULE_ID, "knownWildShapeForms") ?? []).length;
      const badge = RuntimeBadgeReconciliationService.runtimeBadge({
        targetItem: item,
        category: "Known Forms",
        values: distinct,
        kind: "known-forms",
        icon,
        transactionId,
        classIdentifier: "druid",
        classLevel: druidLevel,
        sourceItemId: item.id,
        advancementId: "known-wild-shape-forms",
        advancementType: "ManagedActorChoice",
        advancementTitle: "Known Forms",
        label: `Known Forms: ${knownFormCount}`,
        tooltip: `Known Wild Shape Forms: ${distinct.join(", ")}`
      });
      await RuntimeBadgeReconciliationService.reconcile(item.actor, {
        matches: (_candidate, existing) => existing?.kind === "known-forms"
          || existing?.advancementId === "known-wild-shape-forms",
        additions: [{ itemId: item.id, badge }]
      });
      return;
    }

    const current = foundry.utils.deepClone(item.getFlag(MODULE_ID, "advancementChoiceBadges") ?? []);
    const filtered = current.filter(badge => badge.kind !== kind && !(kind === "circle-land" && badge.kind === "circle-land"));
    const label = distinct.length <= 2 ? `${category} [${distinct.join(", ")}]` : `${category} [${distinct.slice(0, 2).join(", ")} +${distinct.length - 2}]`;
    filtered.push({
      advancementId: item.id, advancementType: "RuntimeManagement", advancementTitle: category,
      level: 0, kind, icon, category, values: distinct, label, tooltip: `${category}: ${distinct.join(", ")}`,
      context: "restManagement", transactionId, characterLevel: this.#actorLevel(item.actor),
      classIdentifier: null, classLevel: null, sourceItemId: item.id, targetItemId: item.id
    });
    await item.setFlag(MODULE_ID, "advancementChoiceBadges", filtered);
  }

  static async #classSpellPool(identifier, registry, actor) {
    const spellLists = globalThis.dnd5e?.registry?.spellLists;
    if (!spellLists) return [];
    for (let attempt = 0; attempt < 20 && !spellLists.ready; attempt++) await new Promise(resolve => setTimeout(resolve, 50));
    const list = spellLists.forType("class", identifier);
    if (!list) return [];
    return preferredClassSpells(list,registry,identifier,actor).sort((a, b) => Number(a.system?.level ?? 0) - Number(b.system?.level ?? 0) || a.name.localeCompare(b.name, game.i18n.lang));
  }

  static async #spellOnClassList(identifier, classIdentifier, registry, actor) {
    return (await this.#classSpellPool(classIdentifier, registry, actor)).some(row => row.identifier === identifier);
  }

  static async wildShapeBeastOptions(limits) {
    const options = [];
    const sources = (await import("./source-registry.mjs")).SourceRegistry.orderedSources();
    for (let rank = 0; rank < sources.length; rank++) {
      const source = sources[rank];
      if (!ContentSourceService.isActive(source)) continue;
      const packs = [...game.packs].filter(pack => ContentSourceService.belongsToSource(pack, source, "Actor"));
      for (const pack of packs) {
        let index;
        try {
          index = await pack.getIndex({ fields: [
            "name", "img", "type", "system.details.type.value", "system.details.cr", "system.traits.size", "system.attributes.movement.speeds", "system.attributes.movement.fly",
            ...[...new Set((limits.profiles ?? []).flatMap(profile => profile.excludedMovement))].map(mode => `system.attributes.movement.${mode}`)
          ] });
        } catch (_error) { continue; }
        for (const entry of index) {
          const creatureType = foundry.utils.getProperty(entry, "system.details.type.value")
            ?? foundry.utils.getProperty(entry, "system.details.type") ?? "";
          if (String(creatureType).toLowerCase() !== "beast") continue;
          const cr = this.#crNumber(foundry.utils.getProperty(entry, "system.details.cr"));
          if (!WildShapeEligibilityService.eligible({ ...entry, uuid: `Compendium.${pack.collection}.Actor.${entry._id}` }, limits)) continue;
          const fly = Number(foundry.utils.getProperty(entry, "system.attributes.movement.speeds.fly")
            ?? foundry.utils.getProperty(entry, "system.attributes.movement.fly") ?? 0) > 0;
          options.push({
            uuid: `Compendium.${pack.collection}.Actor.${entry._id}`,
            name: entry.name,
            img: entry.img || "icons/svg/mystery-man.svg",
            cr,
            crLabel: this.#crLabel(cr),
            fly,
            sourceId: source.groupId ?? source.id,
            sourceLabel: source.label,
            sourceRank: rank
          });
        }
      }
    }
    const claimed = new Set();
    const preferred = options
      .sort((a, b) => a.sourceRank - b.sourceRank || a.uuid.localeCompare(b.uuid))
      .filter(option => {
        const key = `${option.name.toLowerCase()}:${option.cr}`;
        if (claimed.has(key)) return false;
        claimed.add(key);
        return true;
      });
    return WildShapePresentationService.rows(preferred);
  }

  static #wildShapeLimits(actor, druidLevel) {
    const cls = this.#class(actor, "druid");
    if (!cls) throw new Error(t("CB.RuntimeFeature.WildShapeKnownFormsRequiresA"));
    const limits = WildShapeEligibilityService.resolve(actor, cls, druidLevel);
    if (limits.maxCr === null) throw new Error(t("CB.RuntimeFeature.WildShapeKnownFormsCannotBe"));
    return limits;
  }

  static #maximumSpellLevel(progression, level) {
    const value = Number(level ?? 0);
    if (value <= 0) return 0;
    switch (String(progression ?? "")) {
      case "full": return Math.min(9, Math.ceil(value / 2));
      case "half": return Math.min(5, Math.max(1, Math.floor((value + 3) / 4)));
      case "third": return Math.min(4, Math.max(1, Math.floor((value + 2) / 3)));
      case "pact": return Math.min(5, Math.ceil(value / 2));
      default: return AdditionalNativeSpellProgressionService.maximumSpellLevel(progression, value);
    }
  }

  static #itemReferenceUuid(item) {
    return item?.getFlag?.("dnd5e", "sourceId")
      ?? item?._stats?.compendiumSource
      ?? item?.uuid
      ?? null;
  }

  static #itemSummary(item) {
    return item ? {
      id: item.id,
      name: item.name,
      img: item.img,
      identifier: item.system?.identifier,
      uuid: item.uuid,
      referenceUuid: this.#itemReferenceUuid(item)
    } : null;
  }
  static #settings() {
    return foundry.utils.mergeObject({
      allowSpellScrollScribing: true,
      chargeWizardScribingCosts: true,
      requireArcanaCheckForSpellScrollScribing: true,
      chargeScribingCostOnFailedCheck: true
    }, game.settings.get(MODULE_ID, "settings") ?? {}, { inplace: false });
  }
  static #currencyCp(actor) { return Object.entries(actor.system?.currency ?? {}).reduce((sum, [key, value]) => sum + Number(value ?? 0) * Number(CURRENCY_CP[key] ?? 0), 0); }
  static #currencyDeductionUpdates(actor, amount, denomination = "gp") {
    const manager = globalThis.dnd5e?.applications?.CurrencyManager;
    if (manager?.getActorCurrencyUpdates) {
      const { item: _item, remainder, ...updates } = manager.getActorCurrencyUpdates(
        actor,
        Number(amount),
        denomination,
        { exact: true, makeChange: true, priority: "low" }
      );
      if (Math.abs(Number(remainder ?? 0)) > 1e-8) {
        throw new Error(t("CB.RuntimeFeature.NotEnoughCurrencyToPay", { amount, denomination: String(denomination).toUpperCase() }));
      }
      return updates;
    }

    // Compatibility fallback for unsupported systems. Foundry D&D5e 5.3.3
    // uses CurrencyManager above, which preserves denominations and makes
    // change. The fallback is intentionally isolated and never used there.
    const multiplier = Number(CURRENCY_CP[denomination] ?? 0);
    const remainingTotal = this.#currencyCp(actor) - (Number(amount) * multiplier);
    if (!multiplier || remainingTotal < 0) throw new Error(t("CB.RuntimeFeature.NotEnoughCurrencyToPay", { amount, denomination: String(denomination).toUpperCase() }));
    let remaining = Math.trunc(remainingTotal);
    const currency = {};
    for (const key of ["pp", "gp", "ep", "sp", "cp"]) {
      const value = Number(CURRENCY_CP[key] ?? 0);
      currency[key] = value ? Math.floor(remaining / value) : 0;
      remaining %= value || 1;
    }
    return { system: { currency } };
  }
  static #weaponMasteryLabel(value) {
    const key = String(value ?? "");
    const label = CONFIG.DND5E.weaponMasteries?.[key]?.label;
    return label ? game.i18n.localize(label) : (key ? this.#humanize(key) : "");
  }
  static #humanize(value) { return String(value ?? "").replace(/[-_]+/g, " ").replace(/\b\w/g, match => match.toUpperCase()); }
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
      return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0 && result >= 0 ? result : null;
    }
    const number = Number(text);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }
  static #wildShapeKey(value) {
    const name = String(value?.name ?? "").trim().toLocaleLowerCase();
    const cr = this.#crNumber(value?.cr);
    if (name && cr !== null) return `${name}:${cr}`;
    const uuid = String(value?.uuid ?? "").trim();
    return uuid ? `uuid:${uuid}` : null;
  }
  static #crLabel(value) { if (value === 0.125) return "1/8"; if (value === 0.25) return "1/4"; if (value === 0.5) return "1/2"; return String(value); }
}
