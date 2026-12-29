import { classListOptions } from "./warcraft-content-compatibility.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { eligibleWarcraftSpell } from "./warcraft-progression-service.mjs";
import { AdditionalNativeSpellProgressionService } from "./additional-native-spell-progression-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { knownSpellNotes } from "../utils/spell-source.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { DraftManager } from "./draft-manager.mjs";
import { PactOfTheTomeService } from "./pact-of-the-tome-service.mjs";
import { SpellcastingRulesService } from "./spellcasting-rules-service.mjs";
import { SpellPreparationCadenceService } from "./spell-preparation-cadence-service.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { AdditionalCantripEntitlementService } from "./additional-cantrip-entitlement-service.mjs";
import { advancementName } from "../utils/advancement-utils.mjs";
import { AdvancementService } from "./advancement-service.mjs";
import { ManagedItemChoiceLedgerService } from "./managed-item-choice-ledger-service.mjs";
import { t, tn } from "../utils/i18n.mjs";

const sourceUuid = item => item?.getFlag?.("dnd5e", "sourceId") ?? item?._stats?.compendiumSource ?? null;

/**
 * Populates native Spell Items during creation. Spell Items, slots, and casting
 * remain native D&D5e data; Character Builder only governs class-authorized
 * preparation choices and their timing.
 */
