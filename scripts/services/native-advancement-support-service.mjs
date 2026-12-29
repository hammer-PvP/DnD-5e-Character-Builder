import { missingFeatLevel } from "./warcraft-content-compatibility.mjs";
import { ItemChoiceIntegrityService } from "./item-choice-integrity-service.mjs";
import { SPELL_CHOICE_SCHOOLS } from "../utils/native-advancement-source-rules.mjs";
import { MODULE_ID } from "../constants.mjs";
import { ManagedAdvancementRegistry } from "./managed-advancement-registry.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { advancementName, readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { t, tn } from "../utils/i18n.mjs";

/**
 * Error raised when a source-native Advancement completed in a state that the
 * module cannot safely continue from. The Advancement attempt is rolled back
 * to its pre-choice Draft snapshot so the user can reopen the native choice
 * without discarding the selected Class or locked Hit Die result.
 */
export class StructuralLevelUpError extends Error {
  constructor(message, {
    title = t("CB.Common.NativeChoiceMustBeReopened"),
    choiceName = null,
    reason = null,
    diagnostic = null,
    returnStep = "advancements",
    concise = false,
    actionLabel = null
  } = {}) {
    super(message);
    this.name = "StructuralLevelUpError";
    this.structuralLevelUp = true;
    this.title = title;
    this.choiceName = choiceName;
    this.reason = reason;
    this.diagnostic = diagnostic ?? message;
    this.returnStep = returnStep;
    this.concise = concise;
    this.actionLabel = actionLabel;
  }
}

/**
 * Defensive validation around the native D&D5e AdvancementManager. Native
 * Advancements remain authoritative for their own UI, while this service
 * verifies that the resulting temporary Actor is structurally safe before the
 * transaction may continue.
 */
export class NativeAdvancementSupportService {
  static async validate(draft, {
    state,
    beforeItemIds = new Set(),
    workflow = "Class Progression",
    validateManagedCounts = workflow !== "Class Progression",
    deferred = []
  } = {}) {
    await SpellPreparationPolicyService.normalizeNewCantrips(draft, {
      beforeItemIds,
      updateOptions: { characterBuilderNativeAdvancementValidation: true }
    });
    const added = draft.items.filter(item => !beforeItemIds.has(item.id));
    this.#validateGenericAbilityScoreImprovementItem(added, draft, workflow);
    this.#validateSpellChoices(draft, beforeItemIds);
    const invalidChoice=ItemChoiceIntegrityService.invalidChoices(draft).find(row=>!beforeItemIds.has(row.item.id));
    if(invalidChoice)throw new StructuralLevelUpError(t("CB.NativeAdvancementSupport.IsNotAnEligibleChoiceFor", { itemName: invalidChoice.item.name, ownerName: invalidChoice.owner.name }),{choiceName:invalidChoice.owner.name});

    this.#validateNonRepeatableDuplicates(draft, added, workflow);
    this.#validateProgressionChoicePolicy(draft, added, state, workflow);
    this.#validateEpicBoonEligibility(draft, added, state, workflow);
    this.#validateExplicitRequirements(draft, added, state, workflow);
    await this.#validateNativePrerequisites(draft, added, state, workflow);
    this.#validateRequiredAdvancementCounts(draft, state, workflow, new Set(added.map(item => item.id)), { validateManagedCounts, deferred });
    return { addedItemIds: added.map(item => item.id) };
  }

  static #validateGenericAbilityScoreImprovementItem(added, draft, workflow) {
    const invalid = added.find(item => NativeFeatChoiceGuard.isAbilityScoreImprovement(item));
    if (!invalid) return;

