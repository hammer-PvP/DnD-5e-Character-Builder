import { advancementError } from "../utils/errors.mjs";
import { selectWarcraftClass } from "./warcraft-progression-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { HitPointService } from "./hit-point-service.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { ItemGrantIntegrityService } from "./item-grant-integrity-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { SpellPreparationPolicyService } from "./spell-preparation-policy-service.mjs";
import { RulesCompatibilityService } from "./rules-compatibility-service.mjs";
import { ManagedFeatureAdvancementBridge } from "./managed-feature-advancement-bridge.mjs";
import { t } from "../utils/i18n.mjs";

export class AdvancementService {
  /** The exact data that enters the native manager, also when CB only reads its questions. */
  static async prepareItemData(document, type, { preparedClass = null, registry = null } = {}) {
    let data = document.toObject();
    if (type === "class") {
      data = preparedClass ? foundry.utils.deepClone(preparedClass) : await selectWarcraftClass(data, registry);
      if (!data) return null;
      data = RulesCompatibilityService.prepareClassData(data, { sourceUuid: document.uuid ?? null });
    }
    delete data._id;
    return registry ? SourceResolver.filterAdvancementPools(data, registry) : data;
  }

  /** `prepareManager` may answer steps before the native window would ask; it returns a cleanup. */
  static async addItem(draft, document, type, onComplete, {
    preparedClass = null,
    registry = null,
    reservationToken = null,
    prepareManager = null
  } = {}) {
    NativeAdvancementModalGuard.assertAvailable(reservationToken);
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const beforeItemIds = new Set(draft.items.map(item => item.id));

    const data = await this.prepareItemData(document, type, { preparedClass, registry });
    if (!data) return null;

    let recoveryActor = null;
    let completedBackground = null;
    const finish = async () => {
      const primaryItem = await this.#postProcessPrimary(draft, document, type, { beforeItemIds });
      if (type === "background") completedBackground = primaryItem;
      if (registry) {
        await SourceResolver.enforceAllowedSources(draft, registry);
        await ItemGrantIntegrityService.reconcile(draft, registry, {
          context: "creation",
          recoveryActor
        });
      }
      await SpellPreparationPolicyService.normalizeNewCantrips(draft, {
        beforeItemIds,
        updateOptions: { characterBuilderCreationAdvancement: true }
      });
      await onComplete?.();
    };

    const manager = Manager.forNewItem(draft, data, {
      automaticApplication: true,
      showVisualizer: false
    });

    // D&D5e 5.3.3 currently auto-applies the first configured Size even when
    // a Size Advancement exposes multiple legal choices (for example Small or
    // Medium). Character Builder keeps automatic application for deterministic
    // steps, but forces only multi-option Size Advancements back through the
    // native interactive flow so the player must make the actual species choice.
    this.#preserveInteractiveMultiSizeAdvancements(manager, data);

    if (!manager.steps.length) {
      await draft.createEmbeddedDocuments("Item", [data]);
      await finish();
      if (type === "background") return completedBackground ? (draft.items.get(completedBackground.id) ?? null) : null;
      return draft.items.find(item => item.type === type && item.system?.identifier === data.system?.identifier);
    }

    recoveryActor = manager.clone;
    const managed = type === "class"
      ? ManagedFeatureAdvancementBridge.begin(manager, {
        workflow: "creation",
        classIdentifier: String(data.system?.identifier ?? "")
      })
      : null;
    const cleanup = prepareManager?.(manager);
    let result;
    try {
      result = await NativeAdvancementModalGuard.run(manager, {
        onComplete: async () => {
          if (managed) await ManagedFeatureAdvancementBridge.restore(draft, managed);
          await finish();
        },
        reservationToken
      });
    } finally {
      cleanup?.();
      ManagedFeatureAdvancementBridge.end(managed);
    }
    if (!result.completed) return null;

    // Backgrounds are resolved from the Item actually created by this native
    // Advancement transaction. Third-party source documents may omit an
    // identifier and D&D5e may normalize one while materializing the embedded
    // Item, so source/materialized identifier equality is not authoritative.
    if (type === "background") {
      return completedBackground ? (draft.items.get(completedBackground.id) ?? null) : null;
    }

    return draft.items.find(item => item.type === type && item.system?.identifier === data.system?.identifier);
  }

  static async removeItem(draft, item, { reservationToken = null } = {}) {
    NativeAdvancementModalGuard.assertAvailable(reservationToken);
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) {
      await item.delete();
      return true;
    }

    const manager = Manager.forDeletedItem(draft, item.id, {
      automaticApplication: true,
      showVisualizer: false
    });

    if (!manager.steps.length) {
      await item.delete();
      return true;
    }