export class SpellAccessService {
  static async buildContext(draft, registry) {
    const cls = draft.items.find(item => item.type === "class") ?? null;
    if (!cls) return this.#emptyContext(t("CB.SpellAccess.SelectAClassBeforeConfiguringSpell"));

    const identifier = cls.system.identifier;
    const progression = cls.system.spellcasting?.progression ?? "none";
    const model = this.#modelFor(cls);
    const state = DraftManager.getBuildState(draft);
    const saved = state.spellAccess ?? {};

    if (progression === "none" || model === "none") {
      return {
        ...this.#emptyContext(t("CB.SpellAccess.HasNoLevel1ClassSpell", { clsName: cls.name })),
        className: cls.name,
        classIdentifier: identifier,
        model,
        saved: Boolean(state.spellAccessSaved),
        noSpellcasting: true
      };
    }

    let pool;
    try {
      pool = (await this.#classSpellPool(identifier, registry, draft)).filter(spell => eligibleWarcraftSpell(draft, spell));
    } catch (error) {
      return { ...this.#emptyContext(t("CB.SpellAccess.CastsSpellsButNoEnabledSource", { clsName: cls.name, message: error.message })),
        className: cls.name, classIdentifier: identifier, model, noSpellcasting: false, listMissing: true };
    }
    const classLevel = Number(cls.system.levels ?? 1);
    const maximumSpellLevel = this.#maximumSpellLevel(progression, classLevel, draft);
    const nativeAvailableLevels = AdditionalNativeSpellProgressionService.isAdditionalRegistered(progression)
      ? new Set(AdditionalNativeSpellProgressionService.availableSpellLevels(progression, classLevel, draft))
      : null;
    // ScaleValue is the base class entitlement. Selected features that add to
    // the derived cantrips-known scale are projected separately and never
    // subtracted from the raw class progression.
    const baseCount = this.#scaleValue(cls, classLevel, { identifier: "cantrips-known", title: "cantrips known" });
    const grants = AdditionalCantripEntitlementService.grants(draft, cls);
    const cantripCount = Math.max(0,baseCount-CantripAcquisitionService.baseCoverage(draft,cls,classLevel,baseCount,grants));
    const additionalCantripGrants = grants.map(grant=>({...grant,entitlementCount:grant.count,count:Math.max(0,grant.count-
      new Set(CantripAcquisitionService.featureItems(draft,cls,grant,{nativeOnly:true}).map(item=>CantripAcquisitionService.identifier(item))).size)})).filter(grant=>grant.count);
    const knownCantrips=CantripAcquisitionService.known(draft,cls,{exclude:item=>Boolean(item.getFlag?.(MODULE_ID,"classSpellAccess"))});

    const maxPrepared = this.#scaleValue(cls, classLevel, { identifier: "max-prepared" });
    const initialPreparedCount = ["fullList", "spellbook"].includes(model) ? maxPrepared : 0;
    const spellCount = model === "spellbook" ? (classLevel === 1 ? 6 : 2)
      : model === "limited" ? maxPrepared : 0;

    const cantrips = registry.preferOptions(pool.filter(option => Number(option.system?.level ?? -1) === 0));
    const leveled = registry.preferOptions(pool.filter(option => {
      const level = Number(option.system?.level ?? -1);
      return level >= 1 && level <= maximumSpellLevel
        && (!nativeAvailableLevels || nativeAvailableLevels.has(level));
    }));

    const selectedCantrips = new Set(saved.classIdentifier === identifier ? saved.cantrips ?? [] : []);
    const selectedSpells = new Set(saved.classIdentifier === identifier ? saved.spells ?? [] : []);
    const alwaysPreparedIdentifiers = model === "fullList"
      ? await this.#alwaysPreparedClassSpellIdentifiers(draft, cls)
      : new Set();
    const selectedPreparedSpells = new Set((saved.classIdentifier === identifier ? saved.preparedSpells ?? [] : [])
      .filter(spellIdentifier => !alwaysPreparedIdentifiers.has(String(spellIdentifier))));
    const notes = knownSpellNotes(draft, { exclude: item => Boolean(item.getFlag?.(MODULE_ID, "classSpellAccess")) });
    const decorate = (option, selected, { disabled = false, disabledReason = "" } = {}) => {
      const level = Number(option.system?.level ?? 0);
      return {
        ...option,
        selected: !disabled && selected.has(option.identifier),
        disabled: Boolean(disabled || option.disabled),
        disabledReason: disabledReason || option.disabledReason || "",
        knownNote: notes.get(option.identifier) ?? "",
        level,
        levelLabel: level === 0 ? t("CB.Common.Cantrip") : t("CB.Common.Level", { level })
      };
    };

    // Chosen in Class Features, below the feature that gives them.
    const tomeItem = identifier === "warlock" ? PactOfTheTomeService.findInvocation(draft) : null;
    const chosenBefore = new Map([
      ...additionalCantripGrants.flatMap(grant => CreationPlanService.featureSpells(state, grant.sourceUuid, "cantrips").map(row => [row, grant.featureName])),
      ...tomeItem ? ["cantrips", "rituals"].flatMap(kind => CreationPlanService.featureSpells(state, sourceUuid(tomeItem), kind)).map(row => [row, tomeItem.name]) : []
    ]);
    const elsewhere = option => chosenBefore.has(option.identifier) ? t("CB.SpellAccess.AlreadyChosenWith", { identifier: chosenBefore.get(option.identifier) }) : "";
    const cantripOptions = cantrips.map(option => {
      const disabledReason = elsewhere(option) || (knownCantrips.has(option.identifier) ? notes.get(option.identifier) ?? t("CB.Common.AlreadyKnown2") : "");
      return decorate(option, selectedCantrips, { disabled: Boolean(disabledReason), disabledReason });
    });
    const additionalCantripSections = additionalCantripGrants.map(grant => {
      const selected = new Set(CreationPlanService.featureSpells(state, grant.sourceUuid, "cantrips"));
      const options = cantrips.map(option => decorate(option, selected, {
        disabled:knownCantrips.has(option.identifier),disabledReason:knownCantrips.has(option.identifier)?notes.get(option.identifier)??t("CB.Common.AlreadyKnown2"):""
      }));
      return {
        ...grant,
        groups: registry.groupOptions(options)
      };
    });
    const spellSelectionState = model === "fullList" ? selectedPreparedSpells : selectedSpells;
    const spellOptions = leveled.map(option => {
      const alwaysPrepared = alwaysPreparedIdentifiers.has(String(option.identifier));
      const disabledReason = alwaysPrepared
        ? t("CB.SpellAccess.AlwaysPreparedByAClassFeature", { clsName: cls.name })
        : elsewhere(option);
      return decorate(option, spellSelectionState, { disabled: Boolean(disabledReason), disabledReason });
    });
    // A spellbook class prepares from the spells that it just wrote in the book.
    const preparedOptions = model === "spellbook"
      ? leveled.filter(option => selectedSpells.has(option.identifier)).map(option => decorate(option, selectedPreparedSpells))
      : spellOptions;
    const rules = this.#rules(cls, { model, listCount: leveled.length, count: model === "limited" ? spellCount : initialPreparedCount, spellCount });
    const pactOfTheTome = identifier === "warlock"
      ? await PactOfTheTomeService.buildContext(draft, registry, {
        mode: "acquisition",
        selectedCantrips: tomeItem ? CreationPlanService.featureSpells(state, sourceUuid(tomeItem), "cantrips") : [],
        selectedRituals: tomeItem ? CreationPlanService.featureSpells(state, sourceUuid(tomeItem), "rituals") : [],
        transactionId: `creation:${draft.id}`,
        classItem: cls
      })
      : { active: false, complete: true, cantripGroups: [], ritualGroups: [] };

    return {
      classLevel,
      className: cls.name,
      classIdentifier: identifier,
      progression,
      model,
      maximumSpellLevel,
      cantripCount,
      additionalCantripCount: additionalCantripGrants.reduce((sum, grant) => sum + grant.count, 0),
      additionalCantripSections,
      spellCount,
      initialPreparedCount,
      selectedCantripCount: cantripOptions.filter(option=>option.selected).length,
      selectedSpellCount: selectedSpells.size,
      selectedPreparedCount: preparedOptions.filter(option => option.selected).length,
      needsCantripChoice: cantripCount > 0,
      needsSpellChoice: ["limited", "spellbook"].includes(model) && spellCount > 0,
      needsPreparedChoice: initialPreparedCount > 0,
      cantripGroups: registry.groupOptions(cantripOptions),
      spellGroups: registry.groupOptions(spellOptions),
      preparedGroups: registry.groupOptions(preparedOptions),
      alwaysPreparedCount: spellOptions.filter(option => option.disabled).length,
      rules,
      saved: Boolean(state.spellAccessSaved && saved.classIdentifier === identifier),
      noSpellcasting: false,
      pactOfTheTome
    };
  }

  /** The three rules that differ between classes, always shown in the same place. */
  static #rules(cls, { model, listCount, count, spellCount }) {
    const cadence = SpellPreparationCadenceService;
    const access = {
      fullList: [t("CB.SpellAccess.TheWholeList", { clsName: cls.name }), t("CB.SpellAccess.SpellsGoToYourSheet", { listCount })],
      spellbook: [t("CB.SpellAccess.SpellsInYourSpellbook", { spellCount }), t("CB.SpellAccess.OnlyTheSpellsInTheBook")],
      limited: [t("CB.SpellAccess.OnlyTheSpellsYouChoose"), t("CB.SpellAccess.TheRestOfTheListStays")]
    }[model];
    const change = {
      [cadence.LONG_REST]: [t("CB.SpellAccess.AfterALongRest"), t("CB.SpellAccess.YouCanChangeAnyOfThem")],
      [cadence.LONG_REST_REPLACE_ONE]: [t("CB.SpellAccess.AfterALongRest"), t("CB.SpellAccess.YouCanChangeOneOfThem")],
      [cadence.LEVEL_UP]: [t("CB.SpellAccess.WhenYouGainALevel", { clsName: cls.name }), t("CB.SpellAccess.YouCanReplaceOneOfThem")]
    }[cadence.forClass(cls)];
    const fallback = model === "limited" ? [t("CB.SpellAccess.WhenYouGainALevel", { clsName: cls.name }), t("CB.SpellAccess.YouCanReplaceOneOfThem")]
      : [t("CB.SpellAccess.SeeTheClassText"), t("CB.SpellAccess.TheClassDataDoesNotSay")];
    return {
      cards: [
        { icon: "fa-book-open", label: t("CB.SpellAccess.SpellsOnYourSheet"), value: access[0], detail: access[1] },
        { icon: "fa-list-check", label: t("CB.SpellAccess.PreparedNow"), value: tn("CB.SpellAccess.SpellCount", count, { count }), detail: t("CB.SpellAccess.CantripsAndAlwaysPreparedSpellsDo") },
        { icon: "fa-rotate", label: t("CB.SpellAccess.WhenTheyChange"), value: (change ?? fallback)[0], detail: (change ?? fallback)[1] }
      ],
      // LIMITATION (D&D5e 6.1.2): no field says whether a class receives its whole
      // list or when it changes prepared spells. SpellcastingRulesService explains the order.
      assumed: SpellcastingRulesService.forClass(cls)?.source === "default"
    };
  }

