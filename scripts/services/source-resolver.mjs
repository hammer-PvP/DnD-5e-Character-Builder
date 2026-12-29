import { readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { MODULE_ID } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Enforces enabled content sources at three boundaries:
 * 1. before a native Advancement flow opens,
 * 2. after the native Advancement flow completes,
 * 3. before the Draft is committed to the real Actor.
 */
export class SourceResolver {
  static samePackItemUuid(uuid, owner) {
    const local = /^Item\.([A-Za-z0-9]{16})$/.exec(uuid);
    if (!local) return null;
    const source = owner?.pack ? owner.uuid : owner?.getFlag?.("dnd5e", "sourceId") ?? owner?._stats?.compendiumSource;
    const collection = /^Compendium\.(.+)\.Item\.[A-Za-z0-9]{16}$/.exec(source ?? "")?.[1];
    return collection ? `Compendium.${collection}.Item.${local[1]}` : null;
  }

  static async linkedDocument(uuid, owner = null) {
    const samePack = this.samePackItemUuid(uuid, owner);
    return (samePack ? await fromUuid(samePack) : null) ?? await fromUuid(uuid);
  }

  static filterAdvancementPools(itemData, registry) {
    const data = foundry.utils.deepClone(itemData);
    const advancements = data.system?.advancement ?? {};

    for (const advancement of Object.values(advancements)) {
      const configuration = advancement.configuration ?? {};

      // Pool membership is part of the source definition, not a setting.
      // Native flow presentation applies the current enabled/prioritized packs.
      if (Array.isArray(configuration.items)) {
        configuration.items = configuration.items.filter(entry => {
          const uuid = typeof entry === "string" ? entry : entry?.uuid;
          return advancement.type === "ItemGrant" && !entry?.optional || !uuid || registry.isUuidAllowed(uuid);
        });
      }
    }
    return data;
  }

  static isMandatoryDependency(actor, item, sourceUuid) {
    const origin = item.getFlag?.("dnd5e","advancementOrigin") ?? item.flags?.dnd5e?.advancementOrigin;
    if (!origin) return false;
    const [ownerId,advancementId] = String(origin).split(".");
    const owner = actor.items.get(ownerId);
    const record = owner && readAdvancementRecords(owner)[advancementId];
    if (record?.type !== "ItemGrant") return false;
    const linked = record.value?.added?.[item.id];
    const same = uuid => uuid === sourceUuid || this.samePackItemUuid(uuid,owner) === sourceUuid;
    if (linked && !same(linked)) return false;
    return (record.configuration?.items ?? []).some(row => !row?.optional && same(typeof row === "string" ? row : row?.uuid));
  }

  static async enforceAllowedSources(actor, registry, {
    beforeItemIds = null, includeItemIds = [], context = t("CB.SourceResolver.CurrentTransaction")
  } = {}) {
    await registry.load?.();
    const baselineIds = beforeItemIds == null ? null : new Set(beforeItemIds);
    const explicitIds = new Set(includeItemIds ?? []);
    const blocked = [];
    for (const item of actor.items) {
      if (baselineIds?.has(item.id) && !explicitIds.has(item.id)) continue;
      if (item.getFlag(MODULE_ID,"customBackground")) continue;
      const source = item.getFlag("dnd5e","sourceId") ?? item._stats?.compendiumSource;
      if (!source || !String(source).startsWith("Compendium.")) continue;
      if (registry.isUuidAllowed(source)) continue;
      if (this.isMandatoryDependency(actor,item,source)) continue;
      blocked.push(item.name);
    }
    if (blocked.length) throw new Error(t("CB.SourceResolver.TheAttemptedToSelectContentFrom", { context, blocked: blocked.join(", ") }));
    return 0;
  }

  static async normalizeSpells(actor, registry, options = {}) {
    return this.enforceAllowedSources(actor, registry, options);
  }

}
