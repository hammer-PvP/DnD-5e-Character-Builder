import { advancementError, optionError } from "../utils/errors.mjs";
import { byLevelThenName } from "../utils/option-order.mjs";
import { writeAdvancementValue, readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { MODULE_ID } from "../constants.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import {
  itemPrerequisiteIndex, itemPrerequisiteKeys, itemPrerequisiteLabel, itemPrerequisites, meetsItemPrerequisites,
  normalizedAdvancementName, orderItemPrerequisites
} from "../utils/advancement-utils.mjs";
import { t, tn } from "../utils/i18n.mjs";

const TextEditorImplementation = foundry.applications.ux.TextEditor.implementation;

/**
 * Character Builder-owned Sorcerer Metamagic selection and replacement.
 *
 * The source ItemChoice remains the structural authority. Character Builder
 * owns only the selection UI, projected duplicate validation, exact embedded
 * Item creation/removal, and the native Advancement value records.
 */
export class MetamagicService {
  static async buildContext(draft, cls, registry, {
    oldClassLevel = 0,
    newClassLevel = 0,
    stateChoices = {}
  } = {}) {
    if (String(cls?.system?.identifier ?? "") !== "sorcerer") return this.emptyContext();

    const targetLevel = Number(newClassLevel ?? cls.system?.levels ?? 0);
    const previousLevel = Number(oldClassLevel ?? Math.max(0, targetLevel - 1));
    const source = this.#findAdvancementOwner(draft, cls);
    const advancement = source?.advancement ?? null;
    const owner = source?.owner ?? cls;
    if (!advancement) {
      if (targetLevel >= 2) {
        throw advancementError(t("CB.Metamagic.TheSorcererSourceDoesNotContain"));
      }
      return this.emptyContext();
    }

    const row = advancement.configuration?.choices?.[String(targetLevel)] ?? {};
    const sourceCount = Number(row.count ?? 0) || 0;
    const fallbackCount = [2, 10, 17].includes(targetLevel) && previousLevel < targetLevel ? 2 : 0;
    const count = sourceCount || fallbackCount;
    const allowReplacement = previousLevel >= 2 && targetLevel > previousLevel;

    const pool = await this.#loadPool(advancement, registry);
    const poolUuids = new Set(pool.map(option => option.uuid));
    const poolIdentifiers = new Set(pool.map(option => option.identifier));
    const advancementItemIds = this.#advancementItemIds(advancement);
    const advancementOrigin = `${owner.id}.${advancement._id}`;

    const existingItems = draft.items.filter(item => {
      if (advancementItemIds.has(item.id)) return true;
      const origin = item.getFlag("dnd5e", "advancementOrigin") ?? item.getFlag("dnd5e", "advancementRoot");
      if (origin === advancementOrigin) return true;
      const sourceUuid = item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource;
      const identifier = String(item.system?.identifier ?? this.#slug(item.name));
      return (sourceUuid && poolUuids.has(String(sourceUuid))) || poolIdentifiers.has(identifier);
    });

    const existing = (await Promise.all(existingItems.map(async item => {
      const sourceUuid = String(item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource ?? "");
      const source = sourceUuid ? registry.sourceForUuid(sourceUuid) : null;
      return {
        id: item.id,
        name: item.name,
        img: item.img,
        identifier: String(item.system?.identifier ?? this.#slug(item.name)),
        uuid: sourceUuid || item.uuid,
        sourceLabel: source?.sourceLabel ?? source?.label ?? item.system?.source?.book ?? t("CB.Metamagic.OwnedMetamagic"),
        description: await this.#enrichDescription(item),
        acquiredLevel: this.#findAdvancementItemLevel(advancement, item.id, targetLevel)
      };
    }))).sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));

    const knownIdentifiers = new Set(existing.map(item => item.identifier));
    const knownUuids = new Set(existing.map(item => item.uuid).filter(Boolean));
    const selectedUuids = new Set(stateChoices.metamagicSelections ?? []);
    const selectedReplacementUuid = String(stateChoices.metamagicReplacement?.uuid ?? "");
    const selectedRemoveId = String(stateChoices.metamagicReplacement?.removeId ?? "");
    const ownedPrerequisites = itemPrerequisiteIndex(draft.items.filter(item => item.id !== selectedRemoveId));

    const options = pool.map(option => {
      const alreadyKnown = knownIdentifiers.has(option.identifier) || knownUuids.has(option.uuid);
      const checked = selectedUuids.has(option.uuid);
      const reason = alreadyKnown ? t("CB.Common.AlreadyKnown")
        : option.minimumLevel > targetLevel ? t("CB.Common.RequiresSorcererLevel", { minimumLevel: option.minimumLevel })
        : !meetsItemPrerequisites(option.prerequisites, ownedPrerequisites) ? t("CB.Common.Requires", { prerequisiteLabels: option.prerequisiteLabels })
        : "";
      return {
        ...option,
        alreadyKnown,
        checked,
        disabled: Boolean(reason) && !checked,
        disabledReason: reason
      };
    });

    const groups = registry.groupOptions(options);
    const replacementOptions = options.map(option => ({
      ...option,
      checked: false,
      disabled: Boolean(option.disabledReason),
      selected: selectedReplacementUuid === option.uuid
    }));

    const selectedCount = [...selectedUuids].filter(uuid => options.some(option => option.uuid === uuid)).length;
    const pairComplete = Boolean(selectedRemoveId) === Boolean(selectedReplacementUuid);
    const selectionComplete = selectedCount === count;

    return {
      active: count > 0 || (allowReplacement && existing.length > 0),
      advancementId: advancement._id,
      advancementOwnerId: owner.id,
      count,
      selectedCount,
      options,
      groups,
      existing,
      existingIdentifiers: [...knownIdentifiers],
      existingIdentifiersString: [...knownIdentifiers].join("|"),
      targetLevel,
      replacement: {
        available: allowReplacement && existing.length > 0,
        selectedRemoveId,
        selectedUuid: selectedReplacementUuid,
        existing,
        options: replacementOptions,
        groups: registry.groupOptions(replacementOptions)
      },
      complete: selectionComplete && pairComplete,
      note: count
        ? tn("CB.Metamagic.ChooseNewMetamagicOptionsOptionsAlready", count, { count })
        : t("CB.Metamagic.ThisSorcererLevelAllowsOneOptional"),
      warning: ""
    };
  }