  static async save(draft, registry, formData) {
    const cls = draft.items.find(item => item.type === "class");
    if (!cls) throw new Error(t("CB.SpellAccess.SelectAClassBeforeSavingSpell"));

    const identifier = cls.system.identifier;
    const progression = cls.system.spellcasting?.progression ?? "none";
    const model = this.#modelFor(cls);

    if (progression === "none" || model === "none") {
      const oldIds = draft.items
        .filter(item => item.getFlag(MODULE_ID, "classSpellAccess"))
        .map(item => item.id);
      if (oldIds.length) await draft.deleteEmbeddedDocuments("Item", oldIds);
      await DraftManager.setBuildState(draft, {
        spellAccess: { classIdentifier: identifier, cantrips: [], spells: [] },
        spellAccessSaved: true
      });
      return { created: 0 };
    }

    await registry.load?.();
    const context = await this.buildContext(draft, registry);
    if (context.listMissing) throw new Error(context.note);
    const selectedCantrips = [...new Set(formData.getAll("spellAccess.cantrips").map(String))];
    const state = DraftManager.getBuildState(draft);
    const selectedAdditionalCantrips = Object.fromEntries((context.additionalCantripSections ?? [])
      .map(section => [section.key, CreationPlanService.featureSpells(state, section.sourceUuid, "cantrips")]));
    const selectedSpells = [...new Set(formData.getAll("spellAccess.spells").map(String))];
    const selectedPreparedSpells = [...new Set(formData.getAll("spellAccess.preparedSpells").map(String))];
    const tomeUuid = sourceUuid(PactOfTheTomeService.findInvocation(draft));
    const [selectedTomeCantrips, selectedTomeRituals] = context.pactOfTheTome?.active
      ? ["cantrips", "rituals"].map(kind => CreationPlanService.featureSpells(state, tomeUuid, kind)) : [[], []];

    const validCantrips = new Map(context.cantripGroups.flatMap(group => group.items).map(option => [option.identifier, option]));
    const validSpells = new Map(context.spellGroups.flatMap(group => group.items).map(option => [option.identifier, option]));

    this.#validateSelections(selectedCantrips, context.cantripCount, validCantrips, t("CB.SpellKind.Cantrip"));
    for (const section of context.additionalCantripSections ?? []) {
      const valid = new Map((section.groups ?? []).flatMap(group => group.items).map(option => [option.identifier, option]));
      this.#validateSelections(selectedAdditionalCantrips[section.key] ?? [], section.count, valid, t("CB.SpellKind.FeatureCantrip", { feature: section.featureName }));
    }
    const requestedCantrips=[...selectedCantrips,...Object.values(selectedAdditionalCantrips).flat()];
    if(new Set(requestedCantrips).size!==requestedCantrips.length)throw new Error(t("CB.SpellAccess.ChooseADifferentCantripForEach"));
    if (context.needsSpellChoice) {
      this.#validateSelections(selectedSpells, context.spellCount, validSpells, t("CB.SpellKind.Spell"));
    }
    if (context.needsPreparedChoice) {
      const preparable = model === "spellbook" ? new Map(selectedSpells.map(row => [row, validSpells.get(row)])) : validSpells;
      this.#validateSelections(selectedPreparedSpells, context.initialPreparedCount, preparable, t("CB.SpellKind.Prepared"));
    }

    const documents = [];
    for (const selected of selectedCantrips) documents.push({
      option: validCantrips.get(selected),
      prepared: SpellPreparationPolicyService.ALWAYS_PREPARED,
      category: "cantrip"
    });
    for (const section of context.additionalCantripSections ?? []) {
      const valid = new Map((section.groups ?? []).flatMap(group => group.items).map(option => [option.identifier, option]));
      for (const selected of selectedAdditionalCantrips[section.key] ?? []) documents.push({
        option: valid.get(selected),
        prepared: SpellPreparationPolicyService.ALWAYS_PREPARED,
        category: section.category,
        featureItemId: section.featureItemId,
        featureLabel: section.featureName
      });
    }

    if (model === "fullList") {
      const preparedIdentifiers = new Set(selectedPreparedSpells);
      for (const option of validSpells.values()) documents.push({
        option,
        prepared: preparedIdentifiers.has(option.identifier)
          ? SpellPreparationPolicyService.PREPARED
          : SpellPreparationPolicyService.UNPREPARED,
        category: "full-list"
      });
    } else {
      for (const selected of selectedSpells) documents.push({
        option: validSpells.get(selected),
        prepared: model === "limited" || selectedPreparedSpells.includes(selected)
          ? SpellPreparationPolicyService.PREPARED : SpellPreparationPolicyService.UNPREPARED,
        category: model
      });
    }

    const createData = [];
    for (const entry of documents) {
      const document = await fromUuid(entry.option.uuid);
      if (!document) throw new Error(t("CB.SpellAccess.UnableToLoadSpell", { optionName: entry.option.name }));
      const data = document.toObject();
      delete data._id;
      data.system ??= {};
      data.system.ability = cls.system.spellcasting?.ability ?? "";
      data.system.method = AdditionalNativeSpellProgressionService.spellMethod(progression);
      SpellPreparationPolicyService.applyToData(data, {
        explicitPrepared: entry.prepared,
        category: entry.category,
        accessModel: model
      });
      data.system.sourceItem = `class:${identifier}`;
      data.flags ??= {};
      data.flags.dnd5e ??= {};
      data.flags.dnd5e.sourceId = document.uuid;
      const featureOwner = entry.featureItemId ? {
        category: entry.category,
        label: entry.featureLabel ?? entry.category,
        classIdentifier: identifier,
        classItemId: cls.id,
        subclassItemId: null,
        featureItemId: entry.featureItemId,
        ownerItemId: entry.featureItemId,
        transactionId: `creation:${draft.id}`,
        acquiredAtCharacterLevel: 1,
        acquiredAtClassLevel: context.classLevel,
        sourceUuid: document.uuid,
        spellLevel: Number(data.system.level ?? 0),
        alwaysPrepared: Number(data.system.prepared ?? 0) === SpellPreparationPolicyService.ALWAYS_PREPARED
      } : null;
      data.flags[MODULE_ID] = {
        classSpellAccess: true,
        classIdentifier: identifier,
        classItemId: cls.id,
        accessModel: model,
        category: entry.category,
        sourceLabel: entry.option.sourceLabel,
        ...(featureOwner ? {
          featureGrantedSpell: true,
          featureSpellOwners: [featureOwner]
        } : {})
      };
      createData.push(data);
    }

    // Preserve the previous valid spell state until every replacement document
    // has been resolved and prepared for creation.
    const oldIds = draft.items
      .filter(item => item.getFlag(MODULE_ID, "classSpellAccess"))
      .map(item => item.id);
    const options = { classIdentifier: identifier, workflow: "creation", throughLevel: context.classLevel };
    const managedSections = (context.additionalCantripSections ?? []).filter(section =>
      ManagedItemChoiceLedgerService.hasManagedSpellChoices(draft.items.get(section.featureItemId), options));
    const snapshot = managedSections.length ? AdvancementService.snapshotDraft(draft) : null;
    try {
      if (oldIds.length) await draft.deleteEmbeddedDocuments("Item", oldIds);
      const created = createData.length ? await draft.createEmbeddedDocuments("Item", createData) : [];
      for (const section of managedSections) {
        const owner = draft.items.get(section.featureItemId);
        const items = created.filter(item => AdditionalCantripEntitlementService.hasOwner(item, section));
        for(const native of CantripAcquisitionService.featureItems(draft,cls,{...section,count:section.entitlementCount??section.count},{nativeOnly:true}))
          if(!items.some(item=>item.id===native.id))items.push(native);
        await ManagedItemChoiceLedgerService.reconcile(draft, owner, [{ items }], options);
      }
    } catch (error) {
      if (snapshot) await AdvancementService.restoreDraft(draft, snapshot);
      throw error;
    }

    let tomeResult = { active: false, createdItemIds: [], deletedItemIds: [] };
    if (context.pactOfTheTome?.active) {
      const tomeContext = await PactOfTheTomeService.buildContext(draft, registry, {
        mode: "acquisition",
        selectedCantrips: selectedTomeCantrips,
        selectedRituals: selectedTomeRituals,
        pendingPreparedIdentifiers: [...selectedCantrips, ...selectedSpells, ...selectedPreparedSpells],
        transactionId: `creation:${draft.id}`,
        classItem: cls
      });
      if (!tomeContext.complete) {
        throw new Error(t("CB.SpellAccess.ChooseTheSpellsOfPactOf"));
      }
      tomeResult = await PactOfTheTomeService.apply(draft, registry, {
        mode: "acquisition",
        selectedCantrips: selectedTomeCantrips,
        selectedRituals: selectedTomeRituals,
        transactionId: `creation:${draft.id}`,
        characterLevel: 1,
        classLevel: context.classLevel,
        classItem: cls
      });
    }

    // Validate acquisition records rather than globally unique spell identifiers.
    // A spell identifier may intentionally exist more than once when the same
    // spell is acquired through independent channels (for example, a normal
    // Druid cantrip and Primal Order: Magician).
    const acquisitionKey = data => {
      const flags = data?.flags?.[MODULE_ID] ?? {};
      const owner = Array.isArray(flags.featureSpellOwners) ? flags.featureSpellOwners[0] ?? {} : {};
      return [
        String(data?.system?.identifier ?? ""),
        String(flags.classItemId ?? ""),
        String(flags.category ?? ""),
        String(flags.accessModel ?? ""),
        String(owner.category ?? ""),
        String(owner.featureItemId ?? owner.ownerItemId ?? "")
      ].join("::");
    };
    const countByKey = rows => rows.reduce((counts, row) => {
      const key = acquisitionKey(row);
      if (!key.startsWith("::")) counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts;
    }, new Map());
    const expectedAcquisitions = countByKey(createData);
    const actualAcquisitions = countByKey(draft.items
      .filter(item => item.type === "spell"
        && item.getFlag(MODULE_ID, "classSpellAccess")
        && item.getFlag(MODULE_ID, "classItemId") === cls.id)
      .map(item => item.toObject()));
    const missingAcquisitions = [];
    for (const [key, expected] of expectedAcquisitions) {
      const actual = actualAcquisitions.get(key) ?? 0;
      if (actual < expected) missingAcquisitions.push({ key, missing: expected - actual });
    }
    if (missingAcquisitions.length) {
      const details = missingAcquisitions.map(({ key, missing }) => {
        const [spell, , category, , ownerCategory] = key.split("::");
        return `${spell} (${ownerCategory || category || "class"}) ×${missing}`;
      }).join(", ");
      throw new Error(t("CB.SpellAccess.CharacterCreationDidNotCreateThe", { details }));
    }
    await DraftManager.setBuildState(draft, {
      spellAccess: {
        classIdentifier: identifier,
        cantrips: selectedCantrips,
        spells: model === "fullList" ? [...validSpells.keys()] : selectedSpells,
        preparedSpells: model === "limited" ? [] : selectedPreparedSpells
      },
      spellAccessSaved: true
    });

    return { created: createData.length + (tomeResult.createdItemIds?.length ?? 0) };
  }

