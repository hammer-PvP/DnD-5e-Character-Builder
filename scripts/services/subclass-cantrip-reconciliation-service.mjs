import { SubclassSpellcastingService } from "./subclass-spellcasting-service.mjs";
import { t } from "../utils/i18n.mjs";

/** Match only the acquisition represented by a subclass scale and its granted
 * Spellcasting feature. Source/package names and concrete class IDs are not rules. */
export class SubclassCantripReconciliationService {
  static describe(advancement, { owner, actor = owner?.actor, grant = null, classIdentifier, workflow = "levelUp" } = {}) {
    if (workflow !== "levelUp" || owner?.type !== "feat" || owner.system?.identifier !== "spellcasting" || !actor?.items) return null;
    const raw = advancement?._source ?? advancement;
    const config = raw?.configuration;
    if (raw?.type !== "ItemChoice" || config?.type !== "spell" || String(config.restriction?.level) !== "0") return null;
    const rows = Object.entries(config.choices ?? {});
    if (rows.length !== 1 || rows[0][0] !== "0" || rows[0][1]?.replacement || !Number.isInteger(Number(rows[0][1]?.count)) || Number(rows[0][1].count) <= 0) return null;
    if (config.pool?.length || !config.allowDrops || Array.from(config.restriction?.school ?? []).length || config.restriction?.subtype) return null;
    if (config.restriction?.type && config.restriction.type !== "spell") return null;
    const lists = Array.from(config.restriction?.list ?? []);
    if (lists.length !== 1 || !/^(class|subclass):[\w-]+$/.test(lists[0])) return null;
    const cls = actor.items.find(item => item.type === "class" && item.system?.identifier === classIdentifier);
    if (!cls || String(cls.system?.spellcasting?.progression ?? "none") !== "none") return null;
    const origin = String(owner.getFlag?.("dnd5e", "advancementOrigin") ?? owner.flags?.dnd5e?.advancementOrigin ?? "");
    const [parentId, grantId] = origin.split(".");
    const subclass = grant?.item?.type === "subclass" ? grant.item : actor.items.get?.(parentId);
    if (subclass?.type !== "subclass" || subclass.system?.classIdentifier !== classIdentifier) return null;
    const caster = SubclassSpellcastingService.find({ items: [subclass] }, classIdentifier);
    if (!caster || caster.legacy?.fixedGrant) return null; // Existing fixed-grant handler stays authoritative.
    const grants = subclass.toObject?.().system?.advancement ?? subclass.system?.advancement ?? {};
    const grantRaw = grant?._source ?? grant ?? grants[grantId];
    if (grantRaw?.type !== "ItemGrant") return null;
    const sourceUuid = owner.getFlag?.("dnd5e", "sourceId") ?? owner.flags?.dnd5e?.sourceId ?? owner._stats?.compendiumSource;
    if (!sourceUuid || !(grantRaw.configuration?.items ?? []).some(row => row.uuid === sourceUuid)) return null;
    const level = Number(grantRaw.level);
    if (!Number.isInteger(level) || level < 1) return null;
    const current = SubclassSpellcastingService.scaleValue(caster, level, "cantrips");
    const previous = SubclassSpellcastingService.scaleValue(caster, level - 1, "cantrips");
    if (current === null || current - (previous ?? 0) !== Number(rows[0][1].count)) return null;
    const abilities = Array.from(config.spell?.ability ?? []);
    if (abilities.length !== 1 || abilities[0] !== caster.ability || config.spell?.uses?.max || config.spell?.uses?.per
      || config.spell?.uses?.requireSlot || (config.spell?.method && config.spell.method !== "spell")) return null;
    const nativeList = lists[0];
    const [listType, listIdentifier] = nativeList.split(":");
    const configured = subclass.system?.spellcasting?.spellList ?? subclass.system?.spellcasting?.list;
    if (configured && nativeList !== `class:${configured}`) return null;
    const ownerChoices = Object.values(owner.toObject?.().system?.advancement ?? owner.system?.advancement ?? {}).filter(row => row.type === "ItemChoice" && row.configuration?.type === "spell" && String(row.configuration?.restriction?.level) === "0");
    if (ownerChoices.length !== 1) return null;
    // Avoid merging two separate spellcasting features of the same subclass.
    const other = [...actor.items].some(item => item.id !== owner.id && item.type === "feat" && item.system?.identifier === "spellcasting"
      && String(item.getFlag?.("dnd5e", "advancementOrigin") ?? "").split(".")[0] === subclass.id);
    if (other) return null;
    return { handler: "subclass-cantrips", contextual: true, acquisitionLevel: level, choiceKey: "0", listType, listIdentifier, subclassId: subclass.id };
  }

  static records(actor, caster) {
    if (!caster) return [];
    const matches = [];
    for (const owner of actor.items ?? []) {
      for (const [id, advancement] of Object.entries(owner.toObject?.().system?.advancement ?? owner.system?.advancement ?? {})) {
        const descriptor = this.describe(advancement, { owner, actor, classIdentifier: caster.classIdentifier });
        if (descriptor?.subclassId === caster.subclass?.id) matches.push({ owner, id, advancement, descriptor });
      }
    }
    return matches;
  }

  static nativeCoverage(actor, match, level) {
    if (!match || match.descriptor.acquisitionLevel !== level) return 0;
    const { owner, id, advancement } = match;
    const links = Object.entries(advancement.value?.added?.[match.descriptor.choiceKey] ?? {});
    if (!links.length) return 0;
    const count = Number(advancement.configuration.choices[match.descriptor.choiceKey].count);
    const valid = links.filter(([itemId, uuid]) => {
      const item = actor.items.get(itemId);
      return item?.type === "spell" && Number(item.system?.level) === 0
        && item.getFlag?.("dnd5e", "advancementOrigin") === `${owner.id}.${id}`
        && (item.getFlag?.("dnd5e", "sourceId") ?? item._stats?.compendiumSource) === uuid;
    });
    if (valid.length !== count || valid.length !== links.length) throw new Error(t("CB.SubclassCantripReconciliation.IncompleteOrConflictingNativeCantripLedger", { ownerName: owner.name }));
    // CB-created choices are part of this same UI; never reduce its required
    // count on a refresh after the CB selection was already applied.
    const native = valid.filter(([itemId]) => !actor.items.get(itemId).getFlag?.("dnd5e-character-builder", "levelUpSpell"));
    if (native.length && native.length !== count) throw new Error(t("CB.SubclassCantripReconciliation.MixedNativeCBCantripLedgerOn", { ownerName: owner.name }));
    return native.length;
  }
}