    throw new StructuralLevelUpError(
      t("CB.NativeAdvancementSupport.CannotBeSelectedFromTheFeat", { invalidName: invalid.name }),
      {
        title: t("CB.NativeAdvancementSupport.InvalidAbilityScoreImprovementSelection"),
        choiceName: invalid.name,
        reason: t("CB.NativeAdvancementSupport.TheAbilityScoreImprovementItemFrom"),
        diagnostic: `[Character Builder Level Up] ${draft.name} selected the generic Ability Score Improvement Item from the native Feat Browser during ${workflow}. The attempt was rejected so the native ASI assignment route can be chosen instead.`,
        actionLabel: t("CB.NativeAdvancementSupport.ChooseAbilityScoreImprovementFeat")
      }
    );
  }

  static #validateSpellChoices(draft, beforeItemIds) {
    const invalid = this.invalidSpellChoices(draft).find(({ owner, spell }) =>
      !beforeItemIds.has(owner.id) || !beforeItemIds.has(spell.id));
    if (!invalid) return;
    throw new StructuralLevelUpError(t("CB.NativeAdvancementSupport.InvalidNativeSpellChoice"), {
      title: t("CB.NativeAdvancementSupport.InvalidSpellFor", { ownerName: invalid.owner.name }),
      choiceName: invalid.spell.name,
      reason: this.spellRejectionMessage(invalid),
      actionLabel: t("CB.NativeAdvancementSupport.ChooseAnotherSpell"),
      concise: true
    });
  }

  static spellChoiceRule(owner, advancement, level) {
    const { configuration, type } = advancement ?? {};
    if (type !== "ItemChoice" || configuration?.type !== "spell") return null;
    const slot = configuration.choices?.[level];
    const restriction = configuration.restriction;
    const spellLevel = String(restriction?.level ?? "");
    if (!/^[0-9]$/.test(spellLevel) || !Number(slot?.count) || slot.replacement
      || !configuration.allowDrops || configuration.pool?.length || [...(restriction.list ?? [])].length
      || restriction.type || restriction.subtype) return null;
    const native = [...(restriction.school ?? [])];
    const source = NativeFeatChoiceGuard.sourceUuid(owner) ?? owner?.uuid;
    const schools = native.length ? native : SPELL_CHOICE_SCHOOLS[source]?.[advancement._id];
    return schools?.length ? { spellLevel: Number(spellLevel), schools } : null;
  }

  static isEligibleSpell(spell, rule) {
    return spell?.type === "spell" && Number(spell.system?.level) === rule.spellLevel
      && rule.schools.includes(spell.system?.school);
  }

  static spellRejectionMessage({ owner, spell, rule }) {
    const list = new Intl.ListFormat(game.i18n.lang, { type: "disjunction" });
    const school = key => {
      const label = globalThis.CONFIG?.DND5E?.spellSchools?.[key]?.label;
      return label ? game.i18n.localize(label) : ({ div: t("CB.NativeAdvancementSupport.Divination"), enc: t("CB.NativeAdvancementSupport.Enchantment") }[key] ?? key);
    };
    const actual = spell.system?.school;
    const description = actual && !rule.schools.includes(actual)
      ? t("CB.NativeAdvancementSupport.BelongsToTheSchool", { spellName: spell.name, actual: school(actual) })
      : t("CB.NativeAdvancementSupport.IsNotEligible", { spellName: spell.name });
    return t("CB.NativeAdvancementSupport.RequiresALevelSpellChooseAnother", { description, ownerName: owner.name, spellLevel: rule.spellLevel, schools: list.format(rule.schools.map(school)) });
  }

  static invalidSpellChoices(actor) {
    const invalid = [];
    for (const owner of actor.items) {
      for (const [advancementId, advancement] of Object.entries(readAdvancementRecords(owner))) {
        if (advancement?.type !== "ItemChoice") continue;
        for (const level of Object.keys(advancement.value?.added ?? {})) {
          invalid.push(...this.#invalidSpellsAt(actor, owner, advancementId, advancement, level));
        }
      }
    }
    return invalid;
  }

  static #invalidSpellsAt(actor, owner, advancementId, advancement, level) {
    const rule = this.spellChoiceRule(owner, advancement, level);
    if (!rule) return [];
    const origin = `${owner.id}.${advancementId}`;
    return Object.entries(advancement.value?.added?.[level] ?? {}).flatMap(([id, uuid]) => {
      const spell = actor.items.get(id);
      return spell?.type === "spell" && typeof uuid === "string"
        && spell.getFlag("dnd5e", "advancementOrigin") === origin && !this.isEligibleSpell(spell, rule)
        ? [{ owner, advancementId, advancement, level, spell, uuid, rule }] : [];
    });
  }

  static rejectCurrentSpellChoice(manager) {
    const flow = manager?.step?.flow;
    const native = flow?.advancement;
    if (native?.actor !== manager?.clone || !native?.item || typeof native.reverse !== "function") return null;
    const level = String(flow.level);
    const record = readAdvancementRecords(native.item)[native.id];
    const invalid = this.#invalidSpellsAt(manager.clone, native.item, native.id, record, level);
    if (!invalid.length) return null;
    return (async () => {
      for (const choice of invalid) {
        ui.notifications.warn(this.spellRejectionMessage(choice));
        // Same reversal the native ItemChoice uses for its Remove button.
        await native.reverse(flow.level, { uuid: choice.uuid });
      }
      if (manager.step?.flow === flow && manager.rendered) await flow.render();
    })();
  }

  static #validateNonRepeatableDuplicates(draft, added, workflow) {
    for (const item of added) {
      // Spell documents are acquisition records, not non-repeatable feature
      // options. Independent native grants must remain able to coexist.
      if (item.type === "spell" || NativeFeatChoiceGuard.isRepeatable(item)) continue;
      // Every sheet starts with the common Unarmed Strike, and a class or subclass can grant its own.
      if (item.type !== "feat" && this.#isRequiredGrant(draft, item)) continue;

      const sourceUuid = NativeFeatChoiceGuard.sourceUuid(item);
      const identifier = String(item.system?.identifier ?? "").trim();
      const subtype = String(item.system?.type?.subtype ?? "").trim();
      if (!sourceUuid && !identifier) continue;

      const duplicate = draft.items.find(other => {
        if (other.id === item.id || other.type !== item.type) return false;
        if (this.#isIndependentMulticlassFeature(draft, item, other)) return false;
        const otherSource = NativeFeatChoiceGuard.sourceUuid(other);
        if (sourceUuid && otherSource && sourceUuid === otherSource) return true;
        if (!identifier || identifier !== String(other.system?.identifier ?? "").trim()) return false;
        // Feats use identifier + subtype so mirrored PHB/SRD documents resolve
        // as the same option without relying on display name alone.
        if (item.type === "feat") {
          return subtype === String(other.system?.type?.subtype ?? "").trim();
        }
        return true;
      });
      if (!duplicate) continue;

      throw new StructuralLevelUpError(
        t("CB.NativeAdvancementSupport.CannotBeSelectedAgain", { itemName: item.name }),
        {
          choiceName: item.name,
          reason: t("CB.NativeAdvancementSupport.AlreadyOwnedThisOptionCannotBe"),
          diagnostic: `[Character Builder Level Up] ${draft.name} already owns the non-repeatable ${item.name} during ${workflow}.`
        }
      );
    }
  }


  /** Nobody chose an item of a required ItemGrant, so it is not a repeated choice. */
  static #isRequiredGrant(draft, item) {
    const [ownerId, advancementId] = String(item.getFlag?.("dnd5e", "advancementOrigin") ?? "").split(".");
    const record = ownerId && advancementId ? readAdvancementRecords(draft.items.get(ownerId))[advancementId] : null;
    return record?.type === "ItemGrant" && !record.configuration?.optional;
  }

  static #isIndependentMulticlassFeature(draft, item, other) {
    if (item.type !== "feat" || other.type !== "feat") return false;
    const itemCategory = String(item.system?.type?.value ?? "").trim();
    const otherCategory = String(other.system?.type?.value ?? "").trim();
    // Player-selectable Feats (including every +1 half-feat and Epic Boon)
    // remain globally non-repeatable. This exception is only for class-owned
    // progression resources such as each class's legitimate Spellcasting Item.
    if (itemCategory === "feat" || otherCategory === "feat") return false;
    const itemClass = this.#acquisitionClassIdentifier(draft, item);
    const otherClass = this.#acquisitionClassIdentifier(draft, other);
    return Boolean(itemClass && otherClass && itemClass !== otherClass);
  }

  static #acquisitionClassIdentifier(draft, item) {
    let current = item;
    const visited = new Set();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      if (current.type === "class") return String(current.system?.identifier ?? "") || null;
      if (current.type === "subclass") {
        const parent = current.system?.classIdentifier ?? current.system?.class?.identifier ?? current.system?.class;
        return parent ? String(parent) : null;
      }
      const grantOwnerId = current.getFlag(MODULE_ID, "itemGrantInstance")?.ownerItemId;
      const root = current.getFlag("dnd5e", "advancementRoot") ?? current.getFlag("dnd5e", "advancementOrigin");
      const [rootId] = String(root ?? "").split(".");
      const nextId = grantOwnerId || rootId;
      if (!nextId || nextId === current.id) break;
      current = draft.items.get(nextId);
    }
    const sourceItem = String(item.system?.sourceItem ?? "");
    const match = /^class:([^:]+)$/i.exec(sourceItem);
    return match?.[1] ?? null;
  }

  static #validateProgressionChoicePolicy(draft, added, state, workflow) {
    const settings = NativeFeatChoiceGuard.settings();
    if (settings.enableFeats && settings.enableAbilityScoreImprovement && settings.enableEpicBoons) return;

    const classIdentifier = String(state?.selectedClassIdentifier ?? "");
    const targetClassLevel = Number(state?.targetClassLevel ?? 0);
    if (!classIdentifier || !targetClassLevel) return;

    const addedById = new Map(added.map(item => [item.id, item]));
    for (const owner of draft.items) {
      if (!["class", "subclass"].includes(owner.type)) continue;
      if (owner.type === "class" && String(owner.system?.identifier ?? "") !== classIdentifier) continue;
      if (owner.type === "subclass") {
        const parent = owner.system?.classIdentifier ?? owner.system?.class?.identifier ?? owner.system?.class;
        if (parent && String(parent) !== classIdentifier) continue;
      }

      const advancements = owner.toObject().system?.advancement ?? {};
      for (const [advancementId, advancement] of Object.entries(advancements)) {
        if (advancement?.type !== "AbilityScoreImprovement") continue;
        if (Number(advancement.level ?? 0) !== targetClassLevel) continue;

        const choiceType = String(advancement.value?.type ?? "");
        if (choiceType === "asi" && !settings.enableAbilityScoreImprovement) {
          throw new StructuralLevelUpError(
            t("CB.NativeAdvancementSupport.ASI2IsNotAllowedFor"),
            {
              title: t("CB.NativeAdvancementSupport.ASI2NotAllowed"),
              choiceName: t("CB.NativeAdvancementSupport.ASI2"),
              reason: settings.enableFeats
                ? t("CB.NativeAdvancementSupport.TheGMDoesNotAllowASI")
                : t("CB.NativeAdvancementSupport.TheGMDoesNotAllowASI2"),
              diagnostic: `[Character Builder Level Up] ${draft.name} selected the generic two-point ASI while it was disabled during ${workflow} (${owner.name}.${advancementId}).`,
              concise: true,
              actionLabel: settings.enableFeats ? t("CB.NativeAdvancementSupport.SelectAnotherFeat") : t("CB.NativeAdvancementSupport.SelectAnotherOption")
            }
          );
        }

        if (choiceType !== "feat") continue;
        const selectedIds = this.#embeddedItemIds(advancement.value?.feat ?? advancement.value?.added ?? {}, draft);
        const selectedItems = [...selectedIds].map(id => addedById.get(id) ?? draft.items.get(id)).filter(Boolean);
        for (const feat of selectedItems) {
          if (feat.type !== "feat" || feat.system?.type?.value !== "feat") continue;
          const epicBoon = NativeFeatChoiceGuard.isEpicBoon(feat);
          if (epicBoon && !settings.enableEpicBoons) {
            throw new StructuralLevelUpError(
              t("CB.NativeAdvancementSupport.CannotBeSelected", { featName: feat.name }),
              {
                title: t("CB.NativeAdvancementSupport.EpicBoonNotAllowed"),
                choiceName: feat.name,
                reason: t("CB.NativeAdvancementSupport.TheGMDoesNotAllowEpic"),
                diagnostic: `[Character Builder Level Up] ${draft.name} selected Epic Boon ${feat.name} while Epic Boons were disabled during ${workflow}.`,
                concise: true,
                actionLabel: t("CB.NativeAdvancementSupport.SelectAnotherOption")
              }
            );
          }
          if (!epicBoon && !settings.enableFeats) {
            throw new StructuralLevelUpError(
              t("CB.NativeAdvancementSupport.CannotBeSelected", { featName: feat.name }),
              {
                title: t("CB.NativeAdvancementSupport.FeatNotAllowed"),
                choiceName: feat.name,
                reason: settings.enableAbilityScoreImprovement
                  ? t("CB.NativeAdvancementSupport.TheGMOnlyAllowsASI2")
                  : t("CB.NativeAdvancementSupport.TheGMDoesNotAllowFeats"),
                diagnostic: `[Character Builder Level Up] ${draft.name} selected Feat ${feat.name} while Feats were disabled during ${workflow}.`,
                concise: true,
                actionLabel: settings.enableAbilityScoreImprovement ? t("CB.NativeAdvancementSupport.ChooseASI2") : t("CB.NativeAdvancementSupport.SelectAnotherOption")
              }
            );
          }
        }
      }
    }
  }

  static #embeddedItemIds(value, draft) {
    const ids = new Set();
    const walk = node => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(walk);
      for (const [key, nested] of Object.entries(node)) {
        if (draft.items.get(key)) ids.add(key);
        walk(nested);
      }
    };
    walk(value);
    return ids;
  }

  static #validateEpicBoonEligibility(draft, added, state, workflow) {
    const projectedCharacterLevel = Number(state?.targetCharacterLevel ?? draft.system?.details?.level ?? 0);
    if (projectedCharacterLevel >= 19) return;

    const invalid = added.find(item => NativeFeatChoiceGuard.isEpicBoon(item));
    if (!invalid) return;
    throw new StructuralLevelUpError(
      t("CB.NativeAdvancementSupport.CannotBeSelected2", { invalidName: invalid.name }),
      {
        choiceName: invalid.name,
        reason: t("CB.NativeAdvancementSupport.EpicBoonFeatsRequireCharacterLevel", { projectedCharacterLevel }),
        diagnostic: `[Character Builder Level Up] ${draft.name} selected Epic Boon ${invalid.name} below character level 19 during ${workflow}.`
      }
    );
  }

  static #validateExplicitRequirements(draft, added, state, workflow) {
    for (const item of added) {
      const requirement = String(item.system?.requirements ?? "").trim();
      if (!requirement) continue;
      const missing = this.#missingRequirement(draft, requirement, state);
      if (!missing) continue;
      throw new StructuralLevelUpError(
        t("CB.NativeAdvancementSupport.CannotBeSelected3", { itemName: item.name }),
        {
          choiceName: item.name,
          reason: t("CB.NativeAdvancementSupport.MissingPrerequisite", { missing }),
          diagnostic: `[Character Builder Level Up] ${draft.name} failed ${item.name} requirement during ${workflow}: ${missing}.`
        }
      );
    }
  }

  static async #validateNativePrerequisites(draft, added, state, workflow) {
    for (const item of added) {
      const minimum = missingFeatLevel(item);
      if (minimum && Number(state?.targetCharacterLevel ?? draft.system?.details?.level ?? 0) < minimum) {
        throw new StructuralLevelUpError(t("CB.NativeAdvancementSupport.RequiresCharacterLevel", { itemName: item.name, minimum }), { choiceName:item.name });
      }
      const validator = item.system?.assertPrerequisites;
      if (typeof validator !== "function") continue;
      try {
        await validator.call(item.system, draft, {
          level: prerequisiteLevel(draft, item, state),
          showMessage: false,
          throwError: true
        });
      } catch (error) {
        throw new StructuralLevelUpError(
          t("CB.NativeAdvancementSupport.CannotBeSelected3", { itemName: item.name }),
          {
            choiceName: item.name,
            reason: this.#cleanNativeMessage(error?.message) || t("CB.NativeAdvancementSupport.OneOrMorePrerequisitesAreNot"),
            diagnostic: `[Character Builder Level Up] Native prerequisite validation failed for ${item.name} during ${workflow}: ${error?.message ?? error}`
          }
        );
      }
    }
  }

  static #validateRequiredAdvancementCounts(draft, state, workflow, addedItemIds = new Set(), { validateManagedCounts = true, deferred = [] } = {}) {
    const classIdentifier = String(state?.selectedClassIdentifier ?? "");
    const targetClassLevel = Number(state?.targetClassLevel ?? 0);
    if (!classIdentifier || !targetClassLevel) return;

    for (const owner of draft.items) {
      if (!["class", "subclass", "feat"].includes(owner.type)) continue;
      // A nested ItemChoice at level 0 is part of the creation of that feature
      // (for example Lessons of the First Ones or Blessed Warrior). Existing
      // features are not revalidated as if they had just been acquired on every
      // later class level; their later maintenance is handled by explicit
      // Level Up replacement flows.
      if (owner.type === "feat" && !addedItemIds.has(owner.id)) continue;
      if (owner.type === "class" && owner.system?.identifier !== classIdentifier) continue;
      if (owner.type === "subclass") {
        const parent = owner.system?.classIdentifier ?? owner.system?.class?.identifier ?? owner.system?.class;
        if (parent && parent !== classIdentifier) continue;
      }

      const advancements = owner.toObject().system?.advancement ?? {};
      for (const [advancementId, advancement] of Object.entries(advancements)) {
        if (advancement?.type !== "ItemChoice") continue;
        // Asked on the next screen, and checked again there.
        if (deferred.some(row => row.itemId === owner.id && row.advancementId === advancementId)) continue;
        if (!validateManagedCounts && ManagedAdvancementRegistry.isManagedRaw(owner, advancement, { classIdentifier })) continue;
        const choices = advancement.configuration?.choices ?? {};
        // Nested feature choices use their own level-0 bucket. Class and
        // subclass choices must use only the current target-level bucket;
        // never substitute a historical or level-0 row for a missing current
        // choice.
        const row = owner.type === "feat"
          ? choices["0"] ?? null
          : choices[String(targetClassLevel)] ?? null;
        const expected = Number(row?.count ?? 0);
        if (!expected) continue;

        // ItemChoices nested inside a newly-created feature use level 0. Class
        // and subclass ItemChoices use the actual class level as their key.
        const addedNode = advancement.value?.added ?? {};
        const selected = owner.type === "feat"
          ? this.#countEmbeddedIds(addedNode, draft)
          : this.#countEmbeddedIds(addedNode[String(targetClassLevel)] ?? addedNode, draft);
        if (selected >= expected) continue;

        const title = advancementName(advancement, owner.name || t("CB.NativeAdvancementSupport.RequiredAdvancementChoice"));
        throw new StructuralLevelUpError(
          t("CB.NativeAdvancementSupport.WasNotCompletedSafely", { title }),
          {
            choiceName: title,
            reason: (selected === 1 ? tn("CB.NativeAdvancementSupport.ExpectedSelectionsButOnlyValidSelection", expected, { expected, selected }) : tn("CB.NativeAdvancementSupport.ExpectedSelectionsButOnlyValidSelections", expected, { expected, selected })),
            diagnostic: `[Character Builder Level Up] ${owner.name}.${advancementId} is incomplete during ${workflow}: expected ${expected}, found ${selected}.`
          }
        );
      }
    }
  }

  static #countEmbeddedIds(value, draft) {
    const ids = new Set();
    const walk = node => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(walk);
      for (const [key, nested] of Object.entries(node)) {
        if (draft.items.get(key)) ids.add(key);
        walk(nested);
      }
    };
    walk(value);
    return ids.size;
  }

  /** What an option's written requirement still needs, or nothing. For screens that show an option before it is chosen. */
  static missingRequirement(actor, item, targetCharacterLevel) {
    const requirement = String(item.system?.requirements ?? "").trim();
    return requirement ? this.#missingRequirement(actor, requirement, { targetCharacterLevel }) : null;
  }

  static #missingRequirement(draft, requirement, state) {
    const normalized = requirement.toLowerCase();
    const armor = new Set(Array.from(draft.system?.traits?.armorProf?.value ?? []));
    const weapons = new Set(Array.from(draft.system?.traits?.weaponProf?.value ?? []));
    const identifiers = new Set(draft.items.map(item => String(item.system?.identifier ?? "")).filter(Boolean));

    const armorChecks = [
      [/medium armor training/i, "med", t("CB.NativeAdvancementSupport.MediumArmorTraining")],
      [/heavy armor training/i, "hvy", t("CB.NativeAdvancementSupport.HeavyArmorTraining")],
      [/light armor training/i, "lgt", t("CB.NativeAdvancementSupport.LightArmorTraining")],
      [/shield training/i, "shl", t("CB.NativeAdvancementSupport.ShieldTraining")]
    ];
    for (const [pattern, key, label] of armorChecks) {
      if (pattern.test(requirement) && !armor.has(key)) return label;
    }

    if (/martial weapon training/i.test(requirement) && !weapons.has("mar")) return t("CB.NativeAdvancementSupport.MartialWeaponTraining");
    if (/simple weapon training/i.test(requirement) && !weapons.has("sim")) return t("CB.NativeAdvancementSupport.SimpleWeaponTraining");

    if (/spellcasting or pact magic/i.test(requirement)
      && !identifiers.has("spellcasting") && !identifiers.has("pact-magic")) {
      return t("CB.NativeAdvancementSupport.SpellcastingOrPactMagicFeature");
    }
    if (/\bspellcasting\b/i.test(requirement) && !/or pact magic/i.test(requirement)
      && !identifiers.has("spellcasting")) return t("CB.NativeAdvancementSupport.SpellcastingFeature");
    if (/\bpact magic\b/i.test(requirement) && !/spellcasting or/i.test(requirement)
      && !identifiers.has("pact-magic")) return t("CB.NativeAdvancementSupport.PactMagicFeature");

    const levelMatch = normalized.match(/level\s+(\d+)\+?/i);
    if (levelMatch && Number(state?.targetCharacterLevel ?? 0) < Number(levelMatch[1])) {
      return t("CB.NativeAdvancementSupport.CharacterLevel", { levelMatch: levelMatch[1] });
    }
    return null;
  }

  static #cleanNativeMessage(message) {
    return String(message ?? "")
      .replace(/^\[[^\]]+\]\s*/, "")
      .replace(/^.*? must /i, `${t("CB.NativeAdvancementSupport.TheCharacterMust")} `)
      .trim();
  }

}