  static async invalidate(draft) {
    const tome = PactOfTheTomeService.findInvocation(draft);
    if (tome) await PactOfTheTomeService.cleanup(draft, tome.id);
    const ids = draft.items.filter(item => item.getFlag(MODULE_ID, "classSpellAccess")).map(item => item.id);
    if (ids.length) await draft.deleteEmbeddedDocuments("Item", ids);
    await DraftManager.setBuildState(draft, {
      spellAccess: {},
      spellAccessSaved: false,
      equipmentSaved: false
    });
  }

  /**
   * What the features on this actor ask the player to choose from the spells of the class: the cantrip of an order,
   * and the spells of Pact of the Tome. Class Features shows these questions below the feature.
   */
  static async featureSpells(actor, registry) {
    const context = await this.buildContext(actor, registry);
    const rows = (context.additionalCantripSections ?? []).map(section => ({ itemId: section.featureItemId, kind: "cantrips",
      title: section.count === 1 ? t("CB.Common.Cantrip") : t("CB.Common.Cantrips"), count: section.count, groups: section.groups }));
    const { pactOfTheTome: tome } = context;
    if (tome?.active) rows.push(
      { itemId: tome.invocationItemId, kind: "cantrips", title: t("CB.Common.BookOfShadowsCantrips"), count: tome.cantripCount, groups: tome.cantripGroups },
      { itemId: tome.invocationItemId, kind: "rituals", title: t("CB.Common.Level1RitualSpells"), count: tome.ritualCount, groups: tome.ritualGroups });
    return rows;
  }

