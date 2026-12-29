import { isChoiceProblem, optionError } from "../utils/errors.mjs"; import { badgesToShow } from "../utils/badge-text.mjs";
import { targetRules, bindings, manualTarget, requirements, invocationRetargets } from "./invocation-targets.mjs";
import { ensureSteed } from "./warcraft-steed-compatibility.mjs";
import { classListOptions } from "./warcraft-content-compatibility.mjs";
import { invocationLevels } from "./invocation-acquisition.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { AdditionalCantripEntitlementService } from "./additional-cantrip-entitlement-service.mjs";
import { SubclassCantripReconciliationService } from "./subclass-cantrip-reconciliation-service.mjs";
import { eligibleWarcraftSpell } from "./warcraft-progression-service.mjs";
import { writeAdvancementValue, readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { AdditionalNativeSpellProgressionService } from "./additional-native-spell-progression-service.mjs";
import { MODULE_ID, WIZARD_SCHOOLS } from "../constants.mjs";
import { LevelUpDraftManager } from "./level-up-draft-manager.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { AdvancementChoiceAnnotationService } from "./advancement-choice-annotation-service.mjs";
import { ItemGrantIntegrityService } from "./item-grant-integrity-service.mjs";
import { LevelUpFeatureService } from "./level-up-feature-service.mjs";
import { SubclassSpellcastingService } from "./subclass-spellcasting-service.mjs";
import { FeatureSpellOwnershipService } from "./feature-spell-ownership-service.mjs";
import { NativeAdvancementSupportService, StructuralLevelUpError } from "./native-advancement-support-service.mjs";
import { PactOfTheTomeService } from "./pact-of-the-tome-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { MetamagicService } from "./metamagic-service.mjs";
import { ManagedFeatureAdvancementBridge } from "./managed-feature-advancement-bridge.mjs";
import { WarlockProjectedCantripService } from "./warlock-projected-cantrip-service.mjs";
import { SpellcastingRulesService } from "./spellcasting-rules-service.mjs";
import { PreparedSpellLimitService } from "./prepared-spell-limit-service.mjs";
import { SpellPreparationCadenceService } from "./spell-preparation-cadence-service.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { AgonizingBlastBindingService } from "./agonizing-blast-binding-service.mjs";
import { AlwaysPreparedSpellReconciliationService } from "./always-prepared-spell-reconciliation-service.mjs";
import { NativeFeatureCompatibilityService } from "./native-feature-compatibility-service.mjs";
import { SourceFeatChoiceService } from "./source-feat-choice-service.mjs";
import { ArchcasterPreparationService } from "./archcaster-preparation-service.mjs";
import { NativeItemChoiceService } from "./native-item-choice-service.mjs";
import { AdvancementCompletionGateService } from "./advancement-completion-gate-service.mjs";
import { ManagedItemChoiceLedgerService } from "./managed-item-choice-ledger-service.mjs";
import {
  advancementName, itemPrerequisiteIndex, itemPrerequisiteKeys, itemPrerequisiteLabel, itemPrerequisites,
  meetsItemPrerequisites, orderItemPrerequisites
} from "../utils/advancement-utils.mjs";
import { InvocationChoiceService } from "./invocation-choice-service.mjs";
import { independentSource, isCastCopy, knownSpellNotes, spellSourceLabel } from "../utils/spell-source.mjs";

const TOME_CHANNEL = "pact-of-the-tome";

export class LevelUpRulesService {
  static async buildContext(sourceActor, draft, registry) {
    const state = LevelUpDraftManager.getState(draft);
    if (!state.nativeComplete) return this.#emptyContext("Complete Class Progression first.");
    const cls = draft.items.get(state.selectedClassId);
    if (!cls) return this.#emptyContext("The advanced Class could not be found.");

    const identifier = cls.system?.identifier;
    const oldClassLevel = Number(state.sourceClassLevel ?? Math.max(0, Number(cls.system?.levels ?? 1) - 1));
    const newClassLevel = Number(state.targetClassLevel ?? cls.system?.levels ?? 1);
    const classProgression = String(cls.system?.spellcasting?.progression ?? "none");
    // A subclass can introduce spellcasting to a martial class. Do not override
    // a casting class's own preparation model with unrelated subclass metadata.
    const subclassCaster = classProgression === "none"
      ? SubclassSpellcastingService.find(draft, identifier)
      : null;
    const model = subclassCaster ? "limited" : this.#modelFor(cls);
    const progression = subclassCaster?.progression ?? classProgression;
    const oldMaximumSpellLevel = this.#maximumSpellLevel(progression, oldClassLevel, sourceActor);
    const maximumSpellLevel = this.#maximumSpellLevel(progression, newClassLevel, draft);
    const nativeAvailableLevels = AdditionalNativeSpellProgressionService.isAdditionalRegistered(progression)
      ? new Set(AdditionalNativeSpellProgressionService.availableSpellLevels(progression, newClassLevel, draft))
      : null;
    const spellList = subclassCaster
      ? await SubclassSpellcastingService.spellList(subclassCaster, draft, newClassLevel)
      : { type: "class", identifier };
    const baseSpellPool = progression === "none" || !spellList ? []
      : (await this.#classSpellPool(spellList.identifier, registry, spellList.type, draft)).filter(spell => eligibleWarcraftSpell(draft, spell));
    const spellListIssue = subclassCaster && !baseSpellPool.length
      ? `Unable to resolve an eligible spell list for ${subclassCaster.subclass.name}. Register a D&D5e subclass spell list, provide an explicit spell-list source in its granted Spellcasting feature, or configure a class spell list. Character Builder will not guess which spells are legal.`
      : "";
    let spellPool = baseSpellPool;
    const magicalSecretsActive = identifier === "bard" && LevelUpFeatureService.magicalSecretsActive(draft, newClassLevel);
    if (magicalSecretsActive) spellPool = (await LevelUpFeatureService.magicalSecretsPool(registry,draft)).filter(spell => eligibleWarcraftSpell(draft, spell));
    const contextualChoices = SubclassCantripReconciliationService.records(draft, subclassCaster);
    if (contextualChoices.length > 1) throw new Error("Multiple subclass cantrip choices overlap the same progression; review the source definitions.");
    const contextualChoice = contextualChoices[0];
    const contextualList = contextualChoice?.descriptor;
    const cantripSource = contextualList
      ? (await this.#classSpellPool(contextualList.listIdentifier, registry, contextualList.listType, draft)).filter(spell => eligibleWarcraftSpell(draft, spell))
      : baseSpellPool;
    const cantripPool = registry.preferOptions(cantripSource.filter(option => Number(option.system?.level ?? 0) === 0));
    const leveledPool = registry.preferOptions(spellPool.filter(option => {
      const level = Number(option.system?.level ?? 0);
      return level > 0 && level <= maximumSpellLevel
        && (!nativeAvailableLevels || nativeAvailableLevels.has(level));
    }));
    const bardBaseSpellIdentifiers = identifier === "bard"
      ? new Set((await LevelUpFeatureService.bardBasePool(registry,draft)).map(option => option.identifier))
      : new Set();
    if (magicalSecretsActive) {
      for (const option of leveledPool) {
        option.magicalSecretsEligible = !bardBaseSpellIdentifiers.has(option.identifier);
        option.eligibilityBadge = option.magicalSecretsEligible ? "Magical Secrets" : "";
      }
    }
    const existingSpells = draft.items.filter(item => item.type === "spell");
    const existingNormalClassSpells = existingSpells.filter(item => this.#isNormalClassSpell(item, cls));
    const existingIdentifiers = new Set(existingNormalClassSpells
      .map(item => item.system?.identifier)
      .filter(Boolean));
    const existingNormalByIdentifier = new Map(existingNormalClassSpells
      .map(item => [String(item.system?.identifier ?? ""), item])
      .filter(([key]) => Boolean(key)));
    const unavailableChoiceInfo = new Map();
    for (const spell of existingSpells) {
      const spellIdentifier = String(spell.system?.identifier ?? "");
      if (!spellIdentifier || this.#spellClassIdentifier(spell, draft) !== identifier) continue;
      unavailableChoiceInfo.set(spellIdentifier, this.#spellUnavailableReason(draft, spell));
    }
    // Another source may bring the same spell: the player sees that, and still may choose it.
    const knownNotes = knownSpellNotes(draft, { exclude: item => Boolean(state.transactionId)
      && item.getFlag?.(MODULE_ID, "levelUpSpell")?.transactionId === state.transactionId });
    for (const option of [...cantripPool, ...leveledPool]) option.knownNote = knownNotes.get(option.identifier) ?? "";
    const stateChoices = state.additionalChoices ?? {};
    const storedPreparedReconciliations = state.alwaysPreparedSpellReconciliation?.items ?? [];
    const preparedReconciliationPlans = state.additionalComplete
      ? storedPreparedReconciliations
      : AlwaysPreparedSpellReconciliationService.preview(draft, {
        context: "levelUp",
        state,
        classItem: cls
      });
    // Classes that prepare from their whole list fill their places here too, so a spell
    // that a feature now keeps Always Prepared frees its place in the same way.
    const releasedPreparedSpells = preparedReconciliationPlans
      .filter(row => row.normalSelectionReleased || SpellPreparationCadenceService.allowsLongRest(cls)
        && row.classIdentifier === identifier && Number(row.previousPrepared) === SpellPreparationPolicyService.PREPARED);
    const releasedPreparedSpellItemIds = new Set(
      releasedPreparedSpells.map(row => row.spellItemId ?? row.canonicalItemId).filter(Boolean)
    );
    const releasedPreparedSpellCount = releasedPreparedSpellItemIds.size;
    const automaticItemGrants = foundry.utils.deepClone(
      state.itemGrantIntegrity?.items ?? state.itemGrantReconciliation?.items ?? []
    ).filter(row => this.#grantBelongsToSelectedProgression(draft, row, cls))
      .map(row => ({
        ...row,
        badges: badgesToShow(AdvancementChoiceAnnotationService.getBadges(draft.items.get(row.itemId)))
      }));
    const automaticAdvancementSummaries = this.#automaticAdvancementSummaries(draft, cls, newClassLevel, state);
    const selectedCantripSet = new Set(stateChoices.cantrips ?? []);
    const selectedSpellSet = new Set(stateChoices.spells ?? []);
    const selectedSavantSet = new Set(stateChoices.savantSpells ?? []);
    const selectedReplacementIdentifier = stateChoices.spellReplacement?.addIdentifier ?? "";
    const replacementSet = new Set(selectedReplacementIdentifier ? [selectedReplacementIdentifier] : []);

    const oldCantrips = subclassCaster
      ? 0
      : this.#scaleValue(cls, oldClassLevel, { identifier: "cantrips-known", title: "cantrips known" });
    const newCantrips = subclassCaster
      ? 0
      : this.#scaleValue(cls, newClassLevel, { identifier: "cantrips-known", title: "cantrips known" });
    const cantripCount = subclassCaster
      ? Math.max(0, LevelUpFeatureService.subclassCasterCantripCount(subclassCaster, oldClassLevel, newClassLevel)
        - SubclassCantripReconciliationService.nativeCoverage(draft, contextualChoice, newClassLevel))
      : Math.max(0, newCantrips - oldCantrips - CantripAcquisitionService.baseCoverage(draft,cls,newClassLevel,newCantrips-oldCantrips,AdditionalCantripEntitlementService.grants(draft,cls)));
    const knownCantrips=CantripAcquisitionService.known(draft,cls,{exclude:item=>Boolean(state.transactionId)&&item.getFlag?.(MODULE_ID,"levelUpSpell")?.transactionId===state.transactionId});
    const cantripOptions = cantripPool
      .map(option => {
        const decorated=this.#decorateSpellOption(option,selectedCantripSet,knownCantrips,unavailableChoiceInfo);
        return knownCantrips.has(option.identifier)?{...decorated,checked:false,disabled:true,disabledReason:unavailableChoiceInfo.get(option.identifier)??"Already known."}:decorated;
      });

    let spellCount = 0;
    let automaticSpells = [];
    let rangerPreparationIncrease = 0;
    const additionalPreparedList = AdditionalNativeSpellProgressionService.hasPreparedClassList(cls);
    const replacesOneAtLongRest = SpellPreparationCadenceService.replacesOneAtLongRest(cls);
    // A class that changes its spells after a Long Rest may leave places empty. Any other class learns them all now.
    const preparesAtLongRest = !subclassCaster && ["fullList", "spellbook"].includes(model)
      && SpellPreparationCadenceService.allowsLongRest(cls);
    const needsPreparationIncrease = preparesAtLongRest || additionalPreparedList;
    const preparationOwner = subclassCaster?.subclass ?? cls;
    const preparationBonus = model === "limited" || needsPreparationIncrease
      ? ArchcasterPreparationService.preparedIncrease(sourceActor.items.find(item => item.type === preparationOwner.type
        && item.system?.identifier === preparationOwner.system?.identifier), sourceActor, preparationOwner, draft)
      : { count: 0, conditional: 0 };
    if (model === "fullList") {
      automaticSpells = leveledPool.filter(option => !existingIdentifiers.has(option.identifier));
      if (needsPreparationIncrease) {
        const oldPrepared = this.#scaleValue(cls, oldClassLevel, { identifier: "max-prepared", title: "max prepared" });
        const newPrepared = this.#scaleValue(cls, newClassLevel, { identifier: "max-prepared", title: "max prepared" });
        rangerPreparationIncrease = Math.max(0, newPrepared - oldPrepared) + preparationBonus.count
          + (preparesAtLongRest ? releasedPreparedSpellCount : 0);
        spellCount = rangerPreparationIncrease;
      }
    } else if (model === "limited") {
      if (subclassCaster) {
        spellCount = LevelUpFeatureService.subclassCasterPreparedCount(subclassCaster, oldClassLevel, newClassLevel);
      } else {
        const oldPrepared = this.#scaleValue(cls, oldClassLevel, { identifier: "max-prepared", title: "max prepared" });
        const newPrepared = this.#scaleValue(cls, newClassLevel, { identifier: "max-prepared", title: "max prepared" });
        spellCount = Math.max(0, newPrepared - oldPrepared);
      }
    } else if (model === "spellbook") {
      spellCount = oldClassLevel === 0 ? 6 : 2;
    }
    if (model === "limited") spellCount += releasedPreparedSpellCount + preparationBonus.count;

    // The new level gives as many choices as there are free places, so a sheet that was left with
    // empty places is filled now, and one above its limit keeps its spells and gains no place.
    const placeLimit = model === "limited" || preparesAtLongRest
      ? this.#preparedLimit(draft, cls, subclassCaster, newClassLevel) : 0;
    const placed = new Set(this.#placedSpells(draft, identifier, leveledPool, { learned: model === "limited" })
      .filter(item => !releasedPreparedSpellItemIds.has(item.id)).map(item => String(item.system?.identifier || item.id)));
    const freePlaces = Math.max(0, placeLimit - placed.size);
    // Once the choices are on the draft they hold their places, so the number asked is the saved one.
    const askedPlaces = state.additionalComplete ? stateChoices.spellPlaces ?? spellCount : null;
    if (placeLimit && model !== "spellbook") {
      spellCount = askedPlaces ?? freePlaces;
      if (model === "fullList") rangerPreparationIncrease = spellCount;
    }

    const rangerAlwaysPreparedIdentifiers = preparesAtLongRest && model === "fullList"
      ? new Set(existingSpells.filter(spell =>
        this.#spellClassIdentifier(spell, draft) === identifier
        && (Number(spell.system?.prepared ?? 0) === SpellPreparationPolicyService.ALWAYS_PREPARED
          || (spell.getFlag(MODULE_ID, "featureSpellOwners") ?? []).some(owner => owner?.alwaysPrepared)))
        .map(spell => String(spell.system?.identifier ?? "")).filter(Boolean))
      : new Set();
    if (preparesAtLongRest && model === "fullList") {
      for (const spellIdentifier of rangerAlwaysPreparedIdentifiers) selectedSpellSet.delete(spellIdentifier);
    }
    const spellOptions = needsPreparationIncrease && model === "fullList"
      ? leveledPool.map(option => {
        const existing = existingNormalByIdentifier.get(option.identifier) ?? null;
        const featureAlwaysPrepared = rangerAlwaysPreparedIdentifiers.has(String(option.identifier));
        const checked = !featureAlwaysPrepared && selectedSpellSet.has(option.identifier);
        const state = Number(existing?.system?.prepared ?? SpellPreparationPolicyService.UNPREPARED);
        const alreadyPrepared = state === SpellPreparationPolicyService.PREPARED
          || state === SpellPreparationPolicyService.ALWAYS_PREPARED;
        const disabled = featureAlwaysPrepared || alreadyPrepared;
        return {
          ...option,
          checked,
          disabled: !checked && disabled,
          disabledReason: featureAlwaysPrepared
            ? `Always Prepared by a ${cls.name} class or subclass feature; it does not consume an ordinary preparation slot.`
            : alreadyPrepared
              ? `Already prepared; choose an ordinary unprepared ${cls.name} spell for the new preparation slot.`
              : "",
          levelLabel: this.#levelLabel(option.system?.level),
          school: option.system?.school ?? ""
        };
      })
      : leveledPool.map(option => this.#decorateSpellOption(
        option,
        selectedSpellSet,
        new Set([...selectedSavantSet, ...replacementSet]),
        unavailableChoiceInfo
      ));

    // The enabled sources can have fewer spells than places. Never ask for more than there is.
    if (placeLimit && model !== "spellbook" && askedPlaces === null) {
      spellCount = Math.min(spellCount, spellOptions.filter(option => option.checked || !option.disabled).length);
      if (model === "fullList") rangerPreparationIncrease = spellCount;
    }

    const savant = await this.#wizardSavantContext(draft, cls, spellPool, existingIdentifiers, registry, {
      oldClassLevel,
      newClassLevel,
      oldMaximumSpellLevel,
      maximumSpellLevel,
      selected: stateChoices.savantSpells ?? []
    });

    for (const group of savant.groups) {
      for (const option of group.items) {
        option.disabled = !option.checked && (selectedSpellSet.has(option.identifier) || replacementSet.has(option.identifier));
        option.disabledReason = option.disabled ? "Already selected through another spell choice." : "";
      }
    }
    savant.levelGroups = this.#groupSpellsByLevel(savant.groups.flatMap(group => group.items), registry);

    const preparation = preparesAtLongRest && model === "spellbook"
      ? this.#spellbookPreparation(draft, cls, registry, {
        places: state.additionalComplete ? stateChoices.spellPlaces ?? 0 : freePlaces, conditional: preparationBonus.conditional,
        newSpells: [...spellOptions, ...savant.groups.flatMap(group => group.items)],
        selected: new Set(stateChoices.preparedSpells ?? [])
      })
      : { active: false, places: 0, selectedCount: 0, levelGroups: [] };

    // The class text decides. The table covers a copied class whose text says it in another way.
    const cantripReplacementClasses = new Set(["bard", "sorcerer", "warlock"]);
    const cantripReplacement = oldClassLevel > 0 && (cantripReplacementClasses.has(identifier) || subclassCaster || SpellcastingRulesService.swapsCantrip(cls))
      ? this.#cantripReplacementContext(draft, identifier, cantripPool, stateChoices, new Set(selectedCantripSet), {
        excludedIdentifiers: subclassCaster?.identifier === "arcane-trickster" ? new Set(["mage-hand"]) : new Set(),
        unavailableChoiceInfo
      })
      : { available: false, existing: [], options: [], removeId: "", addIdentifier: "" };
    const fixedCantripConflicts=CantripAcquisitionService.fixedConflicts(draft,cls);
    cantripReplacement.reason = subclassCaster?.subclass.name ?? cls.name;
    cantripReplacement.note = `Gaining ${cls.name} level ${newClassLevel} lets you swap one cantrip for another.`;
    cantripReplacement.conflictNote=cantripReplacement.available&&fixedCantripConflicts.length
      ? `A mandatory feature also grants ${fixedCantripConflicts.join(", ")}. If replacing an earlier elective cantrip is allowed, use the replacement below; mandatory grants are protected.` : "";

    const invocations = identifier === "warlock"
      ? await this.#invocationContext(draft, cls, registry, stateChoices)
      : this.#emptyInvocationContext();
    const metamagic = identifier === "sorcerer"
      ? await MetamagicService.buildContext(draft, cls, registry, {
        oldClassLevel,
        newClassLevel,
        stateChoices
      })
      : MetamagicService.emptyContext();
    const tomeOption = invocations.options.find(option => option.identifier === PactOfTheTomeService.INVOCATION_IDENTIFIER) ?? null;
    const currentTome = PactOfTheTomeService.findInvocation(draft);
    const currentTomeSelection = currentTome ? PactOfTheTomeService.currentSelection(draft, currentTome.id) : null;
    const tomeSelectedInState = Boolean(tomeOption && [
      ...(stateChoices.invocationSelections ?? []).map(row => row.uuid),
      stateChoices.invocationReplacement?.uuid
    ].filter(Boolean).includes(tomeOption.uuid));
    const tomeNeedsInitialConfiguration = Boolean(currentTome
      && ((currentTomeSelection?.cantrips?.length ?? 0) !== PactOfTheTomeService.CANTRIP_COUNT
        || (currentTomeSelection?.rituals?.length ?? 0) !== PactOfTheTomeService.RITUAL_COUNT));
    const pactOfTheTome = identifier === "warlock" && (tomeOption || currentTome)
      ? await PactOfTheTomeService.buildContext(draft, registry, {
        mode: "acquisition",
        forceActive: true,
        invocationOption: tomeOption,
        selectedCantrips: stateChoices.pactOfTheTome?.cantrips ?? [],
        selectedRituals: stateChoices.pactOfTheTome?.rituals ?? [],
        pendingPreparedIdentifiers: [...selectedCantripSet, ...selectedSpellSet],
        transactionId: state.transactionId,
        classItem: cls
      })
      : { active: false, complete: true, cantripGroups: [], ritualGroups: [] };
    pactOfTheTome.visible = Boolean(tomeSelectedInState || tomeNeedsInitialConfiguration);
    pactOfTheTome.selectedInState = tomeSelectedInState;
    pactOfTheTome.needsInitialConfiguration = tomeNeedsInitialConfiguration;
    pactOfTheTome.existingInvocationItemId = currentTome?.id ?? null;
    if (invocations.advancementId) {
      invocations.targetCantrips = await this.#eligibleWarlockCantrips(draft, [
        ...cantripOptions.map(option => ({ ...option, pendingChannel: "new-cantrip" })),
        ...cantripReplacement.options.map(option => ({ ...option, pendingChannel: "cantrip-replacement" })),
        ...pactOfTheTome.cantripGroups.flatMap(group => group.items).map(option => ({ ...option, pendingChannel: TOME_CHANNEL }))
      ], new Set([
        ...selectedCantripSet,
        ...(cantripReplacement.addIdentifier ? [cantripReplacement.addIdentifier] : []),
        ...(pactOfTheTome.visible ? stateChoices.pactOfTheTome?.cantrips ?? [] : [])
      ]));
      invocations.targetRows = this.#invocationTargetRows(draft, draft.items.filter(item => this.#isInvocation(item)),
        invocations.targetCantrips, stateChoices.invocationTargets ?? {});
      invocations.owned = this.#ownedInvocations(draft, invocations);
    }

    const replacement = model === "limited" && oldClassLevel > 0
      ? this.#spellReplacementContext(
        draft,
        identifier,
        leveledPool,
        stateChoices,
        new Set([...selectedSpellSet, ...selectedSavantSet]),
        unavailableChoiceInfo,
        releasedPreparedSpellItemIds
      )
      : { available: false, existing: [], options: [], removeId: "", addIdentifier: "" };
    const features = await LevelUpFeatureService.buildContext(draft, cls, registry, {
      oldClassLevel,
      newClassLevel,
      maximumSpellLevel,
      pendingSpellOptions: [...spellOptions, ...savant.groups.flatMap(group => group.items)]
    });

    const automaticGroups = registry.groupOptions(automaticSpells.map(option => ({
      ...option,
      checked: true,
      levelLabel: this.#levelLabel(option.system?.level)
    })));

    const sourceFeats = await SourceFeatChoiceService.buildContext(draft, registry);
    const nativeChoices = await NativeItemChoiceService.buildContext(draft, cls, registry, newClassLevel);
    this.#addBlockImages(draft, cls, [savant, invocations, metamagic, features.wildShape, features.land, ...features.spellSections,
      ...features.targetSpellSections, ...features.replacementSections, ...features.optionSections]);
    const hasChoices = Boolean(spellListIssue) || sourceFeats.active || nativeChoices.active || cantripCount > 0 || spellCount > 0 || preparation.active || savant.count > 0 || invocations.count > 0
      || replacement.available || cantripReplacement.available || invocations.replacement.available || features.hasChoices
      || pactOfTheTome.visible || metamagic.active;
    const hasAutomatic = automaticSpells.length > 0 || automaticItemGrants.length > 0
      || automaticAdvancementSummaries.length > 0 || preparedReconciliationPlans.length > 0
      || features.hasAutomatic;
    const requiredSpellSelections = cantripCount + spellCount + savant.count;
    const selectedSpellSelections = selectedCantripSet.size + selectedSpellSet.size + selectedSavantSet.size;
    const duplicateSelectionCount = this.#duplicateCount([
      ...selectedCantripSet,
      ...selectedSpellSet,
      ...selectedSavantSet,
      ...(selectedReplacementIdentifier ? [selectedReplacementIdentifier] : []),
      ...(stateChoices.cantripReplacement?.addIdentifier ? [stateChoices.cantripReplacement.addIdentifier] : [])
    ]);
    const openPlaces = preparesAtLongRest && model === "fullList" ? Math.max(0, spellCount - selectedSpellSet.size) : 0;
    const baseSelectionComplete = selectedSpellSelections === requiredSpellSelections - openPlaces && duplicateSelectionCount === 0;
    const tomeSelectionComplete = !pactOfTheTome.visible || pactOfTheTome.complete;
    const spellReplacementComplete = Boolean(replacement.removeId) === Boolean(replacement.addIdentifier);
    const cantripReplacementComplete = Boolean(cantripReplacement.removeId) === Boolean(cantripReplacement.addIdentifier);

    return {
      className: cls.name,
      classImg: cls.img,
      spellImg: preparationOwner.img,
      classIdentifier: identifier,
      oldClassLevel,
      newClassLevel,
      characterLevel: Number(state.targetCharacterLevel),
      model,
      progression,
      maximumSpellLevel,
      spellListIssue,
      spellListSource: spellList?.source ?? "",
      cantripCount,
      spellCount,
      rangerPreparationIncrease,
      placesAreOptional: preparesAtLongRest,
      preparedLimit: placeLimit,
      preparation,
      isRangerPreparationIncrease: replacesOneAtLongRest && model === "fullList" && rangerPreparationIncrease > 0,
      isFullListPreparationIncrease: needsPreparationIncrease && model === "fullList"
        && rangerPreparationIncrease + preparationBonus.conditional > 0,
      hasSpellSelection: spellCount + (model === "spellbook" ? 0 : preparationBonus.conditional) > 0,
      preparationBonus: { ...preparationBonus, ownerId: preparationOwner.id },
      releasedPreparedSpellCount,
      releasedPreparedSpells,
      preparedReconciliationCount: preparedReconciliationPlans.length,
      selectedCantripCount: (stateChoices.cantrips ?? []).length,
      selectedSpellCount: selectedSpellSet.size,
      requiredSpellSelections,
      selectedSpellSelections,
      spellSelectionComplete: !spellListIssue && baseSelectionComplete && spellReplacementComplete && cantripReplacementComplete
        && features.complete && tomeSelectionComplete && metamagic.complete && !sourceFeats.active && nativeChoices.complete,
      duplicateSelectionCount,
      cantripGroups: registry.groupOptions(cantripOptions),
      cantripLevelGroups: this.#groupSpellsByLevel(cantripOptions, registry),
      spellGroups: registry.groupOptions(spellOptions),
      spellLevelGroups: this.#groupSpellsByLevel(spellOptions, registry),
      automaticGroups,
      automaticCount: automaticSpells.length,
      automaticItemGrants,
      automaticItemGrantCount: automaticItemGrants.length,
      automaticAdvancementSummaries,
      automaticAdvancementSummaryCount: automaticAdvancementSummaries.length,
      savant,
      invocations,
      metamagic,
      prerequisiteItems: JSON.stringify([...draft.items].map(item => ({
        id: item.id, keys: itemPrerequisiteKeys(item)
      }))),
      pactOfTheTome,
      sourceFeats,
      nativeChoices,
      hasCantripSwap: cantripReplacement.available || nativeChoices.cantripSwaps.length > 0,
      replacement,
      cantripReplacement,
      features,
      subclassCaster: subclassCaster ? {
        identifier: subclassCaster.identifier,
        name: subclassCaster.subclass?.name,
        itemId: subclassCaster.subclass?.id,
        ability: subclassCaster.ability,
        sourceItem: subclassCaster.sourceItem
      } : null,
      magicalSecrets: {
        active: magicalSecretsActive,
        featureItemId: this.#featureByIdentifier(draft, "magical-secrets")?.id ?? null,
        bardBaseSpellIdentifiers: [...bardBaseSpellIdentifiers]
      },
      hasChoices,
      hasAutomatic,
      complete: Boolean(state.additionalComplete),
      noAdditionalWork: !hasChoices && !hasAutomatic,
      cantripScaling: {
        characterLevel: Number(state.targetCharacterLevel),
        threshold: this.#cantripScalingThreshold(Number(state.targetCharacterLevel)),
        note: `Cantrip damage scaling is validated against total character level ${state.targetCharacterLevel}, not ${cls.name} level ${newClassLevel}.`
      },
      note: [this.#ruleNote(model, cls.name, spellCount, automaticSpells.length, subclassCaster ? null : cls), subclassCaster ? "" : SpellcastingRulesService.notice(cls)].filter(Boolean).join(" ")
    };
  }

  static async apply(sourceActor, draft, registry, formData) {
    await registry.load?.();
    const context = await this.buildContext(sourceActor, draft, registry);
    const state = LevelUpDraftManager.getState(draft);
    if (context.spellListIssue) throw new Error(context.spellListIssue);
    if (state.additionalComplete) return { created: 0, deleted: 0 };
    const cls = draft.items.get(state.selectedClassId);
    if (!cls) throw new Error("The advanced Class no longer exists.");
    const rollbackSnapshot = this.#draftSnapshot(draft);

    try {
    const selectedCantrips = [...new Set(formData.getAll("levelUp.cantrips").map(String))];
    const selectedSpells = [...new Set(formData.getAll("levelUp.spells").map(String))];
    const selectedSavant = [...new Set(formData.getAll("levelUp.savantSpells").map(String))];
    const selectedTomeCantrips = [...new Set(formData.getAll("levelUp.pactOfTheTome.cantrips").map(String))];
    const selectedTomeRituals = [...new Set(formData.getAll("levelUp.pactOfTheTome.rituals").map(String))];
    this.#validateExact(selectedCantrips, context.cantripCount, context.cantripGroups, "cantrip");
    const conditionalSpells = String(formData.get(context.sourceFeats.archcaster?.field) ?? "") === context.preparationBonus.ownerId
      ? context.preparationBonus.conditional : 0;
    const spellMinimum = context.placesAreOptional && context.model === "fullList" ? 0 : null;
    this.#validateExact(selectedSpells, context.spellCount + (context.model === "spellbook" ? 0 : conditionalSpells),
      context.spellGroups, "spell", { minimum: spellMinimum });
    this.#validateExact(selectedSavant, context.savant.count, context.savant.groups, `${context.savant.schoolName || "Savant"} spell`);
    const selectedPrepared = context.preparation.active
      ? [...new Set(formData.getAll("levelUp.preparedSpells").map(String))] : [];
    this.#validateExact(selectedPrepared, context.preparation.places + conditionalSpells, [{ items: context.preparation.options ?? [] }],
      "prepared spell", { minimum: 0 });
    const notInBook = selectedPrepared.map(identifier => context.preparation.options.find(option => option.identifier === identifier))
      .find(option => option.pending && !selectedSpells.includes(option.identifier) && !selectedSavant.includes(option.identifier));
    if (notInBook) throw new Error(`Add ${notInBook.name} to the spellbook before you prepare it.`);

    const removeSpellId = String(formData.get("levelUp.replaceSpell.remove") ?? "");
    const addReplacementIdentifier = String(formData.get("levelUp.replaceSpell.add") ?? "");
    if (Boolean(removeSpellId) !== Boolean(addReplacementIdentifier)) {
      throw new Error("Choose both sides of the optional spell replacement, or leave both blank.");
    }
    if (removeSpellId && !context.replacement.existing.some(item => item.id === removeSpellId)) {
      throw optionError("The spell selected for replacement is not eligible.");
    }
    if (addReplacementIdentifier && !context.replacement.options.some(item => item.identifier === addReplacementIdentifier)) {
      throw optionError("The replacement spell is not eligible.");
    }

    const removeCantripId = String(formData.get("levelUp.replaceCantrip.remove") ?? "");
    const addCantripIdentifier = String(formData.get("levelUp.replaceCantrip.add") ?? "");
    if (Boolean(removeCantripId) !== Boolean(addCantripIdentifier)) {
      throw new Error("Choose both sides of the optional cantrip replacement, or leave both blank.");
    }
    if (removeCantripId && !context.cantripReplacement.existing.some(item => item.id === removeCantripId)) {
      throw optionError("The cantrip selected for replacement is not eligible.");
    }
    const projectedRemoveInvocationId = String(formData.get("levelUp.replaceInvocation.remove") ?? "");
    const replacementCantripOption = addCantripIdentifier
      ? context.cantripReplacement.options.find(item => item.identifier === addCantripIdentifier)
      : null;
    if (addCantripIdentifier && !replacementCantripOption) {
      throw optionError("The replacement cantrip is not eligible.");
    }
    if (replacementCantripOption && !WarlockProjectedCantripService.replacementAvailable({
      acquisitions: replacementCantripOption.acquisitions ?? [],
      staticDisabled: replacementCantripOption.staticDisabled
    }, {
      removeInvocationId: projectedRemoveInvocationId,
      removeCantripId
    })) {
      throw new Error(`${replacementCantripOption.name} is still known through an acquisition that survives this Level Up.`);
    }
    this.#validateUniqueSpellSelections([
      { channel: "cantrip", identifiers: selectedCantrips },
      { channel: "class spell", identifiers: selectedSpells },
      { channel: `${context.savant.schoolName || "Savant"} spell`, identifiers: selectedSavant },
      { channel: "replacement spell", identifiers: addReplacementIdentifier ? [addReplacementIdentifier] : [] },
      { channel: "replacement cantrip", identifiers: addCantripIdentifier ? [addCantripIdentifier] : [] }
    ]);

    const invocationSelections = [];
    for (let index = 0; index < context.invocations.count; index++) {
      const uuid = String(formData.get(`levelUp.invocation.${index}.uuid`) ?? "");
      const targetIdentifier = String(formData.get(`levelUp.invocation.${index}.target`) ?? "");
      if (!uuid) throw new Error(`Choose Eldritch Invocation ${index + 1}.`);
      invocationSelections.push({ slot: String(index), uuid, targetIdentifier });
    }
    const replaceInvocationId = String(formData.get("levelUp.replaceInvocation.remove") ?? "");
    const replaceInvocationUuid = String(formData.get("levelUp.replaceInvocation.add") ?? "");
    const replaceInvocationTarget = String(formData.get("levelUp.replaceInvocation.target") ?? "");
    if (Boolean(replaceInvocationId) !== Boolean(replaceInvocationUuid)) {
      throw new Error("Choose both sides of the optional invocation replacement, or leave both blank.");
    }
    const invocationBeingReplaced = replaceInvocationId
      ? context.invocations.replacement.existing.find(item => item.id === replaceInvocationId)
      : null;
    if (replaceInvocationId && (!context.invocations.replacement.available || !invocationBeingReplaced)) {
      throw optionError("The invocation selected for replacement is not eligible.");
    }
    if (invocationBeingReplaced?.blocked) {
      throw new Error(`${invocationBeingReplaced.name} cannot be replaced because it is required by ${invocationBeingReplaced.dependents.join(", ")}.`);
    }
    const tomeOption = context.invocations.options.find(option => option.identifier === PactOfTheTomeService.INVOCATION_IDENTIFIER) ?? null;
    const tomeSelectedNow = Boolean(tomeOption && [
      ...invocationSelections.map(row => row.uuid),
      replaceInvocationUuid
    ].filter(Boolean).includes(tomeOption.uuid));
    const tomeExistingBefore = PactOfTheTomeService.findInvocation(draft);
    const tomeSelectionBefore = tomeExistingBefore ? PactOfTheTomeService.currentSelection(draft, tomeExistingBefore.id) : null;
    const tomeNeedsInitialConfiguration = Boolean(tomeExistingBefore
      && ((tomeSelectionBefore?.cantrips?.length ?? 0) !== PactOfTheTomeService.CANTRIP_COUNT
        || (tomeSelectionBefore?.rituals?.length ?? 0) !== PactOfTheTomeService.RITUAL_COUNT));

    const newTomeCantrips = tomeSelectedNow || tomeNeedsInitialConfiguration ? selectedTomeCantrips : [];
    const pendingInvocationCantrips = new Set([
      ...selectedCantrips,
      ...(addCantripIdentifier ? [addCantripIdentifier] : []),
      ...newTomeCantrips
    ]);

    let invocationReplacementSelection = null;
    if (replaceInvocationUuid) {
      invocationReplacementSelection = { slot: "replacement", uuid: replaceInvocationUuid, targetIdentifier: replaceInvocationTarget };
    }
    const allInvocationSelections = invocationReplacementSelection
      ? [...invocationSelections, invocationReplacementSelection] : invocationSelections;
    const retargets = invocationRetargets(context.invocations.targetRows, formData, {
      removeInvocationId: replaceInvocationId, removeCantripId, pendingCantripIdentifiers: pendingInvocationCantrips
    });
    this.#validateInvocations(context.invocations, allInvocationSelections, replaceInvocationId, retargets);
    this.#validatePendingInvocationTargets(context.invocations, allInvocationSelections, pendingInvocationCantrips);
    this.#validateInvocationTargetSurvival(
      context.invocations,
      allInvocationSelections,
      {
        removeInvocationId: replaceInvocationId,
        removeCantripId,
        pendingCantripIdentifiers: pendingInvocationCantrips
      }
    );

    const selectedByIdentifier = new Map();
    for (const group of [...context.cantripGroups, ...context.spellGroups, ...context.savant.groups]) {
      for (const option of group.items) selectedByIdentifier.set(option.identifier, option);
    }
    for (const group of context.automaticGroups) {
      for (const option of group.items) selectedByIdentifier.set(option.identifier, option);
    }
    for (const option of context.replacement.options) selectedByIdentifier.set(option.identifier, option);
    for (const option of context.cantripReplacement.options) selectedByIdentifier.set(option.identifier, option);

    const entries = [];
    const spellAccess = context.subclassCaster ? {
      sourceItem: context.subclassCaster.sourceItem,
      ability: context.subclassCaster.ability,
      subclassItemId: context.subclassCaster.itemId,
      accessModel: context.subclassCaster.identifier
    } : {};
    for (const identifier of selectedCantrips) entries.push({
      option: selectedByIdentifier.get(identifier), category: context.subclassCaster?.identifier ?? "cantrip", prepared: SpellPreparationPolicyService.ALWAYS_PREPARED,
      ...spellAccess
    });
    for (const identifier of selectedSpells) {
      if (context.isFullListPreparationIncrease) continue;
      const magicalSecret = context.magicalSecrets.active && !context.magicalSecrets.bardBaseSpellIdentifiers.includes(identifier);
      entries.push({
        option: selectedByIdentifier.get(identifier),
        category: magicalSecret ? "magical-secrets" : (context.subclassCaster?.identifier ?? (context.model === "spellbook" ? "spellbook" : "limited")),
        prepared: context.model === "limited" ? 1 : 0,
        accessModel: context.model,
        featureItemId: magicalSecret ? context.magicalSecrets.featureItemId : null,
        ...spellAccess
      });
    }
    for (const identifier of selectedSavant) entries.push({
      option: selectedByIdentifier.get(identifier), category: "wizard-savant", prepared: 0,
      featureItemId: context.savant.featureItemId
    });
    const rangerPreparedIdentifiers = context.isFullListPreparationIncrease
      ? new Set(selectedSpells)
      : new Set();
    for (const group of context.automaticGroups) {
      for (const option of group.items) entries.push({
        option,
        category: "full-list",
        prepared: rangerPreparedIdentifiers.has(option.identifier)
          ? SpellPreparationPolicyService.PREPARED
          : SpellPreparationPolicyService.UNPREPARED,
        accessModel: "fullList"
      });
    }
    if (addReplacementIdentifier) {
      const magicalSecret = context.magicalSecrets.active && !context.magicalSecrets.bardBaseSpellIdentifiers.includes(addReplacementIdentifier);
      entries.push({
        option: selectedByIdentifier.get(addReplacementIdentifier),
        category: magicalSecret ? "magical-secrets" : (context.subclassCaster?.identifier ?? "replacement"),
        prepared: 1,
        accessModel: context.model,
        featureItemId: magicalSecret ? context.magicalSecrets.featureItemId : null,
        ...spellAccess
      });
    }
    if (addCantripIdentifier) entries.push({
      option: selectedByIdentifier.get(addCantripIdentifier),
      category: context.subclassCaster?.identifier ?? "cantrip-replacement",
      prepared: SpellPreparationPolicyService.ALWAYS_PREPARED,
      ...spellAccess
    });

    const uniqueEntries = [];
    const entryKeys = new Set();
    for (const entry of entries) {
      if (!entry.option) continue;
      const key = entry.option.identifier;
      if (entryKeys.has(key)) continue;
      entryKeys.add(key);
      uniqueEntries.push(entry);
    }

    let orderedInvocations = [];
    if (allInvocationSelections.length) {
      const removedIds = new Set([removeSpellId, removeCantripId, replaceInvocationId].filter(Boolean));
      const survivors = draft.items.filter(item => !removedIds.has(item.id)
        && (!replaceInvocationId || !this.#isInvocationContent(item, replaceInvocationId)));
      const pendingSpells = uniqueEntries.map(({ option }) => ({ type: "spell", identifier: option.identifier }));
      const available = itemPrerequisiteIndex([...survivors, ...pendingSpells]).keys();
      const choices = allInvocationSelections.map(selection => {
        const option = context.invocations.options.find(option => option.uuid === selection.uuid);
        return { selection, option, requires: option.prerequisiteIdentifiers, provides: option.prerequisiteKeys };
      });
      const { ordered, pending } = orderItemPrerequisites(choices, available);
      if (pending.length) {
        const { option } = pending[0];
        throw new Error(`${option.name} requires ${option.prerequisiteLabelsString}.`);
      }
      orderedInvocations = ordered.map(choice => choice.selection);
    }

    const createdSpellIds = await this.#createSpells(draft, cls, uniqueEntries, state);
    if (context.subclassCaster && (selectedCantrips.length || removeCantripId)) {
      await this.#recordSubclassCantrips(draft, cls, context.subclassCaster, state, {
        createdSpellIds, selectedCantrips, original: draft.items.get(removeCantripId), addCantripIdentifier
      });
    }
    const preparedNow = context.isFullListPreparationIncrease ? selectedSpells : selectedPrepared;
    if (preparedNow.length) {
      const selectedSet = new Set(preparedNow);
      const updates = draft.items
        .filter(item => item.type === "spell"
          && this.#isNormalClassSpell(item, cls)
          && selectedSet.has(String(item.system?.identifier ?? ""))
          && Number(item.system?.prepared ?? 0) === SpellPreparationPolicyService.UNPREPARED)
        .map(item => ({ _id: item.id, "system.prepared": SpellPreparationPolicyService.PREPARED }));
      if (updates.length) {
        await draft.updateEmbeddedDocuments("Item", updates, {
          characterBuilderLevelUp: true,
          characterBuilderFullListPreparationIncrease: true
        });
      }
    }
    let deleted = 0;
    if (removeSpellId) {
      await draft.deleteEmbeddedDocuments("Item", [removeSpellId]);
      deleted++;
    }
    if (removeCantripId) {
      await draft.deleteEmbeddedDocuments("Item", [removeCantripId]);
      deleted++;
    }

    const featureResult = await LevelUpFeatureService.apply(draft, cls, registry, formData, context.features, state);
    deleted += Number(featureResult.deleted ?? 0);

    const metamagicResult = await MetamagicService.apply(
      draft,
      cls,
      registry,
      formData,
      context.metamagic,
      state
    );
    deleted += Number(metamagicResult.deletedItemIds?.length ?? 0);

    let invocationReplacementRecord = null;
    if (replaceInvocationId) {
      const originalLevel = this.#findAdvancementItemLevel(
        draft.items.get(context.invocations.advancementOwnerId) ?? cls,
        context.invocations.advancementId, replaceInvocationId
      );
      invocationReplacementRecord = { original: replaceInvocationId, originalLevel };
      const cascadeDeleted = await this.#deleteInvocationCascade(draft, replaceInvocationId);
      deleted += cascadeDeleted.length;
    }

    const createdInvocationIds = [];
    const createdInvocationTargetBindings = [...retargets].filter(([, targetIdentifier]) => targetIdentifier)
      .map(([invocationItemId, targetIdentifier]) => ({ invocationItemId, targetIdentifier }));
    for (const selection of orderedInvocations) {
      const item = await this.#createInvocation(draft, cls, context.invocations, selection, state, registry, newTomeCantrips);
      createdInvocationIds.push(item.id);
      if (selection.targetIdentifier) createdInvocationTargetBindings.push({
        invocationItemId: item.id,
        targetIdentifier: selection.targetIdentifier
      });
      if (selection === invocationReplacementSelection) invocationReplacementRecord.replacement = item.id;
    }

    await this.#writeInvocationAdvancementValue(
      draft.items.get(context.invocations.advancementOwnerId) ?? cls,
      context.invocations.advancementId,
      state.targetClassLevel,
      createdInvocationIds,
      invocationReplacementRecord
    );

    let tomeResult = { createdItemIds: [], deletedItemIds: [] };
    if (tomeSelectedNow || tomeNeedsInitialConfiguration) {
      tomeResult = await PactOfTheTomeService.apply(draft, registry, {
        mode: "acquisition",
        selectedCantrips: selectedTomeCantrips,
        selectedRituals: selectedTomeRituals,
        transactionId: state.transactionId,
        characterLevel: state.targetCharacterLevel,
        classLevel: state.targetClassLevel,
        classItem: cls
      });
      createdInvocationIds.push(...(tomeResult.createdItemIds ?? []));
      deleted += Number(tomeResult.deletedItemIds?.length ?? 0);
    }
    await SourceResolver.enforceAllowedSources(draft, registry, {
      beforeItemIds: new Set(rollbackSnapshot.items.map(item => item._id)),
      context: "current Level Up choices"
    });
    await this.#rebindCreatedInvocationTargets(draft, cls, createdInvocationTargetBindings, {
      preferredCantripItemIds: createdSpellIds,
      transactionId: state.transactionId
    });
    const nativeChoiceResult = await NativeItemChoiceService.apply(draft, cls, registry, formData, Number(state.targetClassLevel));
    deleted += nativeChoiceResult.deleted;
    await this.#readyLearnedSpells(draft);
    // After the spells and features above, so that a trait never satisfies one of
    // their prerequisites, and before the audits below, which cover its grants.
    const sourceFeatItemIds = await SourceFeatChoiceService.apply(draft, registry, formData);
    await this.#refreshCantripAugments(draft);
    await AgonizingBlastBindingService.reconcileActor(draft, { reason: "level-up-draft" });
    await NativeFeatureCompatibilityService.reconcileActor(draft, { reason: "level-up-draft" });
    let integrityResult = await ItemGrantIntegrityService.reconcile(draft, registry, { context: "levelUp", state });
    await FeatureSpellOwnershipService.reconcile(draft, integrityResult, state);
    const preparedReconciliation = await AlwaysPreparedSpellReconciliationService.reconcile(draft, {
      context: "levelUp",
      state,
      integrityResult,
      classItem: cls
    });
    integrityResult = preparedReconciliation.integrityResult ?? integrityResult;
    if (cls.system?.identifier === "paladin" && Number(state.targetClassLevel) === 5) await ensureSteed(draft);
    AlwaysPreparedSpellReconciliationService.validate(draft, {
      context: "levelUp",
      state,
      classItem: cls
    });
    await NativeAdvancementSupportService.validate(draft, {
      state,
      beforeItemIds: new Set(rollbackSnapshot.items.map(item => item._id)),
      workflow: "Class Features and Spells"
    });
    AdvancementCompletionGateService.assertItemPrerequisites(draft, rollbackSnapshot.items);
    await AdvancementCompletionGateService.assertComplete(draft, {
      registry, baselineActor: sourceActor, context: "Level Up"
    });
    await AdvancementChoiceAnnotationService.refresh(draft, { state: LevelUpDraftManager.getState(draft) });

    const reconciledRemovedSpellIds = new Set(
      (preparedReconciliation.items ?? []).map(row => row.removedDuplicateItemId).filter(Boolean)
    );
    const choices = {
      cantrips: selectedCantrips,
      spells: selectedSpells,
      preparedSpells: selectedPrepared,
      spellPlaces: context.model === "spellbook" ? context.preparation.places : context.spellCount,
      savantSpells: selectedSavant,
      invocationSelections: invocationSelections.map(({ uuid, targetIdentifier }) => ({ uuid, targetIdentifier })),
      invocationTargets: Object.fromEntries([...retargets].filter(([, target]) => target)),
      metamagicSelections: metamagicResult.choices.selections,
      metamagicReplacement: metamagicResult.choices.replacement,
      spellReplacement: removeSpellId ? { removeId: removeSpellId, addIdentifier: addReplacementIdentifier } : null,
      cantripReplacement: removeCantripId ? { removeId: removeCantripId, addIdentifier: addCantripIdentifier } : null,
      features: featureResult.featureChoices,
      nativeChoices: nativeChoiceResult.choices,
      pactOfTheTome: (tomeSelectedNow || tomeNeedsInitialConfiguration) ? {
        cantrips: selectedTomeCantrips,
        rituals: selectedTomeRituals
      } : null,
      invocationReplacement: replaceInvocationId ? {
        removeId: replaceInvocationId,
        uuid: replaceInvocationUuid,
        targetIdentifier: replaceInvocationTarget
      } : null
    };
    await LevelUpDraftManager.setState(draft, {
      additionalChoices: choices,
      additionalComplete: true,
      commitReady: true,
      createdItemIds: [...new Set([
        ...(state.createdItemIds ?? []),
        ...createdSpellIds,
        ...createdInvocationIds,
        ...featureResult.createdItemIds,
        ...sourceFeatItemIds,
        ...nativeChoiceResult.createdItemIds,
        ...(metamagicResult.createdItemIds ?? [])
      ])].filter(id => !reconciledRemovedSpellIds.has(id)),
      step: "review"
    });

    return {
      created: createdSpellIds.length + createdInvocationIds.length + featureResult.createdItemIds.length
        + nativeChoiceResult.createdItemIds.length
        + Number(metamagicResult.createdItemIds?.length ?? 0),
      deleted
    };
    } catch (error) {
      try {
        await this.#restoreDraft(draft, rollbackSnapshot);
      } catch (rollbackError) {
        console.error(`${MODULE_ID} | Additional Level Up rule rollback failed.`, rollbackError);
      }
      if (error?.structuralLevelUp) {
        error.returnStep = "choices";
        throw error;
      }
      const message = String(error?.message ?? error ?? "");
      if (isChoiceProblem(error)) {
        throw new StructuralLevelUpError("A native feature Advancement could not be applied safely.", {
          reason: message.replace(/^\[[^\]]+\]\s*/, "") || "The selected feature option is invalid.",
          diagnostic: message,
          returnStep: "choices"
        });
      }
      throw error;
    }
  }

  static async autoCompleteIfEmpty(sourceActor, draft, registry) {
    const context = await this.buildContext(sourceActor, draft, registry);
    if (!context.noAdditionalWork) return false;
    await this.#readyLearnedSpells(draft);
    await LevelUpDraftManager.setState(draft, {
      additionalChoices: {},
      additionalComplete: true,
      commitReady: true,
      step: "review"
    });
    return true;
  }

  /**
   * Spells of a class that learns them, such as Bard, Sorcerer and Warlock, which are off on the
   * sheet. These classes prepare nothing: what they learned is always ready. A class whose rules
   * Character Builder could not read is left alone.
   */
  static #unreadyLearnedSpells(actor) {
    return actor.items.filter(cls => cls.type === "class").flatMap(cls => {
      const rules = SpellcastingRulesService.forClass(cls);
      if (rules?.access !== "limited" || rules.source === "default") return [];
      const spells = PreparedSpellLimitService.ordinaryClassSpells(actor, cls)
        .filter(item => Number(item.system?.prepared ?? 0) === SpellPreparationPolicyService.UNPREPARED);
      return spells.map(item => ({ item, cls }));
    });
  }

  /** Turns them on again, never above the number that the class has at its level. */
  static async #readyLearnedSpells(draft) {
    const free = new Map();
    const updates = this.#unreadyLearnedSpells(draft).filter(({ cls }) => {
      const places = free.get(cls.id) ?? PreparedSpellLimitService.maxPrepared(cls) - PreparedSpellLimitService.normalPreparedSpells(draft, cls).length;
      free.set(cls.id, places - 1);
      return places > 0;
    }).map(({ item }) => ({ _id: item.id, "system.prepared": SpellPreparationPolicyService.PREPARED }));
    if (updates.length) await draft.updateEmbeddedDocuments("Item", updates, { characterBuilderLevelUp: true });
  }

  /** For the Review: the learned spells that were off on the character and are ready on the draft. */
  static readiedSpells(sourceActor, draft) {
    return this.#unreadyLearnedSpells(sourceActor)
      .filter(({ item }) => Number(draft.items.get(item.id)?.system?.prepared ?? 0) !== SpellPreparationPolicyService.UNPREPARED && draft.items.get(item.id))
      .map(({ item, cls }) => ({ id: item.id, name: item.name, img: item.img, className: cls.name }));
  }

  static #modelFor(cls) {
    const access = SpellcastingRulesService.forClass(cls)?.access;
    if (access) return access;
    if (AdditionalNativeSpellProgressionService.hasPreparedClassList(cls)) return "fullList";
    return cls.system?.spellcasting?.progression === "none" ? "none" : "limited";
  }

  static async #classSpellPool(identifier, registry, type = "class", actor) {
    const spellLists = globalThis.dnd5e?.registry?.spellLists;
    if (!spellLists) throw new Error("The D&D5e spell-list registry is unavailable.");
    for (let attempt = 0; attempt < 20 && !spellLists.ready; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const list = spellLists.forType(type, identifier);
    if (!list) return [];
    return classListOptions(list,registry,identifier,type,actor).sort((a, b) => {
      const levelDifference = Number(a.system?.level ?? 0) - Number(b.system?.level ?? 0);
      return levelDifference || a.name.localeCompare(b.name, game.i18n.lang);
    });
  }

  static #scaleValue(cls, level, { identifier = null, title = null } = {}) {
    const scales = this.#advancementData(cls).filter(entry => entry.type === "ScaleValue");
    // The D&D5e ScaleValue identifier is stable across PHB display-name changes.
    const advancement = (identifier ? scales.find(entry => entry.configuration?.identifier === identifier) : null)
      ?? (title ? scales.find(entry => advancementName(entry).toLowerCase().includes(String(title).toLowerCase())) : null);
    if (!advancement) return 0;
    const rows = Object.entries(advancement.configuration?.scale ?? {})
      .map(([minimumLevel, value]) => [Number(minimumLevel), Number(value?.value ?? 0)])
      .filter(([minimumLevel]) => minimumLevel <= level)
      .sort((a, b) => a[0] - b[0]);
    return rows.at(-1)?.[1] ?? 0;
  }

  static #advancementData(item) {
    const collection = item?.advancement;
    if (collection?.contents) return collection.contents.map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
    if (collection?.values) return [...collection.values()].map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
    return Object.values(item?.toObject?.().system?.advancement ?? item?._source?.system?.advancement ?? item?.system?.advancement ?? {});
  }

  static #maximumSpellLevel(progression, level, actor = null) {
    if (level <= 0) return 0;
    switch (progression) {
      case "full": return Math.min(9, Math.ceil(level / 2));
      case "half": return Math.min(5, Math.max(1, Math.floor((level + 3) / 4)));
      case "third": {
        if (level < 3) return 0;
        if (level < 7) return 1;
        if (level < 13) return 2;
        if (level < 19) return 3;
        return 4;
      }
      case "pact": return Math.min(5, Math.ceil(level / 2));
      default: return AdditionalNativeSpellProgressionService.maximumSpellLevel(progression, level, actor);
    }
  }

  static async #wizardSavantContext(draft, cls, spellPool, existingIdentifiers, registry, options) {
    if (cls.system?.identifier !== "wizard") return this.#emptySavantContext();
    const feature = draft.items.find(item => item.type === "feat" && / savant$/i.test(item.name));
    if (!feature) return this.#emptySavantContext();
    const schoolName = feature.name.replace(/\s+Savant$/i, "").trim();
    const school = WIZARD_SCHOOLS[schoolName.toLowerCase()];
    if (!school) return this.#emptySavantContext();

    let count = 0;
    if (options.oldClassLevel < 3 && options.newClassLevel >= 3) count = 2;
    else if (options.newClassLevel > 3 && options.maximumSpellLevel > options.oldMaximumSpellLevel) count = 1;
    if (!count) return { ...this.#emptySavantContext(), featureItemId: feature.id, schoolName, school };

    const selected = new Set(options.selected ?? []);
    const candidates = [];
    for (const option of spellPool) {
      const level = Number(option.system?.level ?? 0);
      if (level <= 0 || level > options.maximumSpellLevel || existingIdentifiers.has(option.identifier)) continue;
      let optionSchool = option.system?.school;
      if (!optionSchool) {
        const document = await fromUuid(option.uuid);
        optionSchool = document?.system?.school;
      }
      if (optionSchool !== school) continue;
      candidates.push(this.#decorateSpellOption(option, selected));
    }
    return {
      count,
      featureItemId: feature.id,
      schoolName,
      school,
      groups: registry.groupOptions(candidates),
      selectedCount: selected.size,
      note: count === 2
        ? `${feature.name} adds two ${schoolName} Wizard spells when the subclass is gained.`
        : `${feature.name} adds one ${schoolName} Wizard spell because a new Wizard spell-slot level was unlocked.`
    };
  }

  /** The target cantrips come later, once the choices of Pact of the Tome are known. */
  static async #invocationContext(draft, cls, registry, stateChoices) {
    const feature = draft.items.find(item => item.type === "feat"
      && String(item.system?.identifier ?? "").toLowerCase() === "eldritch-invocations");
    const owner = feature ?? cls;
    const advancement = this.#advancementData(owner).find(entry =>
      entry.type === "ItemChoice" && (
        String(entry.configuration?.restriction?.subtype ?? "").toLowerCase() === "eldritchinvocation"
        || advancementName(entry).toLowerCase() === "eldritch invocations"
      )
    );
    if (!advancement) return this.#emptyInvocationContext();
    const state = LevelUpDraftManager.getState(draft);
    const row = advancement.configuration?.choices?.[String(state.targetClassLevel)] ?? {};
    const count = Number(row.count ?? 0) || 0;
    const allowReplacement = Boolean(row.replacement);
    const existing = draft.items.filter(item => this.#isInvocation(item));
    for (const item of existing) {
      if (item.getFlag(MODULE_ID, "invocationInstance")) continue;
      const provenance = invocationLevels(game.actors?.get?.(draft.getFlag(MODULE_ID,"sourceActorId")) ?? draft,item);
      if (!provenance?.characterLevel) continue;
      await PactOfTheTomeService.ensureInvocationMetadata(draft, item, {
        transactionId: provenance.transactionId,
        characterLevel: provenance.characterLevel,
        classLevel: provenance.classLevel,
        classItem: cls
      });
    }
    const existingSourceUuids = new Set(existing.map(item =>
      item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource
    ).filter(Boolean));
    const existingIdentifiers = new Set();
    for (const item of existing) {
      if (item.system?.identifier) existingIdentifiers.add(String(item.system.identifier));
      if (item.name) existingIdentifiers.add(this.#slug(item.name));
    }

    const poolEntries = advancement.configuration?.pool ?? [];
    const restriction = advancement.configuration?.restriction ?? {};
    // D&D5e 6.1 PHB ItemChoice may be source-indexed with an empty explicit
    // pool and a structured Feat subtype restriction. Derive available choices
    // from enabled source indexes instead of treating an empty pool as no rules.
    const candidates = poolEntries.length ? poolEntries.map(entry => ({
      uuid: typeof entry === "string" ? entry : entry?.uuid
    })) : registry.optionsByType("feat", entry => String(entry.system?.type?.value ?? "").toLowerCase() === String(restriction.type ?? "").toLowerCase()
        && String(entry.system?.type?.subtype ?? "").toLowerCase() === String(restriction.subtype ?? "").toLowerCase()).flatMap(group=>group.items)
      .map(entry => ({ uuid: entry.uuid }));
    const documents = [];
    const unique = new Set();
    for (const candidate of candidates) {
      const uuid = candidate.uuid;
      if (!uuid || unique.has(uuid) || !registry.isUuidAllowed(uuid)) continue;
      unique.add(uuid);
      const document = await fromUuid(uuid);
      if (document) documents.push({ uuid, document });
    }
    const ownedItems = [...draft.items];
    const names = itemPrerequisiteIndex([...ownedItems, ...documents.map(({ document }) => document)]);
    const savedRemoveId = stateChoices.invocationReplacement?.removeId ?? "";
    const replacementRows = this.#invocationReplacementRows(existing, ownedItems);
    const removedKeys = replacementRows.find(item => item.id === savedRemoveId)?.excludedPrerequisiteKeys ?? [];
    const startingPrerequisites = new Set([...itemPrerequisiteIndex(ownedItems).keys()]
      .filter(key => !removedKeys.includes(key)));

    const options = documents.map(({ uuid, document }) => {
      const rawLevel = Number(document.system?.prerequisites?.level ?? 0) || 0;
      const minimumLevel = Math.max(0, rawLevel);
      const repeatable = Boolean(document.system?.prerequisites?.repeatable)
        || /repeatable/i.test(document.system?.description?.value ?? "");
      const identifier = String(document.system?.identifier ?? this.#slug(document.name));
      const prerequisiteIdentifiers = itemPrerequisites(document);
      const prerequisiteLabels = prerequisiteIdentifiers.map(key => itemPrerequisiteLabel(key, names));
      const prerequisiteKeys = itemPrerequisiteKeys(document);
      const alreadyKnown = !repeatable && (existingSourceUuids.has(uuid) || existingIdentifiers.has(identifier));
      const targetCantrip = this.#invocationTargetsCantrip(document);
      const levelQualified = minimumLevel <= Number(state.targetClassLevel);
      const prerequisiteQualified = meetsItemPrerequisites(prerequisiteIdentifiers, startingPrerequisites);
      let disabledReason = "";
      if (!levelQualified) disabledReason = `Requires Warlock Level ${minimumLevel}`;
      else if (!prerequisiteQualified) disabledReason = `Requires ${prerequisiteLabels.join(" or ")}`;
      else if (alreadyKnown) disabledReason = "Already known";
      return {
        uuid,
        name: document.name,
        img: document.img,
        identifier,
        repeatable,
        targetCantrip,
        asks: InvocationChoiceService.asks(document),
        minimumLevel,
        prerequisiteKeys,
        prerequisiteKeysString: prerequisiteKeys.join("|"),
        prerequisiteIdentifiers,
        prerequisiteIdentifiersString: prerequisiteIdentifiers.join("|"),
        prerequisiteLabels,
        prerequisiteLabelsString: prerequisiteLabels.join(" or "),
        alreadyKnown,
        levelQualified,
        prerequisiteQualified,
        disabled: Boolean(disabledReason),
        disabledReason,
        displayLabel: document.name,
        detailMeta: `${minimumLevel > 0 ? `Warlock Level ${minimumLevel}+` : "No Level Prerequisite"} • Eldritch Invocation${prerequisiteLabels.length ? ` • Requires ${prerequisiteLabels.join(" or ")}` : ""}`
      };
    }).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));

    const selected = stateChoices.invocationSelections ?? [];
    const savedSelections = Array.from({ length: count }, (_, index) => selected[index]?.uuid)
      .map(uuid => options.find(option => option.uuid === uuid));
    const savedReplacement = savedRemoveId
      ? options.find(option => option.uuid === stateChoices.invocationReplacement?.uuid) : null;
    const slots = Array.from({ length: count }, (_, index) => {
      const selectedUuid = selected[index]?.uuid ?? "";
      const others = [...savedSelections.filter((_, slot) => slot !== index), savedReplacement]
        .filter(option => option?.levelQualified && !option.alreadyKnown);
      const { prerequisites: availablePrerequisites } = orderItemPrerequisites(others.map(option => ({
        requires: option.prerequisiteIdentifiers, provides: option.prerequisiteKeys
      })), startingPrerequisites);
      const slotOptions = options.map(option => {
        const levelQualified = option.minimumLevel <= Number(state.targetClassLevel);
        const prerequisiteQualified = meetsItemPrerequisites(option.prerequisiteIdentifiers, availablePrerequisites);
        const duplicate = !option.repeatable && others.some(other => other.uuid === option.uuid);
        let disabledReason = "";
        if (!levelQualified) disabledReason = `Requires Warlock Level ${option.minimumLevel}`;
        else if (!prerequisiteQualified) disabledReason = `Requires ${option.prerequisiteLabelsString}`;
        else if (option.alreadyKnown) disabledReason = "Already known";
        else if (duplicate) disabledReason = "Already selected";
        return { ...option, disabled: Boolean(disabledReason), disabledReason };
      });
      return {
        index,
        selectedUuid,
        selectedTarget: selected[index]?.targetIdentifier ?? "",
        options: slotOptions,
        levelGroups: this.#groupInvocationOptions(slotOptions)
      };
    });

    const selectedNew = savedSelections.filter(option => option?.levelQualified && !option.alreadyKnown);
    const { prerequisites: availablePrerequisites } = orderItemPrerequisites(selectedNew.map(option => ({
      requires: option.prerequisiteIdentifiers, provides: option.prerequisiteKeys
    })), startingPrerequisites);
    const replacementOptions = options.map(option => {
      const levelQualified = option.minimumLevel <= Number(state.targetClassLevel);
      const prerequisiteQualified = meetsItemPrerequisites(option.prerequisiteIdentifiers, availablePrerequisites);
      let disabledReason = "";
      if (!levelQualified) disabledReason = `Requires Warlock Level ${option.minimumLevel}`;
      else if (!prerequisiteQualified) disabledReason = `Requires ${option.prerequisiteLabelsString}`;
      else if (option.alreadyKnown) disabledReason = "Already known";
      else if (!option.repeatable && selectedNew.some(other => other.uuid === option.uuid)) disabledReason = "Already selected";
      return { ...option, disabled: Boolean(disabledReason), disabledReason };
    });

    return {
      advancementId: advancement._id,
      advancementOwnerId: owner.id,
      count,
      allowReplacement,
      options,
      levelGroups: this.#groupInvocationOptions(options),
      slots,
      targetCantrips: [],
      targetRows: [],
      owned: [],
      targetClassLevel: Number(state.targetClassLevel),
      replacement: {
        available: allowReplacement && existing.length > 0,
        selectedRemoveId: savedRemoveId,
        selectedUuid: stateChoices.invocationReplacement?.uuid ?? "",
        selectedTarget: stateChoices.invocationReplacement?.targetIdentifier ?? "",
        existing: replacementRows,
        options: replacementOptions,
        levelGroups: this.#groupInvocationOptions(replacementOptions)
      },
      note: count
        ? `Choose ${count} Eldritch Invocation${count === 1 ? "" : "s"}. Unavailable options remain visible with their prerequisites.`
        : "This Warlock level allows an optional invocation replacement."
    };
  }

  static #invocationReplacementRows(existing, ownedItems) {
    if (!existing.length) return [];
    const currentKeys = itemPrerequisiteIndex(ownedItems);
    const invocationIds = new Set(existing.map(item => item.id));
    const nodes = ownedItems.map(item => ({ item, prerequisites: itemPrerequisites(item) }));
    const dependentNodes = nodes.filter(node => node.prerequisites.length
      && meetsItemPrerequisites(node.prerequisites, currentKeys));
    return nodes.filter(node => invocationIds.has(node.item.id)).map(candidate => {
      const survivors = ownedItems.filter(item => item.id !== candidate.item.id
        && !this.#isInvocationContent(item, candidate.item.id));
      const survivingIds = new Set(survivors.map(item => item.id));
      let active = itemPrerequisiteIndex(survivors);
      const excludedItemIds = ownedItems.filter(item => !survivingIds.has(item.id)).map(item => item.id);
      const excludedPrerequisiteKeys = [...currentKeys.keys()].filter(key => !active.has(key));
      const invalidIds = new Set();
      while (true) {
        const invalid = dependentNodes.filter(node => survivingIds.has(node.item.id)
          && !invalidIds.has(node.item.id) && !meetsItemPrerequisites(node.prerequisites, active));
        if (!invalid.length) break;
        for (const node of invalid) invalidIds.add(node.item.id);
        active = itemPrerequisiteIndex(survivors.filter(item => !invalidIds.has(item.id)));
      }
      const dependents = nodes.filter(node => invalidIds.has(node.item.id)).map(node => node.item.name);
      const instance = candidate.item.getFlag(MODULE_ID, "invocationInstance") ?? {};
      const targetExists = instance.targetCantripItemId ? Boolean(candidate.item.actor?.items?.get(instance.targetCantripItemId)) : true;
      const targetLabel = instance.targetCantripName
        ? (targetExists ? instance.targetCantripName : `Missing Target: ${instance.targetCantripName}`)
        : "";
      return {
        id: candidate.item.id,
        name: targetLabel ? `${candidate.item.name} [${targetLabel}]` : candidate.item.name,
        baseName: candidate.item.name,
        img: candidate.item.img,
        identifier: itemPrerequisiteKeys(candidate.item)[0] ?? "",
        excludedPrerequisiteKeys,
        excludedItemIds: excludedItemIds.join("|"),
        sourceUuid: candidate.item.getFlag("dnd5e", "sourceId") ?? candidate.item._stats?.compendiumSource ?? null,
        targetItemId: instance.targetCantripItemId ?? null,
        targetIdentifier: instance.targetCantripIdentifier ?? null,
        targetName: instance.targetCantripName ?? null,
        instanceId: instance.instanceId ?? null,
        advancementId: instance.advancementId ?? null,
        transactionId: instance.transactionId ?? null,
        blocked: dependents.length > 0,
        disabledReason: dependents.length ? `Required by ${dependents.join(", ")}` : "",
        dependents
      };
    });
  }

  static #groupInvocationOptions(options) {
    const groups = new Map();
    for (const option of options ?? []) {
      const level = Number(option.minimumLevel ?? 0);
      const group = groups.get(level) ?? {
        level,
        label: level > 0 ? `Warlock Level ${level}+` : "No Level Prerequisite",
        items: []
      };
      group.items.push(option);
      groups.set(level, group);
    }
    return [...groups.values()]
      .sort((a, b) => a.level - b.level)
      .map(group => ({
        ...group,
        items: group.items.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang))
      }));
  }

  static async #eligibleWarlockCantrips(draft, pendingCantripOptions = [], selectedPending = new Set()) {
    const candidates = new Map();
    for (const item of draft.items.filter(item => item.type === "spell" && Number(item.system?.level ?? 0) === 0)) {
      const classIdentifier = this.#spellClassIdentifier(item, draft);
      if (classIdentifier !== "warlock" || !targetRules(item).length) continue;
      const identifier = String(item.system?.identifier ?? "");
      if (!identifier) continue;
      const candidate = candidates.get(identifier) ?? {
        identifier,
        name: item.name,
        img: item.img,
        pending: false,
        pendingSelectable: false,
        pendingSelected: false,
        pendingChannels: [],
        eligible: true,
        acquisitions: []
      };
      candidate.rules = targetRules(item).join("|");
      candidate.acquisitions.push({
        itemId: item.id,
        providerItemIds: this.#spellProviderItemIds(item)
      });
      candidates.set(identifier, candidate);
    }

    // Merge every cantrip that can actually be acquired in this Level Up. A
    // candidate may have both an existing feature-owned acquisition and a
    // pending normal Pact Magic acquisition with the same identifier.
    for (const option of pendingCantripOptions) {
      if (!option?.identifier) continue;
      const document = await fromUuid(option.uuid);
      if (!document || !targetRules(document).length) continue;
      const candidate = candidates.get(option.identifier) ?? {
        identifier: option.identifier,
        name: option.name,
        img: option.img,
        uuid: option.uuid,
        pending: true,
        pendingSelectable: false,
        pendingSelected: false,
        pendingChannels: [],
        eligible: false,
        acquisitions: []
      };
      candidate.rules ??= targetRules(document).join("|");
      candidate.uuid ??= option.uuid;
      // The Book of Shadows can take any cantrip, so its options are targets only once they are chosen.
      candidate.pendingSelectable ||= option.pendingChannel !== TOME_CHANNEL;
      candidate.pendingSelected = selectedPending.has(option.identifier);
      candidate.pendingChannels = [...new Set([
        ...(candidate.pendingChannels ?? []),
        option.pendingChannel ?? "cantrip-selection"
      ])];
      candidate.pending = candidate.acquisitions.length === 0;
      candidate.eligible = candidate.acquisitions.length > 0 || candidate.pendingSelected;
      candidates.set(option.identifier, candidate);
    }

    return [...candidates.values()]
      .map(candidate => ({
        ...candidate,
        hasExistingAcquisition: (candidate.acquisitions ?? []).length > 0,
        acquisitionBindingsString: WarlockProjectedCantripService.serializeAcquisitions(candidate.acquisitions ?? []),
        pendingChannelsString: (candidate.pendingChannels ?? []).join("|")
      }))
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
  }

  static #spellProviderItemIds(item) {
    const providers = new Set();
    const add = value => {
      const id = String(value ?? "").trim();
      if (id) providers.add(id);
    };
    add(item.getFlag(MODULE_ID, "pactOfTheTomeSelection")?.invocationItemId);
    add(item.getFlag(MODULE_ID, "featureGrantedSpell")?.featureItemId);
    add(item.getFlag(MODULE_ID, "featureAcquisition")?.featureItemId);
    add(String(item.getFlag("dnd5e", "advancementOrigin") ?? "").split(".")[0]);
    for (const owner of item.getFlag(MODULE_ID, "featureSpellOwners") ?? []) {
      add(owner?.ownerItemId);
      add(owner?.featureItemId);
    }
    return [...providers];
  }

  static #spellClassIdentifier(item, draft, seen = new Set()) {
    if (isCastCopy(item) || independentSource(item, draft)) return null;
    const explicit = item.getFlag(MODULE_ID, "classSpellAccess")?.classIdentifier
      ?? item.getFlag(MODULE_ID, "classIdentifier")
      ?? item.getFlag(MODULE_ID, "levelUpSpell")?.classIdentifier
      ?? item.system?.classIdentifier;
    if (explicit) return String(explicit);

    const sourceItem = String(item.system?.sourceItem ?? "");
    if (sourceItem.startsWith("class:")) return sourceItem.slice("class:".length);
    if (sourceItem.startsWith("subclass:")) {
      const subclassIdentifier = sourceItem.slice("subclass:".length);
      const subclass = draft.items.find(document => document.type === "subclass"
        && document.system?.identifier === subclassIdentifier);
      const parent = subclass?.system?.classIdentifier
        ?? subclass?.system?.class?.identifier
        ?? subclass?.system?.class;
      if (parent) return String(parent);
      if (subclassIdentifier === "eldritch-knight") return "fighter";
      if (["arcane-trickster", "trickster"].includes(subclassIdentifier)) return "rogue";
    }

    const sourceOwner = this.#ownerItemFromReference(sourceItem, draft);
    if (sourceOwner && sourceOwner.id !== item.id && !seen.has(sourceOwner.id)) {
      seen.add(sourceOwner.id);
      if (sourceOwner.type === "class") return sourceOwner.system?.identifier ?? null;
      if (sourceOwner.type === "subclass") {
        return sourceOwner.system?.classIdentifier
          ?? sourceOwner.system?.class?.identifier
          ?? sourceOwner.system?.class
          ?? (sourceOwner.system?.identifier === "eldritch-knight" ? "fighter" : null)
          ?? (["arcane-trickster", "trickster"].includes(sourceOwner.system?.identifier) ? "rogue" : null);
      }
      const inherited = this.#spellClassIdentifier(sourceOwner, draft, seen);
      if (inherited) return inherited;
    }

    const references = [
      item.getFlag("dnd5e", "advancementRoot"),
      item.getFlag("dnd5e", "advancementOrigin")
    ].filter(Boolean);
    for (const reference of references) {
      const owner = this.#ownerItemFromReference(reference, draft);
      if (!owner || seen.has(owner.id)) continue;
      seen.add(owner.id);
      if (owner.type === "class") return owner.system?.identifier ?? null;
      if (owner.type === "subclass") {
        const parent = owner.system?.classIdentifier
          ?? owner.system?.class?.identifier
          ?? owner.system?.class;
        if (parent) return String(parent);
        if (owner.system?.identifier === "eldritch-knight") return "fighter";
        if (["arcane-trickster", "trickster"].includes(owner.system?.identifier)) return "rogue";
      }
      const inherited = this.#spellClassIdentifier(owner, draft, seen);
      if (inherited) return inherited;
    }
    return null;
  }

  static #ownerItemFromReference(reference, draft) {
    const raw = String(reference ?? "").trim();
    if (!raw || !draft?.items) return null;
    if (draft.items.get(raw)) return draft.items.get(raw);
    const tokens = raw.split(".").filter(Boolean);
    const itemMarker = tokens.lastIndexOf("Item");
    if (itemMarker >= 0 && tokens[itemMarker + 1] && draft.items.get(tokens[itemMarker + 1])) {
      return draft.items.get(tokens[itemMarker + 1]);
    }
    for (let index = tokens.length - 1; index >= 0; index--) {
      const candidate = draft.items.get(tokens[index]);
      if (candidate) return candidate;
    }
    return null;
  }

  static #spellUnavailableReason(draft, spell) {
    const owners = spell.getFlag(MODULE_ID, "featureSpellOwners") ?? [];
    const owner = owners[0] ?? null;
    if (owner) {
      const subclass = owner.subclassItemId ? draft.items.get(owner.subclassItemId) : null;
      const ownerLabel = subclass?.name ?? owner.label ?? "another feature";
      return `Already known: ${ownerLabel}${owner.alwaysPrepared ? " — Always Prepared" : ""}.`;
    }
    const sourceItem = String(spell.system?.sourceItem ?? "");
    if (sourceItem.startsWith("subclass:")) {
      const identifier = sourceItem.slice("subclass:".length);
      const subclass = draft.items.find(item => item.type === "subclass" && item.system?.identifier === identifier);
      return `Already known: ${subclass?.name ?? "the selected Patron"} — Always Prepared.`;
    }
    if (spell.getFlag(MODULE_ID, "featureGrantedSpell")) return `Already known: ${spellSourceLabel(spell, draft) || "another feature"}.`;
    return `Already known: ${spellSourceLabel(spell, draft) || "this class"}.`;
  }

  static #isNormalClassSpell(item, cls) {
    if (!item || item.type !== "spell" || !cls) return false;
    const classAccess = item.getFlag(MODULE_ID, "classSpellAccess");
    if (classAccess && (item.getFlag(MODULE_ID, "classItemId") === cls.id
      || item.getFlag(MODULE_ID, "classIdentifier") === cls.system?.identifier)) return true;
    const levelUp = item.getFlag(MODULE_ID, "levelUpSpell");
    if (levelUp?.classItemId === cls.id && !levelUp.featureItemId) return true;
    const reconciliation = item.getFlag(MODULE_ID, "alwaysPreparedReconciliation");
    if (reconciliation?.normalAcquisition?.classIdentifier === cls.system?.identifier) return true;
    if (item.getFlag(MODULE_ID, "featureGrantedSpell")) return false;
    const owners = item.getFlag(MODULE_ID, "featureSpellOwners") ?? [];
    if (owners.length) return false;
    return String(item.system?.sourceItem ?? "") === `class:${cls.system?.identifier}`
      && this.#spellClassIdentifier(item, cls.actor) === cls.system?.identifier;
  }

  /** How many ordinary spells the class or subclass prepares at this level, with the bonus that a feat still adds. */
  static #preparedLimit(draft, cls, subclassCaster, level) {
    const owner = subclassCaster?.subclass ?? cls;
    const scale = subclassCaster ? SubclassSpellcastingService.scaleValue(subclassCaster, level, "prepared")
      : this.#scaleValue(cls, level, { identifier: "max-prepared", title: "max prepared" });
    const recorded = Number(scale ?? 0) && Number(scale) + ArchcasterPreparationService.bonus(owner, draft);
    // D&D5e evaluates the formula of the class, also when it is no scale or an effect changes it.
    const native = Number(owner?.system?.spellcasting?.preparation?.max);
    const limit = Math.max(recorded, Number.isFinite(native) ? Math.trunc(native) : 0);
    return limit && limit + ArchcasterPreparationService.pendingBonus(owner, draft);
  }

  /**
   * Ordinary spells of level 1+ that hold a place. Spells that a feature grants or keeps Always
   * Prepared hold none. A class that learns its spells counts all of them; the others, the prepared ones.
   */
  static #placedSpells(draft, classIdentifier, pool, { learned = false } = {}) {
    const listed = new Set(pool.map(option => option.identifier));
    return draft.items.filter(item => {
      if (item.type !== "spell" || Number(item.system?.level ?? 0) < 1 || isCastCopy(item) || PreparedSpellLimitService.isExcludedGrant(item)) return false;
      if (["innate", "atwill"].includes(String(item.system?.method ?? ""))) return false;
      if (!learned && Number(item.system?.prepared ?? 0) !== SpellPreparationPolicyService.PREPARED) return false;
      const owner = this.#spellClassIdentifier(item, draft);
      if (owner) return owner === classIdentifier;
      // Sheets from before Character Builder can hold class spells without a class.
      return !independentSource(item, draft) && listed.has(String(item.system?.identifier ?? ""));
    });
  }

  /** The spells of the book that can be prepared now, including the ones that this level adds to it. */
  static #spellbookPreparation(draft, cls, registry, { places, conditional = 0, newSpells, selected }) {
    const inBook = draft.items.filter(item => item.type === "spell" && Number(item.system?.level ?? 0) > 0
      && this.#isNormalClassSpell(item, cls));
    const owned = new Set(inBook.map(item => String(item.system?.identifier ?? "")));
    const covered = new Set(draft.items.filter(item => item.type === "spell"
      && Number(item.system?.prepared ?? 0) !== SpellPreparationPolicyService.UNPREPARED
      && this.#spellClassIdentifier(item, draft) === String(cls.system?.identifier ?? ""))
      .map(item => String(item.system?.identifier ?? "")));
    const options = new Map();
    const add = (option, pending) => {
      if (!option.identifier || options.has(option.identifier)) return;
      const checked = selected.has(option.identifier);
      if (covered.has(option.identifier) && !checked) return;
      options.set(option.identifier, { ...option, pending, checked, disabled: false, disabledReason: "",
        levelLabel: this.#levelLabel(option.system?.level) });
    };
    for (const item of inBook) {
      const uuid = item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource ?? item.uuid;
      const source = registry.findOption?.(uuid);
      add({ ...source, uuid, name: item.name, img: item.img, identifier: String(item.system?.identifier ?? ""),
        system: { level: item.system?.level, school: item.system?.school } }, false);
    }
    for (const option of newSpells) if (!owned.has(option.identifier)) add(option, true);
    const rows = [...options.values()].sort((a, b) => Number(a.system?.level ?? 0) - Number(b.system?.level ?? 0)
      || a.name.localeCompare(b.name, game.i18n.lang));
    return { active: places + conditional > 0 && rows.length > 0, places, options: rows, selectedCount: rows.filter(row => row.checked).length,
      levelGroups: this.#groupSpellsByLevel(rows, registry) };
  }

  static #spellReplacementContext(
    draft,
    classIdentifier,
    leveledPool,
    stateChoices,
    blockedIdentifiers = new Set(),
    unavailableChoiceInfo = new Map(),
    releasedPreparedSpellItemIds = new Set()
  ) {
    const existing = draft.items
      .filter(item => item.type === "spell" && Number(item.system?.level ?? 0) > 0)
      .filter(item => this.#spellClassIdentifier(item, draft) === classIdentifier
        && !item.getFlag(MODULE_ID, "featureGrantedSpell")
        && !releasedPreparedSpellItemIds.has(item.id));
    const known = new Set(existing.map(item => item.system?.identifier).filter(Boolean));
    const selectedReplacement = stateChoices.spellReplacement?.addIdentifier ?? "";
    const options = leveledPool.filter(option => !known.has(option.identifier)).map(option => {
      const selectedElsewhere = blockedIdentifiers.has(option.identifier) && selectedReplacement !== option.identifier;
      const unavailableReason = unavailableChoiceInfo.get(option.identifier) ?? "";
      return {
        ...option,
        levelLabel: this.#levelLabel(option.system?.level),
        displayName: option.magicalSecretsEligible ? `${option.name} — Magical Secrets` : option.name,
        knownNote: option.knownNote,
        disabled: Boolean(selectedElsewhere || unavailableReason),
        disabledReason: unavailableReason || (selectedElsewhere ? "Already selected as a new spell during this Level Up." : "")
      };
    });
    return {
      available: existing.length > 0 && options.length > 0,
      existing: existing.map(item => ({ id: item.id, name: item.name, img: item.img })),
      options,
      removeId: stateChoices.spellReplacement?.removeId ?? "",
      addIdentifier: stateChoices.spellReplacement?.addIdentifier ?? ""
    };
  }

  static #cantripReplacementContext(draft, classIdentifier, cantripPool, stateChoices, blockedIdentifiers = new Set(), { excludedIdentifiers = new Set(), unavailableChoiceInfo = new Map() } = {}) {
    const existing = draft.items
      .filter(item => item.type === "spell" && Number(item.system?.level ?? 0) === 0)
      .filter(item => this.#spellClassIdentifier(item, draft) === classIdentifier
        && !item.getFlag(MODULE_ID, "featureGrantedSpell")
        && !CantripAcquisitionService.isMandatoryGrant(draft,item)
        && !excludedIdentifiers.has(String(item.system?.identifier ?? "")));
    const known = new Set(existing.map(item => item.system?.identifier).filter(Boolean));
    const selectedReplacement = stateChoices.cantripReplacement?.addIdentifier ?? "";
    const removals = {
      removeInvocationId: stateChoices.invocationReplacement?.removeId ?? "",
      removeCantripId: stateChoices.cantripReplacement?.removeId ?? ""
    };
    const acquisitionsByIdentifier = this.#cantripAcquisitionsByIdentifier(draft, classIdentifier);
    const options = cantripPool.filter(option => !known.has(option.identifier)).map(option => {
      const selectedElsewhere = blockedIdentifiers.has(option.identifier) && selectedReplacement !== option.identifier;
      const unavailableReason = unavailableChoiceInfo.get(option.identifier) ?? "";
      const acquisitions = acquisitionsByIdentifier.get(option.identifier) ?? [];
      const ownershipBlocked = acquisitions.length > 0;
      const staticDisabled = Boolean(unavailableReason && !ownershipBlocked);
      const projectedAvailable = WarlockProjectedCantripService.replacementAvailable({
        acquisitions,
        staticDisabled
      }, removals);
      let disabledReason = "";
      if (selectedElsewhere) disabledReason = "Already selected as a new cantrip during this Level Up.";
      else if (unavailableReason && !ownershipBlocked) disabledReason = unavailableReason;
      else if (ownershipBlocked && !projectedAvailable) {
        disabledReason = unavailableReason || "Already known through another acquisition that survives this Level Up.";
      }
      return {
        ...option,
        levelLabel: "Cantrip",
        disabled: Boolean(selectedElsewhere || !projectedAvailable),
        disabledReason,
        staticDisabled,
        projectableOwnership: ownershipBlocked,
        acquisitions,
        acquisitionBindingsString: WarlockProjectedCantripService.serializeAcquisitions(acquisitions),
        displayLabel: option.knownNote && !disabledReason ? `${option.name} — ${option.knownNote}` : option.name
      };
    });
    return {
      available: existing.length > 0 && options.length > 0,
      existing: existing.map(item => ({ id: item.id, name: item.name, img: item.img })),
      options,
      removeId: stateChoices.cantripReplacement?.removeId ?? "",
      addIdentifier: stateChoices.cantripReplacement?.addIdentifier ?? ""
    };
  }

  static #cantripAcquisitionsByIdentifier(draft, classIdentifier) {
    const acquisitions = new Map();
    for (const item of draft.items) {
      if (item.type !== "spell" || Number(item.system?.level ?? 0) !== 0) continue;
      if (this.#spellClassIdentifier(item, draft) !== classIdentifier) continue;
      const identifier = String(item.system?.identifier ?? "");
      if (!identifier) continue;
      const rows = acquisitions.get(identifier) ?? [];
      rows.push({
        itemId: item.id,
        providerItemIds: this.#spellProviderItemIds(item)
      });
      acquisitions.set(identifier, rows);
    }
    return acquisitions;
  }

  static #featureByIdentifier(draft, identifier) {
    return draft.items.find(item => item.type === "feat" && (
      item.system?.identifier === identifier || this.#slug(item.name) === identifier
    ));
  }

  static #decorateSpellOption(option, selected, blocked = new Set(), unavailableChoiceInfo = new Map()) {
    const checked = selected.has(option.identifier);
    const unavailableReason = unavailableChoiceInfo.get(option.identifier) ?? "";
    const disabled = !checked && (blocked.has(option.identifier) || Boolean(unavailableReason));
    return {
      ...option,
      checked,
      disabled,
      disabledReason: unavailableReason || (disabled ? "Already selected through another spell choice." : ""),
      levelLabel: this.#levelLabel(option.system?.level),
      school: option.system?.school ?? ""
    };
  }

  static #groupSpellsByLevel(options, registry) {
    const byLevel = new Map();
    for (const option of options ?? []) {
      const level = Number(option.system?.level ?? 0);
      const rows = byLevel.get(level) ?? [];
      rows.push(option);
      byLevel.set(level, rows);
    }
    return [...byLevel.entries()]
      .sort(([a], [b]) => a - b)
      .map(([level, rows]) => ({
        level,
        label: level === 0 ? "Cantrips — Spell Level 0" : `Spell Level ${level}`,
        groups: registry.groupOptions(rows),
        count: rows.length
      }));
  }


  static #grantBelongsToSelectedProgression(draft, row, cls) {
    const selectedIdentifier = String(cls?.system?.identifier ?? "");
    let owner = draft.items.get(row?.ownerItemId);
    const visited = new Set();
    while (owner && !visited.has(owner.id)) {
      visited.add(owner.id);
      if (owner.type === "class") return owner.id === cls.id;
      if (owner.type === "subclass") {
        const parent = owner.system?.classIdentifier ?? owner.system?.class?.identifier ?? owner.system?.class;
        return Boolean(parent) && String(parent) === selectedIdentifier;
      }
      const grantOwnerId = owner.getFlag(MODULE_ID, "itemGrantInstance")?.ownerItemId;
      const root = owner.getFlag("dnd5e", "advancementRoot") ?? owner.getFlag("dnd5e", "advancementOrigin");
      const [rootId] = String(root ?? "").split(".");
      const nextId = grantOwnerId || rootId;
      if (!nextId || nextId === owner.id) break;
      owner = draft.items.get(nextId);
    }
    return false;
  }

  static #automaticAdvancementSummaries(draft, cls, targetClassLevel, state = {}) {
    const summaries = new Map();
    const classIdentifier = cls.system?.identifier;
    const multiclass = Boolean(state?.multiclass);
    for (const owner of draft.items) {
      if (!["class", "subclass"].includes(owner.type)) continue;
      if (owner.type === "class" && owner.id !== cls.id) continue;
      if (owner.type === "subclass") {
        const parent = owner.system?.classIdentifier ?? owner.system?.class?.identifier ?? owner.system?.class;
        if (parent && parent !== classIdentifier) continue;
      }
      const advancements = owner.toObject().system?.advancement ?? {};
      for (const advancement of Object.values(advancements)) {
        if (Number(advancement?.level ?? 0) !== Number(targetClassLevel)) continue;
        const restriction = String(advancement?.classRestriction ?? "").trim().toLowerCase();
        if (multiclass && restriction === "primary") continue;
        if (!multiclass && restriction === "secondary") continue;

        const type = String(advancement?.type ?? "");
        if (type === "ScaleValue") {
          const rows = Object.entries(advancement.configuration?.scale ?? {})
            .map(([minimum, row]) => [Number(minimum), row?.value])
            .filter(([minimum]) => minimum <= Number(targetClassLevel))
            .sort((a, b) => a[0] - b[0]);
          const value = rows.at(-1)?.[1];
          const title = advancementName(advancement, advancement.configuration?.identifier || "Scale Increase");
          const key = `${owner.id}:scale:${title}`;
          summaries.set(key, {
            ownerName: owner.name,
            ownerUuid: owner.uuid,
            title,
            type: "Applied automatically",
            detail: value == null ? "Updated by the native D&D5e Advancement." : `New value: ${value}`,
            icon: "fa-solid fa-arrow-trend-up"
          });
          continue;
        }
        if (type !== "Trait") continue;
        const choices = advancement.configuration?.choices ?? [];
        const configuredGrants = advancement.configuration?.grants ?? [];
        const applied = Array.isArray(advancement.value?.chosen) && advancement.value.chosen.length
          ? advancement.value.chosen
          : configuredGrants;
        if (choices.length || !applied.length) continue;

        const title = this.#traitGrantTitle(advancementName(advancement, "Proficiency or Trait Grant"));
        const key = `${owner.id}:trait:${title}`;
        const existing = summaries.get(key) ?? {
          ownerName: owner.name,
          ownerUuid: owner.uuid,
          title,
          type: "Applied automatically",
          values: [],
          icon: "fa-solid fa-list-check"
        };
        existing.values = [...new Set([
          ...(existing.values ?? []),
          ...applied.map(value => this.#traitGrantLabel(value)).filter(Boolean)
        ])];
        existing.detail = existing.values.join(", ");
        summaries.set(key, existing);
      }
    }
    return [...summaries.values()].map(({ values, ...summary }) => summary);
  }

  static #traitGrantTitle(title) {
    const normalized = String(title ?? "").trim().toLowerCase();
    if (normalized.includes("saving throw")) return "Saving Throw Proficiencies";
    if (normalized.includes("mastery")) return "Weapon Mastery";
    if (normalized.includes("weapon")) return "Weapon Proficiencies";
    if (normalized.includes("armor")) return "Armor Training";
    return title || "Proficiency or Trait Grant";
  }

  static #traitGrantLabel(rawValue) {
    const value = String(rawValue ?? "").trim().toLowerCase();
    const labels = {
      "saves:str": "Strength",
      "saves:dex": "Dexterity",
      "saves:con": "Constitution",
      "saves:int": "Intelligence",
      "saves:wis": "Wisdom",
      "saves:cha": "Charisma",
      "weapon:sim": "Simple Weapons",
      "weapon:mar": "Martial Weapons",
      "armor:lgt": "Light Armor",
      "armor:light": "Light Armor",
      "armor:med": "Medium Armor",
      "armor:medium": "Medium Armor",
      "armor:hvy": "Heavy Armor",
      "armor:heavy": "Heavy Armor",
      "armor:shl": "Shields",
      "armor:shield": "Shields"
    };
    if (labels[value]) return labels[value];
    const parts = value.split(":");
    const leaf = parts.at(-1) ?? value;
    const ability = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" }[leaf];
    return ability ?? this.#humanize(leaf);
  }

  static #duplicateCount(values) {
    const seen = new Set();
    let duplicates = 0;
    for (const value of values) {
      if (!value) continue;
      if (seen.has(value)) duplicates++;
      else seen.add(value);
    }
    return duplicates;
  }

  static #validateUniqueSpellSelections(channels) {
    const seen = new Map();
    for (const channel of channels) {
      for (const identifier of channel.identifiers ?? []) {
        if (!identifier) continue;
        const previous = seen.get(identifier);
        if (previous) {
          throw new Error(`${identifier} was selected through both ${previous} and ${channel.channel}. Choose a different spell.`);
        }
        seen.set(identifier, channel.channel);
      }
    }
  }

  static #validateExact(selected, expected, groups, label, { minimum = null } = {}) {
    if (selected.length > expected || selected.length < (minimum ?? expected)) {
      throw new Error(`Choose ${minimum === null ? "exactly" : "at most"} ${expected} ${label}${expected === 1 ? "" : "s"}.`);
    }
    const valid = new Set((groups ?? []).flatMap(group => group.items).filter(item => !item.disabled || item.checked).map(item => item.identifier));
    const invalid = selected.find(identifier => !valid.has(identifier));
    if (invalid) throw new Error(`A selected ${label} is not available from the enabled prioritized source list.`);
  }

  /** A valid row keeps its target. The others lost it, or never had one, and may get one at any level. */
  static #invocationTargetRows(draft, existing, targetCantrips, saved) {
    return existing.filter(item => bindings.has(String(item.system?.identifier ?? ""))).map(item => {
      const { identifier } = item.system;
      const instance = item.getFlag(MODULE_ID, "invocationInstance") ?? {};
      const byHand = manualTarget(draft, item);
      const recorded = draft.items.get(instance.targetCantripItemId);
      const current = byHand ?? (recorded && targetRules(recorded).includes(identifier)
        && this.#spellClassIdentifier(recorded, draft) === "warlock" ? recorded : null);
      return {
        id: item.id, name: item.name, img: item.img, identifier, requirement: requirements[identifier], stale: !current,
        currentItemId: current?.id ?? "", currentProviderItemIds: current ? this.#spellProviderItemIds(current) : [],
        currentAcquisition: current ? WarlockProjectedCantripService.serializeAcquisitions([{ itemId: current.id, providerItemIds: this.#spellProviderItemIds(current) }]) : "",
        currentIdentifier: current?.system?.identifier ?? "", currentName: current?.name ?? "",
        selected: saved[item.id] ?? "",
        options: targetCantrips.filter(cantrip => cantrip.rules?.split("|").includes(identifier))
      };
    });
  }

  /** What the character already has: each Invocation with the cantrip that it improves, or with what it gave. */
  static #ownedInvocations(draft, { replacement, targetRows, options }) {
    const targets = new Map(targetRows.map(row => [row.id, row]));
    return replacement.existing.map(({ id, baseName, img, identifier, sourceUuid, blocked }) => {
      const target = targets.get(id) ?? null;
      const cantrip = target && draft.items.get(target.currentItemId);
      const gave = target ? [] : [...new Set(draft.items.filter(item => this.#isInvocationContent(item, id) && !item.getFlag(MODULE_ID, "pactOfTheTomeBook")).map(item => item.name))];
      // The same Invocation again, on another cantrip, is the one Invocation that this level can replace.
      const again = target && !target.stale && !blocked && replacement.available ? options.find(option => option.identifier === target.identifier) : null;
      return { id, name: baseName, img, uuid: draft.items.get(id)?.uuid ?? sourceUuid, stale: Boolean(target?.stale), target,
        cantrip: cantrip ? { name: cantrip.name, img: cantrip.img } : null, gave: gave.join(", "),
        changeTo: again?.uuid ?? "" };
    }).sort((left, right) => Number(right.stale) - Number(left.stale) || left.name.localeCompare(right.name, game.i18n.lang));
  }

  static #validateInvocations(context, selections, removed, retargets = new Map()) {
    const byUuid = new Map(context.options.map(option => [option.uuid, option]));
    const seen = new Map();
    const targets = new Set((context.replacement?.existing ?? []).filter(row => row.id !== removed)
      .map(row => ({ identifier: row.identifier, target: retargets.get(row.id) ?? row.targetIdentifier }))
      .filter(row => row.target).map(row => `${row.identifier}:${row.target}`));
    for (const selection of selections) {
      const option = byUuid.get(selection.uuid);
      if (!option) throw new Error("A selected Eldritch Invocation is not available from the enabled sources.");
      if (option.minimumLevel > Number(context.targetClassLevel ?? Infinity)) {
        throw new Error(`${option.name} requires Warlock level ${option.minimumLevel}.`);
      }
      if (option.alreadyKnown && !option.repeatable) throw new Error(`${option.name} is already known and is not repeatable.`);
      const count = (seen.get(option.uuid) ?? 0) + 1;
      seen.set(option.uuid, count);
      if (count > 1 && !option.repeatable) throw optionError(`${option.name} cannot be selected more than once.`);
      if (option.targetCantrip) {
        if (!selection.targetIdentifier) throw new Error(`Choose the cantrip augmented by ${option.name}.`);
        if (!context.targetCantrips.some(cantrip => cantrip.identifier === selection.targetIdentifier && (!bindings.has(option.identifier) || cantrip.rules?.split("|").includes(option.identifier)))) {
          throw optionError(`The selected cantrip is not eligible for ${option.name}.`);
        }
        const key = `${option.identifier}:${selection.targetIdentifier}`;
        if (targets.has(key)) throw new Error(`${option.name} must target a different cantrip each time it is selected.`);
        targets.add(key);
      }
    }
  }

  static #validatePendingInvocationTargets(context, selections, selectedCantrips) {
    const selected = new Set(selectedCantrips ?? []);
    for (const selection of selections) {
      if (!selection.targetIdentifier) continue;
      const target = context.targetCantrips.find(cantrip => cantrip.identifier === selection.targetIdentifier);
      if (!target) continue;
      const hasExisting = (target.acquisitions ?? []).length > 0;
      if (!hasExisting && target.pendingSelectable && !selected.has(target.identifier)) {
        throw new Error(`${target.name} must be selected as a Warlock cantrip during this Level Up before an Eldritch Invocation can augment it.`);
      }
    }
  }

  static #validateInvocationTargetSurvival(context, selections, {
    removeInvocationId = "",
    removeCantripId = "",
    pendingCantripIdentifiers = new Set()
  } = {}) {
    const pending = new Set(pendingCantripIdentifiers ?? []);
    for (const selection of selections ?? []) {
      if (!selection.targetIdentifier) continue;
      const target = context.targetCantrips.find(cantrip => cantrip.identifier === selection.targetIdentifier);
      if (!target) continue;
      const survives = WarlockProjectedCantripService.targetSurvives({
        acquisitions: target.acquisitions ?? [],
        pendingSelected: pending.has(target.identifier)
      }, {
        removeInvocationId,
        removeCantripId
      });
      if (!survives) {
        throw new Error(`${target.name} cannot be targeted because every eligible acquisition will be removed during this Level Up.`);
      }
    }
  }

  static async #recordSubclassCantrips(draft, cls, caster, state, {
    createdSpellIds, selectedCantrips, original, addCantripIdentifier
  }) {
    const options = { classIdentifier: cls.system.identifier, workflow: "levelUp" };
    const subclass = draft.items.get(caster.itemId);
    const sources = new Set(this.#advancementData(subclass).filter(entry => entry.type === "ItemGrant")
      .flatMap(entry => (entry.configuration?.items ?? []).map(item => item.uuid)));
    const matched = draft.items.filter(item => {
      if (!ManagedItemChoiceLedgerService.hasManagedSpellChoices(item, options)) return false;
      const link = item.getFlag("dnd5e", "advancementOrigin") ?? "";
      const root = item.getFlag("dnd5e", "advancementRoot") ?? "";
      return link.split(".")[0] === caster.itemId || root.split(".")[0] === caster.itemId
        || sources.has(item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource);
    });
    if (!matched.length) return;
    if (matched.length !== 1) throw new Error("Cannot identify a unique native subclass cantrip ItemChoice.");
    const [owner] = matched;
    const level = Number(state.targetClassLevel);
    const related = createdSpellIds.map(id => draft.items.get(id)).filter(item => item?.system?.level === 0);
    const contextual = SubclassCantripReconciliationService.records(draft, SubclassSpellcastingService.find(draft, cls.system.identifier));
    if (contextual.length) {
      if (contextual.length !== 1 || contextual[0].owner.id !== owner.id) throw new Error("Ambiguous subclass cantrip acquisition ownership.");
      const match = contextual[0];
      if (selectedCantrips.length && level === match.descriptor.acquisitionLevel) {
        await ManagedItemChoiceLedgerService.reconcile(draft, owner, [{ level, advancementId: match.id,
          items: related.filter(item => selectedCantrips.includes(item.system.identifier)) }], options);
      }
      if (original && addCantripIdentifier) {
        const replacement = related.find(item => item.system.identifier === addCantripIdentifier);
        await ManagedItemChoiceLedgerService.replaceContextualChoice(draft, match, original, replacement);
      }
      // Later growth belongs to the subclass ScaleValue, not the one-time
      // Feature choice. Never invent a new native advancement bucket.
      return;
    }
    const acquisitions = [];
    if (selectedCantrips.length) acquisitions.push({
      level, items: related.filter(item => selectedCantrips.includes(item.system.identifier))
    });
    if (original && addCantripIdentifier) acquisitions.push({
      level,
      items: related.filter(item => item.system.identifier === addCantripIdentifier),
      original,
      originalLevel: original.getFlag(MODULE_ID, "levelUpSpell")?.acquiredAtClassLevel
    });
    if (acquisitions.length) {
      await ManagedItemChoiceLedgerService.reconcile(draft, owner, acquisitions, options);
    }
  }

  static async #createSpells(draft, cls, entries, state) {
    const existing = new Set(draft.items
      .filter(item => item.type === "spell" && this.#isNormalClassSpell(item, cls))
      .map(item => item.system?.identifier)
      .filter(Boolean));
    const createData = [];
    for (const entry of entries) {
      if (!entry.option || existing.has(entry.option.identifier)) continue;
      const document = await fromUuid(entry.option.uuid);
      if (!document) throw new Error(`Unable to load spell: ${entry.option.name}.`);
      const data = document.toObject();
      delete data._id;
      data.system ??= {};
      data.system.ability = entry.ability ?? cls.system?.spellcasting?.ability ?? data.system.ability ?? "";
      data.system.method = AdditionalNativeSpellProgressionService.spellMethod(cls.system?.spellcasting?.progression);
      SpellPreparationPolicyService.applyToData(data, {
        explicitPrepared: entry.prepared,
        category: entry.category,
        accessModel: entry.accessModel
      });
      data.system.sourceItem = entry.sourceItem ?? `class:${cls.system?.identifier}`;
      data.flags ??= {};
      data.flags.dnd5e ??= {};
      data.flags.dnd5e.sourceId = document.uuid;
      data.flags[MODULE_ID] = {
        ...(data.flags[MODULE_ID] ?? {}),
        levelUpSpell: {
          transactionId: state.transactionId,
          classIdentifier: cls.system?.identifier,
          classItemId: cls.id,
          subclassItemId: entry.subclassItemId ?? null,
          accessModel: entry.accessModel ?? null,
          acquiredAtCharacterLevel: state.targetCharacterLevel,
          acquiredAtClassLevel: state.targetClassLevel,
          category: entry.category,
          featureItemId: entry.featureItemId ?? null,
          sourceUuid: document.uuid
        },
        ...(entry.featureItemId ? {
          featureAcquisition: {
            category: entry.category,
            featureItemId: entry.featureItemId,
            classIdentifier: cls.system?.identifier,
            classItemId: cls.id,
            subclassItemId: entry.subclassItemId ?? null,
            transactionId: state.transactionId,
            acquiredAtCharacterLevel: state.targetCharacterLevel,
            acquiredAtClassLevel: state.targetClassLevel,
            sourceUuid: document.uuid
          }
        } : {})
      };
      createData.push(data);
      existing.add(entry.option.identifier);
    }
    if (!createData.length) return [];
    const created = await draft.createEmbeddedDocuments("Item", createData);
    return created.map(item => item.id);
  }

  static async #createInvocation(draft, cls, context, selection, state, registry, laterCantrips = []) {
    const option = context.options.find(row => row.uuid === selection.uuid);
    if (!option) throw new Error("The selected Eldritch Invocation is no longer available.");
    const document = await fromUuid(option.uuid);
    if (!document) throw new Error(`Unable to load ${option.name}.`);
    if (!meetsItemPrerequisites(itemPrerequisites(document), itemPrerequisiteIndex(draft.items))) {
      throw new Error(`${option.name} requires ${option.prerequisiteLabelsString}.`);
    }
    document.system?.assertPrerequisites?.(draft, {
      level: Number(state.targetClassLevel),
      showMessage: false,
      throwError: true
    });
    const before = new Set(draft.items.map(item => item.id));
    // Existing CB handler owns some nested Feature ItemChoices (notably the
    // Pact of the Tome spells). Preserve the source Advancements on the final
    // Item, but keep them out of this native acquisition queue.
    const { manager, data, removed } = InvocationChoiceService.createManager(draft, document, cls.system?.identifier, registry);
    if (manager.steps.length) {
      const session = InvocationChoiceService.createSession(manager, registry, state, InvocationChoiceService.root(selection.slot, option.uuid)).attach();
      try {
        const result = await this.#runManager(manager);
        if (!result.completed) throw optionError(`${option.name} Advancement was cancelled.`);
      } finally {
        session.detach();
      }
    } else await draft.createEmbeddedDocuments("Item", [data]);
    const item = draft.items.find(candidate => !before.has(candidate.id)
      && candidate.type === document.type
      && candidate.system?.identifier === document.system?.identifier);
    if (!item) throw new Error(`${option.name} was not created on the Level Up draft.`);
    await ManagedFeatureAdvancementBridge.restoreItem(item, removed);

    const target = option.targetCantrip
      ? draft.items.find(candidate => candidate.type === "spell" && candidate.system?.identifier === selection.targetIdentifier)
      : null;
    // The cantrips of a new Pact of the Tome come after its Invocation, and the target is written then.
    if (option.targetCantrip && !target && !laterCantrips.includes(selection.targetIdentifier)) {
      throw new Error(`The target cantrip for ${option.name} was not found after spell selections were applied.`);
    }

    const advancementOwner = draft.items.get(context.advancementOwnerId) ?? cls;
    await item.update({
      [`flags.dnd5e.sourceId`]: document.uuid,
      [`flags.dnd5e.advancementOrigin`]: `${advancementOwner.id}.${context.advancementId}`,
      [`flags.dnd5e.advancementRoot`]: advancementOwner.getFlag?.("dnd5e", "advancementRoot")
        ?? `${cls.id}.${context.advancementId}`,
      [`flags.${MODULE_ID}.invocationInstance`]: {
        instanceId: foundry.utils.randomID(),
        transactionId: state.transactionId,
        classIdentifier: cls.system?.identifier ?? "warlock",
        classItemId: cls.id,
        advancementId: context.advancementId,
        sourceUuid: document.uuid,
        identifier: document.system?.identifier ?? option.identifier,
        acquiredAtCharacterLevel: state.targetCharacterLevel,
        acquiredAtWarlockLevel: state.targetClassLevel,
        targetCantripItemId: target?.id ?? null,
        targetCantripIdentifier: target?.system?.identifier ?? null,
        targetCantripName: target?.name ?? null,
        repeatable: option.repeatable
      }
    });
    return item;
  }

  static async #deleteInvocationCascade(draft, invocationId) {
    const owner = draft.items.get(invocationId);
    if (!owner) return [];
    const beforeIds = new Set(draft.items.map(item => item.id));

    // Character Builder-owned Tome documents are not native Advancement
    // contents, so remove them explicitly before deleting the Invocation.
    await PactOfTheTomeService.cleanup(draft, invocationId);

    // D&D5e Cast activities delete their cached spells from an un-awaited
    // onDelete hook. Removing the cached spell first ensures that hook resolves
    // no document and prevents a second delete request for the same embedded ID.
    const cachedSpellIds = draft.items.filter(item => {
      const cachedFor = String(item.getFlag("dnd5e", "cachedFor") ?? "");
      return cachedFor.includes(`.Item.${invocationId}.`);
    }).map(item => item.id).filter(id => draft.items.get(id));
    if (cachedSpellIds.length) {
      await draft.deleteEmbeddedDocuments("Item", cachedSpellIds, {
        deleteContents: false,
        characterBuilderInvocationCascade: true
      });
    }

    // The cached activity contents are already gone, so delete only the root.
    // `deleteContents` stays false to keep D&D5e from scheduling a competing
    // content deletion while the ItemChoice replacement is being reconciled.
    if (draft.items.get(invocationId)) {
      await draft.deleteEmbeddedDocuments("Item", [invocationId], {
        deleteContents: false,
        characterBuilderInvocationCascade: true
      });
    }

    // Defensive cleanup is limited to explicit Advancement or Character
    // Builder ownership. Cached spells are intentionally excluded because they
    // were handled before the root deletion.
    const leftovers = draft.items.filter(item => this.#isInvocationContent(item, invocationId))
      .map(item => item.id);
    if (leftovers.length) {
      await draft.deleteEmbeddedDocuments("Item", leftovers, {
        deleteContents: false,
        characterBuilderInvocationCascade: true
      });
    }

    return [...beforeIds].filter(id => !draft.items.get(id));
  }

  static #isInvocationContent(item, invocationId) {
    const origin = String(item.getFlag("dnd5e", "advancementOrigin") ?? "");
    const root = String(item.getFlag("dnd5e", "advancementRoot") ?? "");
    const cachedFor = String(item.getFlag("dnd5e", "cachedFor") ?? "");
    return origin.startsWith(`${invocationId}.`)
      || root.startsWith(`${invocationId}.`)
      || cachedFor.includes(`.Item.${invocationId}.`)
      || item.getFlag(MODULE_ID, "featureAcquisition")?.featureItemId === invocationId
      || item.getFlag(MODULE_ID, "featureGrantedSpell")?.featureItemId === invocationId
      || item.getFlag(MODULE_ID, "pactOfTheTomeSelection")?.invocationItemId === invocationId
      || item.getFlag(MODULE_ID, "pactOfTheTomeBook")?.invocationItemId === invocationId;
  }

  static async #writeInvocationAdvancementValue(cls, advancementId, targetLevel, itemIds, replacementRecord = null) {
    if (!advancementId || (!itemIds.length && !replacementRecord)) return;
    const advancement = readAdvancementRecords(cls)[advancementId];
    if (!advancement) return;
    advancement.value ??= { added: {}, replaced: {} };
    advancement.value.added ??= {};
    advancement.value.replaced ??= {};
    advancement.value.added[String(targetLevel)] ??= {};
    for (const id of itemIds) {
      const item = cls.actor.items.get(id);
      const uuid = item?.getFlag("dnd5e", "sourceId") ?? item?._stats?.compendiumSource;
      if (uuid) advancement.value.added[String(targetLevel)][id] = uuid;
    }
    if (replacementRecord) {
      advancement.value.replaced[String(targetLevel)] = {
        level: Number(replacementRecord.originalLevel ?? targetLevel),
        original: replacementRecord.original,
        replacement: replacementRecord.replacement
      };
    }
    await writeAdvancementValue(cls, advancementId, advancement.value);
  }

  static #findAdvancementItemLevel(cls, advancementId, itemId) {
    const advancement = readAdvancementRecords(cls)[advancementId];
    for (const [level, items] of Object.entries(advancement?.value?.added ?? {})) {
      if (Object.prototype.hasOwnProperty.call(items ?? {}, itemId)) return Number(level);
    }
    return Number(cls.system?.levels ?? 1);
  }

  static async #rebindCreatedInvocationTargets(draft, cls, bindings = [], {
    preferredCantripItemIds = [],
    transactionId = ""
  } = {}) {
    if (!(bindings ?? []).length) return;
    const updates = [];
    for (const binding of bindings) {
      const invocation = draft.items.get(binding.invocationItemId);
      if (!invocation) continue;
      const candidates = draft.items
        .filter(item => item.type === "spell"
          && Number(item.system?.level ?? 0) === 0
          && String(item.system?.identifier ?? "") === String(binding.targetIdentifier ?? "")
          && this.#spellClassIdentifier(item, draft) === String(cls.system?.identifier ?? "warlock"))
        .map(item => ({
          item,
          itemId: item.id,
          transactionId: item.getFlag(MODULE_ID, "levelUpSpell")?.transactionId ?? ""
        }));
      const selected = WarlockProjectedCantripService.selectTargetCandidate(candidates, {
        preferredItemIds: preferredCantripItemIds,
        transactionId
      });
      const target = selected?.item ?? null;
      if (!target) {
        throw new Error(`The surviving target cantrip for ${invocation.name} was not found after Invocation replacement cleanup.`);
      }
      const instance = foundry.utils.deepClone(invocation.getFlag(MODULE_ID, "invocationInstance") ?? {});
      instance.targetCantripItemId = target.id;
      instance.targetCantripIdentifier = target.system?.identifier ?? binding.targetIdentifier ?? null;
      instance.targetCantripName = target.name ?? null;
      updates.push({
        _id: invocation.id,
        [`flags.${MODULE_ID}.invocationInstance`]: instance
      });
    }
    if (updates.length) await draft.updateEmbeddedDocuments("Item", updates);
  }

  static async #refreshCantripAugments(draft) {
    const invocations = draft.items.filter(item => item.getFlag(MODULE_ID, "invocationInstance"));
    const byCantrip = new Map();
    for (const invocation of invocations) {
      const data = invocation.getFlag(MODULE_ID, "invocationInstance");
      if (!data?.targetCantripItemId) continue;
      const rows = byCantrip.get(data.targetCantripItemId) ?? [];
      rows.push({
        invocationItemId: invocation.id,
        instanceId: data.instanceId ?? null,
        name: invocation.name,
        identifier: data.identifier,
        sourceUuid: data.sourceUuid,
        acquiredAtCharacterLevel: data.acquiredAtCharacterLevel,
        acquiredAtWarlockLevel: data.acquiredAtWarlockLevel
      });
      byCantrip.set(data.targetCantripItemId, rows);
    }
    const updates = [];
    for (const cantrip of draft.items.filter(item => item.type === "spell" && Number(item.system?.level ?? 0) === 0)) {
      updates.push({
        _id: cantrip.id,
        [`flags.${MODULE_ID}.eldritchInvocationAugments`]: byCantrip.get(cantrip.id) ?? []
      });
    }
    if (updates.length) await draft.updateEmbeddedDocuments("Item", updates);
  }

  static #runManager(manager) {
    return NativeAdvancementModalGuard.run(manager);
  }

  static #isInvocation(item) {
    return item.getFlag(MODULE_ID, "invocationInstance")
      || item.system?.type?.subtype === "eldritchInvocation"
      || item.system?.type?.subtype === "eldritchInvocationOption"
      || /invocation/i.test(item.system?.requirements ?? "");
  }

  static #invocationTargetsCantrip(document) {
    const identifier = String(document.system?.identifier ?? this.#slug(document.name));
    return bindings.has(identifier)
      || /choose one of your known warlock cantrips/i.test(document.system?.description?.value ?? "");
  }

  static #cantripScalingThreshold(level) {
    if (level >= 17) return 4;
    if (level >= 11) return 3;
    if (level >= 5) return 2;
    return 1;
  }

  static #levelLabel(level) {
    const value = Number(level ?? 0);
    return value === 0 ? "Cantrip" : `Level ${value}`;
  }

  static #ruleNote(model, className, spellCount, automaticCount, cls = null) {
    if (model === "fullList" && SpellPreparationCadenceService.allowsLongRest(cls)) {
      const preparation = spellCount > 0 ? ` Prepare up to ${spellCount} more spell${spellCount === 1 ? "" : "s"} to fill the ${className} prepared list.` : ` The ${className} prepared list has no free place.`;
      return `${className} automatically receives ${automaticCount} newly accessible class-list spell${automaticCount === 1 ? "" : "s"}.${preparation}`;
    }
    if (model === "fullList") return `${className} automatically receives ${automaticCount} newly accessible class-list spells.${spellCount > 0 ? ` Choose ${spellCount} additional ordinary spell${spellCount === 1 ? "" : "s"} to prepare from the class list.` : " Only unresolved cantrip choices require input."}`;
    if (model === "spellbook") return `${className} adds ${spellCount} Wizard spellbook spells at this class level, before any Savant bonus, and prepares from the book.`;
    if (model === "limited") return `${className} learns ${spellCount} new spell${spellCount === 1 ? "" : "s"} from the class list at this class level. Learned spells are always ready to cast.`;
    return "No class spell selection is required.";
  }

  static #draftSnapshot(draft) {
    return {
      system: foundry.utils.deepClone(draft._source?.system ?? draft.toObject().system ?? {}),
      flags: foundry.utils.deepClone(draft._source?.flags ?? draft.toObject().flags ?? {}),
      items: draft.items.map(item => foundry.utils.deepClone(item._source ?? item.toObject()))
    };
  }

  static async #restoreDraft(draft, snapshot) {
    const update = this.#flattenPlain({ system: snapshot.system, flags: snapshot.flags });
    await draft.update(update, { characterBuilderLevelUpRollback: true });
    const ids = draft.items.map(item => item.id);
    if (ids.length) {
      await draft.deleteEmbeddedDocuments("Item", ids, {
        deleteContents: true,
        characterBuilderLevelUpRollback: true
      });
    }
    if (snapshot.items.length) {
      await draft.createEmbeddedDocuments("Item", foundry.utils.deepClone(snapshot.items), {
        keepId: true,
        characterBuilderLevelUpRollback: true
      });
    }
  }

  static #flattenPlain(value, prefix = "", output = {}) {
    if (Array.isArray(value) || value === null || typeof value !== "object") {
      if (prefix) output[prefix] = foundry.utils.deepClone(value);
      return output;
    }
    const keys = Object.keys(value);
    if (!keys.length) {
      if (prefix) output[prefix] = {};
      return output;
    }
    for (const key of keys) this.#flattenPlain(value[key], prefix ? `${prefix}.${key}` : key, output);
    return output;
  }

  /** The title of a block shows the item that gives its choice. Without one, it shows the class. */
  static #addBlockImages(draft, cls, blocks) {
    for (const block of blocks) block.img = (draft.items.get(block.featureItemId ?? block.advancementOwnerId) ?? cls).img;
  }

  static #emptySavantContext() {
    return { count: 0, featureItemId: null, schoolName: "", school: "", groups: [], levelGroups: [], selectedCount: 0, note: "" };
  }

  static #emptyInvocationContext() {
    return {
      advancementId: null,
      count: 0,
      allowReplacement: false,
      options: [],
      slots: [],
      targetCantrips: [],
      targetRows: [],
      owned: [],
      targetClassLevel: 0,
      replacement: { available: false, existing: [], options: [] },
      note: ""
    };
  }

  static #emptyContext(note) {
    return {
      className: "",
      classIdentifier: "",
      oldClassLevel: 0,
      newClassLevel: 0,
      characterLevel: 0,
      model: "none",
      progression: "none",
      maximumSpellLevel: 0,
      cantripCount: 0,
      spellCount: 0,
      selectedCantripCount: 0,
      selectedSpellCount: 0,
      requiredSpellSelections: 0,
      selectedSpellSelections: 0,
      spellSelectionComplete: true,
      duplicateSelectionCount: 0,
      cantripGroups: [],
      cantripLevelGroups: [],
      spellGroups: [],
      spellLevelGroups: [],
      automaticGroups: [],
      automaticCount: 0,
      automaticItemGrants: [],
      automaticItemGrantCount: 0,
      savant: this.#emptySavantContext(),
      invocations: this.#emptyInvocationContext(),
      metamagic: MetamagicService.emptyContext(),
      sourceFeats: { active: false },
      nativeChoices: { active: false, complete: true, sections: [], swaps: [] },
      replacement: { available: false, existing: [], options: [] },
      cantripReplacement: { available: false, existing: [], options: [] },
      features: {
        spellSections: [], targetSpellSections: [], replacementSections: [], optionSections: [],
        wildShape: { count: 0, options: [], groups: [] },
        land: { required: false, options: [], hasAutomatic: false },
        required: 0, selected: 0, complete: true, hasChoices: false, hasAutomatic: false, noWork: true
      },
      subclassCaster: null,
      magicalSecrets: { active: false, featureItemId: null, bardBaseSpellIdentifiers: [] },
      hasChoices: false,
      hasAutomatic: false,
      complete: false,
      noAdditionalWork: true,
      cantripScaling: { characterLevel: 0, threshold: 1, note: "" },
      note
    };
  }

  static #humanize(value) {
    return String(value ?? "").replace(/([a-z])([A-Z])/g, "$1 $2")
      .split(/[-_]/g).filter(Boolean)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  }

  static #slug(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
}