    const result = await NativeAdvancementModalGuard.run(manager, { reservationToken });
    return result.completed;
  }

  static snapshotDraft(draft) {
    return {
      system: foundry.utils.deepClone(draft._source?.system ?? draft.toObject().system ?? {}),
      flags: foundry.utils.deepClone(draft._source?.flags ?? draft.toObject().flags ?? {}),
      items: draft.items.map(item => foundry.utils.deepClone(item._source ?? item.toObject())),
      effects: draft.effects.map(effect => foundry.utils.deepClone(effect._source ?? effect.toObject()))
    };
  }

  static async #postProcessPrimary(draft, document, type, { beforeItemIds = null } = {}) {
    const identifier = document.system?.identifier;
    const item = type === "background"
      ? this.#resolveCreatedBackground(draft, document, beforeItemIds)
      : draft.items.find(candidate => candidate.type === type &&
        (!identifier || candidate.system?.identifier === identifier));
    if (!item) throw new Error(t("CB.Advancement.TheSelectedWasNotCreatedOn", { type }));

    const source = document.toObject();
    await item.setFlag(MODULE_ID, "sourceSnapshot", {
      uuid: source.flags?.[MODULE_ID]?.customBackground ? "CharacterBuilder.CustomBackground" : document.uuid ?? null,
      name: document.name,
      img: document.img,
      identifier: document.system?.identifier ?? null,
      startingEquipment: foundry.utils.deepClone(source.system?.startingEquipment ?? []),
      wealth: source.system?.wealth ?? "",
      customBackground: Boolean(source.flags?.[MODULE_ID]?.customBackground)
    });

    if (source.flags?.[MODULE_ID]?.customBackground) {
      await item.setFlag(MODULE_ID, "customBackground", true);
    }
    if (type === "class") await HitPointService.enforceFirstLevelMaximum(draft);
    return item;
  }

  static #resolveCreatedBackground(draft, document, beforeItemIds) {
    const baseline = beforeItemIds instanceof Set ? beforeItemIds : new Set(beforeItemIds ?? []);
    const created = draft.items.filter(item => item.type === "background" && !baseline.has(item.id));
    if (created.length === 1) return created[0];
    if (!created.length) return null;

    // Multiple new Backgrounds would be abnormal, but avoid guessing. Prefer
    // native provenance first, then a source identifier only when it is
    // actually present and uniquely identifies one transaction result.
    const sourceUuid = document?.uuid ?? null;
    if (sourceUuid) {
      const provenanceMatches = created.filter(item =>
        item.getFlag?.("dnd5e", "sourceId") === sourceUuid
        || item._stats?.compendiumSource === sourceUuid);
      if (provenanceMatches.length === 1) return provenanceMatches[0];
    }

    const identifier = document?.system?.identifier;
    if (identifier) {
      const identifierMatches = created.filter(item => item.system?.identifier === identifier);
      if (identifierMatches.length === 1) return identifierMatches[0];
    }

    return null;
  }

  static async ensureDeferredBackgroundASI() {
    return false;
  }

  static async dedupe(actor, { beforeItemIds = null } = {}) {
    const protectedIds = beforeItemIds == null ? null : new Set(beforeItemIds);
    const deletions = [];
    const redirects = [];
    const groups = new Map();

    for (const item of actor.items) {
      // A D&D5e resource is identified by its acquisition path, not only by
      // name or identifier. Never collapse source-granted, Builder-managed, or
      // repeatable instances; equal-looking documents can have different
      // preparation, free-use, replacement, and recovery rules.
      if (item.getFlag("dnd5e", "advancementOrigin")
        || item.getFlag("dnd5e", "advancementRoot")
        || item.getFlag(MODULE_ID, "itemGrantInstance")
        || item.getFlag(MODULE_ID, "levelUpSpell")
        || item.getFlag(MODULE_ID, "classSpellAccess")
        || item.getFlag(MODULE_ID, "invocationInstance")) continue;

      const identifier = item.system?.identifier;
      const sourceUuid = item.getFlag("dnd5e", "sourceId") ?? item._stats?.compendiumSource;
      if (!identifier || !sourceUuid || !["spell", "feat"].includes(item.type)) continue;
      const fingerprint = item.type === "spell"
        ? this.#spellFingerprint(item)
        : this.#featureFingerprint(item);
      const key = `${item.type}:${identifier}:${sourceUuid}:${fingerprint}`;
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }

    for (const bucket of groups.values()) {
      if (bucket.length < 2) continue;
      // During Level Up, Items that existed before the transaction are
      // immutable input. Dedupe may remove only newly created technical
      // duplicates; it never collapses two legacy or GM-granted documents.
      const mutable = protectedIds ? bucket.filter(item => !protectedIds.has(item.id)) : bucket;
      if (!mutable.length) continue;
      const keeper = protectedIds
        ? (bucket.find(item => protectedIds.has(item.id)) ?? mutable[0])
        : bucket[0];
      for (const duplicate of mutable) {
        if (duplicate.id === keeper.id) continue;
        deletions.push(duplicate.id);
        redirects.push({ from: duplicate.id, to: keeper.id });
      }
    }

    if (redirects.length) await this.#redirectAdvancementReferences(actor, redirects);
    if (deletions.length) await actor.deleteEmbeddedDocuments("Item", [...new Set(deletions)]);
  }

  static #spellFingerprint(item) {
    const source = item.toObject().system ?? {};
    const uses = source.uses ?? {};
    const activities = Object.values(source.activities ?? {}).map(activity => ({
      type: activity.type,
      activation: activity.activation?.type,
      consumption: activity.consumption,
      uses: activity.uses
    }));
    return JSON.stringify({
      method: source.method,
      ability: source.ability,
      prepared: source.prepared,
      sourceItem: source.sourceItem,
      uses,
      activities
    });
  }

  static #featureFingerprint(item) {
    const source = item.toObject().system ?? {};
    const effects = item.effects.map(effect => effect.toObject()).map(effect => {
      delete effect._id;
      delete effect.origin;
      delete effect._stats;
      return effect;
    });
    return JSON.stringify({
      type: item.type,
      subtype: source.type?.subtype,
      uses: source.uses,
      activities: source.activities,
      effects
    });
  }


  static #preserveInteractiveMultiSizeAdvancements(manager, itemData) {
    const configured = itemData?.system?.advancement ?? {};
    const interactiveSizeIds = new Set();

    for (const [key, advancement] of Object.entries(configured)) {
      if (String(advancement?.type ?? "") !== "Size") continue;
      if (this.#choiceCollectionSize(advancement?.configuration?.sizes) <= 1) continue;
      interactiveSizeIds.add(String(advancement?._id ?? key));
    }
    if (!interactiveSizeIds.size) return 0;

    let patched = 0;
    for (const step of manager?.steps ?? []) {
      const flow = step?.flow;
      const advancement = flow?.advancement;
      const advancementId = String(advancement?.id ?? advancement?._id ?? "");
      if (!interactiveSizeIds.has(advancementId)) continue;

      const originalAutomaticValue = typeof flow.getAutomaticApplicationValue === "function"
        ? flow.getAutomaticApplicationValue.bind(flow)
        : null;

      flow.getAutomaticApplicationValue = async (...args) => {
        // Re-check the live DataModel because D&D5e can normalize arrays into
        // Sets while constructing the AdvancementManager. Multiple choices
        // must never be silently collapsed to the first configured size.
        if (this.#choiceCollectionSize(advancement?.configuration?.sizes) > 1) return false;
        return originalAutomaticValue ? originalAutomaticValue(...args) : false;
      };
      patched += 1;
    }

    return patched;
  }

  static #choiceCollectionSize(value) {
    if (typeof value?.size === "number") return value.size;
    if (Array.isArray(value)) return value.length;
    if (value && typeof value === "object") return Object.values(value).filter(Boolean).length;
    return 0;
  }

  static async #redirectAdvancementReferences(actor, redirects) {
    const updates = [];
    for (const item of actor.items) {
      const source = item.toObject();
      const advancement = source.system?.advancement;
      if (!advancement || !Object.keys(advancement).length) continue;
      let changed = false;

      const redirectMap = new Map(redirects.map(row => [row.from, row.to]));
      const walk = value => {
        if (!value || typeof value !== "object") return;
        if (Array.isArray(value)) {
          for (let index = 0; index < value.length; index++) {
            const replacement = redirectMap.get(value[index]);
            if (replacement) {
              value[index] = replacement;
              changed = true;
            } else walk(value[index]);
          }
          return;
        }
        for (const redirect of redirects) {
          if (Object.prototype.hasOwnProperty.call(value, redirect.from)) {
            if (!Object.prototype.hasOwnProperty.call(value, redirect.to)) value[redirect.to] = value[redirect.from];
            delete value[redirect.from];
            changed = true;
          }
        }
        for (const [key, nested] of Object.entries(value)) {
          const replacement = redirectMap.get(nested);
          if (replacement) {
            value[key] = replacement;
            changed = true;
          } else walk(nested);
        }
      };

      walk(advancement);
      if (changed) updates.push({ _id: item.id, "system.advancement": advancement });
    }
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates, { diff: false, recursive: false });
  }

  static #originFor(item) {
    if (item.system?.sourceItem) return item.system.sourceItem;
    const advancementOrigin = item.getFlag("dnd5e", "advancementOrigin");
    if (!advancementOrigin) return item._stats?.compendiumSource ?? null;
    const [itemId] = advancementOrigin.split(".");
    return item.actor?.items.get(itemId)?.name ?? advancementOrigin;
  }
}