  static async apply(draft, cls, registry, formData, context, state) {
    if (!context?.active) {
      return {
        createdItemIds: [],
        deletedItemIds: [],
        choices: { selections: [], replacement: null }
      };
    }

    const selectedUuids = [...new Set(formData.getAll("levelUp.metamagic").map(String).filter(Boolean))];
    if (selectedUuids.length !== Number(context.count ?? 0)) {
      throw new Error(tn("CB.Metamagic.ChooseExactlyNewMetamagicOptions", context.count, { count: context.count }));
    }

    const byUuid = new Map(context.options.map(option => [option.uuid, option]));
    const selectedIdentifiers = new Set();
    for (const uuid of selectedUuids) {
      const option = byUuid.get(uuid);
      if (!option) throw new Error(t("CB.Metamagic.ASelectedMetamagicOptionIsNot"));
      if (option.alreadyKnown) throw optionError(t("CB.Metamagic.IsAlreadyKnownAndCannotBe", { optionName: option.name }));
      if (selectedIdentifiers.has(option.identifier)) throw optionError(t("CB.Common.CannotBeSelectedMoreThanOnce", { optionName: option.name }));
      selectedIdentifiers.add(option.identifier);
    }

    const removeId = String(formData.get("levelUp.replaceMetamagic.remove") ?? "");
    const replacementUuid = String(formData.get("levelUp.replaceMetamagic.add") ?? "");
    if (Boolean(removeId) !== Boolean(replacementUuid)) {
      throw new Error(t("CB.Metamagic.ChooseBothSidesOfTheOptional"));
    }

    const original = removeId
      ? context.replacement.existing.find(item => item.id === removeId)
      : null;
    if (removeId && (!context.replacement.available || !original)) {
      throw optionError(t("CB.Metamagic.TheMetamagicOptionSelectedForReplacement"));
    }

    const replacementOption = replacementUuid ? byUuid.get(replacementUuid) : null;
    if (replacementUuid && !replacementOption) {
      throw new Error(t("CB.Metamagic.TheReplacementMetamagicOptionIsNot"));
    }
    if (replacementOption?.alreadyKnown) {
      throw new Error(t("CB.Metamagic.IsAlreadyKnownAndCannotBeUsed", { replacementOptionName: replacementOption.name }));
    }
    if (replacementOption && selectedIdentifiers.has(replacementOption.identifier)) {
      throw new Error(t("CB.Metamagic.IsAlreadySelectedAsANew", { replacementOptionName: replacementOption.name }));
    }
    if (replacementOption && original?.identifier === replacementOption.identifier) {
      throw new Error(t("CB.Metamagic.AMetamagicOptionCannotReplaceItself"));
    }

    const createdItemIds = [];
    const deletedItemIds = [];
    const options = selectedUuids.map(uuid => byUuid.get(uuid));
    if (replacementOption) options.push(replacementOption);
    const aboveLevel = options.find(option => option.minimumLevel > Number(state.targetClassLevel));
    if (aboveLevel) throw new Error(t("CB.Metamagic.RequiresSorcererLevel", { aboveLevelName: aboveLevel.name, minimumLevel: aboveLevel.minimumLevel }));
    const survivingItems = draft.items.filter(item => item.id !== original?.id);
    const { ordered, pending } = orderItemPrerequisites(options.map(option => ({
      option, requires: option.prerequisites, provides: option.prerequisiteKeys
    })), itemPrerequisiteIndex(survivingItems).keys());
    if (pending.length) {
      const { option } = pending[0];
      throw new Error(t("CB.Metamagic.Requires", { optionName: option.name, prerequisiteLabels: option.prerequisiteLabels }));
    }

    let replacementRecord = null;
    if (original) {
      const originalLevel = Number(original.acquiredLevel ?? this.#findAdvancementItemLevel(
        this.#findAdvancementOwner(draft, cls)?.advancement, original.id, state.targetClassLevel
      ));
      await draft.deleteEmbeddedDocuments("Item", [original.id], {
        deleteContents: true,
        characterBuilderMetamagicReplacement: true
      });
      deletedItemIds.push(original.id);
      replacementRecord = { original: original.id, originalLevel };
    }