  static async #alwaysPreparedClassSpellIdentifiers(draft, cls) {
    const classIdentifier = String(cls?.system?.identifier ?? "").trim().toLowerCase();
    if (!classIdentifier) return new Set();
    const identifiers = new Set();

    // Native D&D5e ItemGrant materialization normally creates these spells as
    // the class features are applied. Prefer the live draft state because it
    // already reflects source priority and any native preparation metadata.
    for (const spell of draft.items.filter(item => item?.type === "spell" && Number(item.system?.level ?? 0) > 0)) {
      if (Number(spell.system?.prepared ?? 0) !== SpellPreparationPolicyService.ALWAYS_PREPARED) continue;
      if (this.#classIdentifierForItem(spell, draft) !== classIdentifier) continue;
      const identifier = String(spell.system?.identifier ?? "").trim();
      if (identifier) identifiers.add(identifier);
    }

    // The feature Item can exist before its nested spell grant is materialized.
    // Read its native ItemGrant configuration as a second, source-driven guard
    // so an Always Prepared spell can never consume an ordinary slot.
    for (const owner of draft.items) {
      if (owner?.type === "spell" || this.#classIdentifierForItem(owner, draft) !== classIdentifier) continue;
      for (const advancement of this.#advancementData(owner)) {
        if (advancement?.type !== "ItemGrant") continue;
        if (Number(advancement.configuration?.spell?.prepared ?? 0) !== SpellPreparationPolicyService.ALWAYS_PREPARED) continue;
        for (const entry of advancement.configuration?.items ?? []) {
          const uuid = typeof entry === "string" ? entry : entry?.uuid;
          if (!uuid) continue;
          const document = await fromUuid(uuid);
          const identifier = String(document?.system?.identifier ?? "").trim();
          if (document?.type === "spell" && identifier) identifiers.add(identifier);
        }
      }
    }
    return identifiers;
  }

  static #classIdentifierForItem(item, draft, seen = new Set()) {
    if (!item || seen.has(item.id)) return null;
    if (item.id) seen.add(item.id);
    if (item.type === "class") return String(item.system?.identifier ?? "").trim().toLowerCase() || null;
    if (item.type === "subclass") {
      const parent = item.system?.classIdentifier ?? item.system?.class?.identifier ?? item.system?.class;
      return String(parent ?? "").trim().toLowerCase() || null;
    }

    const flags = item.flags?.[MODULE_ID] ?? {};
    const explicit = flags.classIdentifier ?? flags.levelUpSpell?.classIdentifier;
    if (explicit) return String(explicit).trim().toLowerCase();
    const ownerClass = (flags.featureSpellOwners ?? []).find(owner => owner?.classIdentifier)?.classIdentifier;
    if (ownerClass) return String(ownerClass).trim().toLowerCase();

    const sourceItem = String(item.system?.sourceItem ?? "").trim();
    const classMatch = /^class:([^:]+)$/i.exec(sourceItem);
    if (classMatch?.[1]) return classMatch[1].trim().toLowerCase();

    const references = [
      sourceItem,
      item.getFlag?.("dnd5e", "advancementRoot"),
      item.getFlag?.("dnd5e", "advancementOrigin")
    ].filter(Boolean);
    for (const reference of references) {
      const owner = this.#ownerItemFromReference(reference, draft);
      if (!owner || owner.id === item.id) continue;
      const inherited = this.#classIdentifierForItem(owner, draft, seen);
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

  static #modelFor(cls) {
    const access = SpellcastingRulesService.forClass(cls)?.access;
    if (access) return access;
    if (AdditionalNativeSpellProgressionService.hasPreparedClassList(cls)) return "fullList";
    return cls.system.spellcasting?.progression === "none" ? "none" : "limited";
  }

  static async #classSpellPool(identifier, registry, actor) {
    const spellLists = globalThis.dnd5e?.registry?.spellLists;
    if (!spellLists) throw new Error(t("CB.Common.TheDD5eSpellListRegistry"));

    // Registration normally finishes before the Builder opens, but allow a brief grace period.
    for (let attempt = 0; attempt < 20 && !spellLists.ready; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }

    const list = spellLists.forType("class", identifier);
    if (!list) throw new Error(t("CB.SpellAccess.NoRegisteredClassSpellListWas", { identifier }));

    return classListOptions(list,registry,identifier,"class",actor).sort((a, b) => {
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
    const collection = item.advancement;
    if (collection?.contents) {
      return collection.contents.map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
    }
    if (collection?.values) {
      return [...collection.values()].map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
    }
    const source = item.toObject?.().system?.advancement ?? item._source?.system?.advancement ?? item.system?.advancement ?? {};
    return Object.values(source).map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
  }

  static #maximumSpellLevel(progression, level, actor = null) {
    switch (progression) {
      case "full": return Math.min(9, Math.ceil(level / 2));
      case "half": return Math.min(5, Math.max(1, Math.floor((level + 3) / 4)));
      case "third": return Math.min(4, Math.max(1, Math.floor((level + 2) / 3)));
      case "pact": return Math.min(5, Math.ceil(level / 2));
      default: return AdditionalNativeSpellProgressionService.maximumSpellLevel(progression, level, actor);
    }
  }

  static #validateSelections(selected, expected, validOptions, label) {
    if (selected.length !== expected) {
      throw new Error(tn("CB.Common.ChooseExactlyS", expected, { expected, label }));
    }
    const invalid = selected.find(identifier => {
      const option = validOptions.get(identifier);
      return !option || option.disabled;
    });
    if (invalid) throw new Error(t("CB.SpellAccess.TheSelectedIsNotAvailableFrom", { label }));
  }

  static #emptyContext(message) {
    return {
      className: "",
      classIdentifier: "",
      model: "none",
      maximumSpellLevel: 0,
      cantripCount: 0,
      additionalCantripCount: 0,
      additionalCantripSections: [],
      spellCount: 0,
      initialPreparedCount: 0,
      selectedCantripCount: 0,
      selectedSpellCount: 0,
      selectedPreparedCount: 0,
      needsCantripChoice: false,
      needsSpellChoice: false,
      needsPreparedChoice: false,
      cantripGroups: [],
      spellGroups: [],
      preparedGroups: [],
      alwaysPreparedCount: 0,
      rules: null,
      saved: false,
      noSpellcasting: true,
      note: message
    };
  }
}