export function prerequisiteLevel(draft, item, state) {
  const level = Number(state?.targetCharacterLevel ?? draft.system?.details?.level ?? 0);
  if (level !== 13 || Number(state?.targetClassLevel) !== 13 || state?.selectedClassIdentifier !== "ranger"
    || Number(item.system?.prerequisites?.level) !== 14 || item.system?.identifier !== "relentless-hunter") return level;
  const [owner,id] = String(item.flags?.dnd5e?.advancementOrigin ?? "").split(".");
  const cls = draft.items.get(owner);
  const source = cls?.flags?.[MODULE_ID]?.rulesSourceUuid || cls?.flags?.dnd5e?.sourceId || cls?._stats?.compendiumSource;
  if (cls?.type !== "class" || cls.system.identifier !== "ranger" ||
    !["Compendium.dnd5e.classes24.Item.phbrgrRanger0000","Compendium.dnd-players-handbook.classes.Item.phbrgrRanger0000"].includes(source)) return level;
  const uuid = source.replace("phbrgrRanger0000","phbrgrRelentless");
  const step = readAdvancementRecords(cls)[id];
  const granted = step?.value?.added?.[item.id];
  if (item.flags?.dnd5e?.sourceId && item.flags.dnd5e.sourceId !== uuid) return level;
  // PHB 2024 / SRD 5.2 ship a mandatory level-13 grant with a level-14 prerequisite.
  // Scope the level override to this validator call. All other prerequisites still run.
  return granted === uuid && step?.type === "ItemGrant" && Number(step.level)===13 &&
    !step.configuration?.optional && Object.values(step.configuration?.items ?? {}).some(r=>r.uuid===uuid && !r.optional) ? 14 : level;
}