    for (const { option } of ordered) {
      const item = await this.#createOption(draft, cls, context, option, state, registry);
      createdItemIds.push(item.id);
      if (option === replacementOption) replacementRecord.replacement = item.id;
    }

    await this.#writeAdvancementValue(
      draft.items.get(context.advancementOwnerId) ?? cls,
      context.advancementId,
      state.targetClassLevel,
      createdItemIds,
      replacementRecord
    );

    return {
      createdItemIds,
      deletedItemIds,
      choices: {
        selections: selectedUuids,
        replacement: replacementRecord ? {
          removeId,
          uuid: replacementUuid,
          originalIdentifier: original.identifier,
          replacementIdentifier: replacementOption.identifier
        } : null
      }
    };
  }

  static emptyContext({ warning = "" } = {}) {
    return {
      active: false,
      advancementId: null,
      count: 0,
      selectedCount: 0,
      options: [],
      groups: [],
      existing: [],
      existingIdentifiers: [],
      existingIdentifiersString: "",
      replacement: {
        available: false,
        selectedRemoveId: "",
        selectedUuid: "",
        existing: [],
        options: [],
        groups: []
      },
      complete: true,
      note: "",
      warning
    };
  }

  static #findAdvancementOwner(draft, cls) {
    // A class-embedded ItemChoice (older sources) is still a valid fallback.
    // D&D5e 6.1 PHB places it on the granted Metamagic Feature instead.
    const candidates = [
      ...draft.items.filter(item => item.type === "feat"
        && String(item.system?.identifier ?? "").toLowerCase() === "metamagic"),
      cls
    ];
    for (const owner of candidates) {
      const advancement = this.#advancementData(owner).find(entry => {
        if (String(entry.type ?? "") !== "ItemChoice") return false;
        const title = normalizedAdvancementName(entry);
        return title === "metamagic" || title === "metamagic options"
          || (owner !== cls
            && String(entry.configuration?.type ?? "") === "feat"
            && String(entry.configuration?.restriction?.subtype ?? "").toLowerCase() === "metamagic");
      });
      if (advancement) return { owner, advancement };
    }
    return null;
  }

  static async #loadPool(advancement, registry) {
    const options = [];
    const explicitPool = advancement.configuration?.pool ?? [];
    const configuration = advancement.configuration ?? {};
    const restriction = configuration.restriction ?? {};
    // The Player's Handbook lists its options and also accepts the whole category (`allowDrops`),
    // so the options of another enabled book belong here too.
    const category = restriction.subtype && configuration.allowDrops !== false || !explicitPool.length ? registry.allOptionsByType("feat")
      .filter(option => String(option.system?.type?.value ?? "").toLowerCase() === String(restriction.type ?? "").toLowerCase()
        && String(option.system?.type?.subtype ?? "").toLowerCase() === String(restriction.subtype ?? "").toLowerCase())
      .map(option => ({ uuid: option.uuid })) : [];
    const entries = new Map([...explicitPool, ...category].map(entry => typeof entry === "string" ? [entry, entry] : [entry?.uuid, entry]));
    for (const poolEntry of entries.values()) {
      const sourceUuid = typeof poolEntry === "string" ? poolEntry : poolEntry?.uuid;
      if (!sourceUuid || !registry.isUuidAllowed(sourceUuid)) continue;
      const document = await fromUuid(sourceUuid);
      if (!document) continue;
      const identifier = String(document.system?.identifier ?? this.#slug(document.name));
      const preferred = registry.sourceForUuid(sourceUuid);
      const uuid = preferred?.uuid ?? sourceUuid;
      if (!registry.isUuidAllowed(uuid)) continue;
      const preferredDocument = uuid === sourceUuid ? document : await fromUuid(uuid);
      if (!preferredDocument) continue;
      const prerequisites = itemPrerequisites(preferredDocument);
      const prerequisiteKeys = itemPrerequisiteKeys(preferredDocument);
      options.push({
        uuid,
        name: preferredDocument.name,
        img: preferredDocument.img,
        identifier,
        minimumLevel: Number(preferredDocument.system?.prerequisites?.level ?? 0) || 0,
        prerequisites,
        prerequisitesString: prerequisites.join("|"),
        prerequisiteKeys,
        prerequisiteKeysString: prerequisiteKeys.join("|"),
        prerequisiteLabels: prerequisites.map(key => itemPrerequisiteLabel(key)).join(t("CB.Common.ListOr")),
        sourceId: preferred?.sourceId ?? registry.sourceForUuid(uuid)?.sourceId ?? "unknown",
        sourceLabel: preferred?.sourceLabel ?? registry.sourceForUuid(uuid)?.sourceLabel ?? t("CB.Metamagic.Source"),
        sourceRank: preferred?.sourceRank ?? registry.sourceRankForUuid(uuid),
        detailMeta: t("CB.Metamagic.Metamagic", { sourceLabel: preferred?.sourceLabel ?? registry.sourceForUuid(uuid)?.sourceLabel ?? t("CB.Common.EnabledSource") }),
        description: await this.#enrichDescription(preferredDocument)
      });
    }
    return registry.preferOptions(options).sort(byLevelThenName(option => option.minimumLevel, option => option.name));
  }


  static async #enrichDescription(document) {
    const raw = String(document?.system?.description?.value ?? "");
    if (!raw) return `<p>${t("CB.Metamagic.NoDescriptionIsAvailableFromThe")}</p>`;
    try {
      return await TextEditorImplementation.enrichHTML(raw, {
        async: true,
        relativeTo: document,
        secrets: Boolean(document?.isOwner)
      });
    } catch (error) {
      console.warn(`${MODULE_ID} | Failed to enrich Metamagic description.`, error);
      return raw;
    }
  }

  static async #createOption(draft, cls, context, option, state, registry) {
    if (!option) throw new Error(t("CB.Metamagic.TheSelectedMetamagicOptionIsNo"));
    const document = await fromUuid(option.uuid);
    if (!document) throw new Error(t("CB.Common.UnableToLoad", { optionName: option.name }));

    if (!meetsItemPrerequisites(itemPrerequisites(document), itemPrerequisiteIndex(draft.items))) {
      throw new Error(t("CB.Metamagic.Requires", { optionName: option.name, prerequisiteLabels: option.prerequisiteLabels }));
    }
    document.system?.assertPrerequisites?.(draft, {
      level: Number(state.targetClassLevel),
      showMessage: false,
      throwError: true
    });

    const beforeIds = new Set(draft.items.map(item => item.id));
    let data = SourceResolver.filterAdvancementPools(document.toObject(), registry);
    delete data._id;
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const manager = Manager.forNewItem(draft, data, {
      automaticApplication: true,
      showVisualizer: false
    });
    if (manager.steps.length) {
      const result = await NativeAdvancementModalGuard.run(manager);
      if (!result.completed) throw optionError(t("CB.Common.AdvancementWasCancelled", { optionName: option.name }));
    } else {
      await draft.createEmbeddedDocuments("Item", [data]);
    }

    const item = draft.items.find(candidate => !beforeIds.has(candidate.id)
      && candidate.type === document.type
      && String(candidate.system?.identifier ?? this.#slug(candidate.name)) === option.identifier);
    if (!item) throw new Error(t("CB.Common.WasNotCreatedOnTheLevel", { optionName: option.name }));

    const advancementOwner = draft.items.get(context.advancementOwnerId) ?? cls;
    await item.update({
      "flags.dnd5e.sourceId": document.uuid,
      "flags.dnd5e.advancementOrigin": `${advancementOwner.id}.${context.advancementId}`,
      "flags.dnd5e.advancementRoot": advancementOwner.getFlag?.("dnd5e", "advancementRoot")
        ?? `${cls.id}.${context.advancementId}`,
      [`flags.${MODULE_ID}.metamagicAcquisition`]: {
        transactionId: state.transactionId,
        classIdentifier: "sorcerer",
        classItemId: cls.id,
        advancementId: context.advancementId,
        sourceUuid: document.uuid,
        identifier: option.identifier,
        acquiredAtCharacterLevel: state.targetCharacterLevel,
        acquiredAtSorcererLevel: state.targetClassLevel
      }
    });
    return item;
  }

  static async #writeAdvancementValue(cls, advancementId, targetLevel, itemIds, replacementRecord = null) {
    if (!advancementId || (!itemIds.length && !replacementRecord)) return;
    const advancement = readAdvancementRecords(cls)[advancementId];
    if (!advancement) throw advancementError(t("CB.Metamagic.TheSorcererMetamagicAdvancementCouldNot"));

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

  static #advancementItemIds(advancement) {
    const ids = new Set();
    for (const rows of Object.values(advancement.value?.added ?? {})) {
      for (const id of Object.keys(rows ?? {})) ids.add(id);
    }
    return ids;
  }

  static #findAdvancementItemLevel(advancement, itemId, fallback = 0) {
    for (const [level, rows] of Object.entries(advancement?.value?.added ?? {})) {
      if (Object.prototype.hasOwnProperty.call(rows ?? {}, itemId)) return Number(level);
    }
    return Number(fallback ?? 0);
  }

  static #advancementData(item) {
    const collection = item?.advancement;
    if (collection?.contents) {
      return collection.contents.map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
    }
    if (collection?.values) {
      return [...collection.values()].map(entry => entry.toObject ? entry.toObject() : foundry.utils.deepClone(entry));
    }
    return Object.values(item?.toObject?.().system?.advancement
      ?? item?._source?.system?.advancement
      ?? item?.system?.advancement
      ?? {});
  }

  static #slug(value) {
    return String(value ?? "")
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
}
