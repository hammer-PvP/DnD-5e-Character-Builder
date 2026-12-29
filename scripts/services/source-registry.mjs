import { plainSummary } from "../utils/creation-choice-view.mjs";
import { mundaneStock } from "./starting-shop-catalog.mjs";
import { MODULE_ID } from "../constants.mjs";
import { ContentSourceService } from "./content-source-service.mjs";
import { ContentIdentityService } from "./content-identity-service.mjs";
import { advancementName } from "../utils/advancement-utils.mjs";
import { t } from "../utils/i18n.mjs";
import { advancementTypeText, systemText } from "../utils/system-text.mjs";

const TextEditorImplementation = foundry.applications.ux.TextEditor.implementation;

const INDEX_FIELDS = [
  "name", "img", "type",
  "system.identifier",
  "system.source",
  "system.type.value",
  "system.type.subtype",
  "system.type.baseItem",
  "system.mastery",
  "system.classIdentifier",
  "system.primaryAbility",
  "system.spellcasting",
  "system.level",
  "system.school",
  "system.prerequisites.level",
  "system.prerequisites.repeatable",
  "system.container",
  "system.quantity",
  "system.rarity",
  "system.rarities",
  "system.magicalBonus",
  "system.armor.magicalBonus",
  "system.properties",
  "system.price.value",
  "system.price.denomination",
  "system.attunement",
  "system.uses.max",
  "system.uses.autoDestroy"
];

export class SourceRegistry {
  constructor() {
    this.groups = [];
    this.byUuid = new Map();
    this.byKey = new Map();
    this.sourceRanks = new Map();
    this.loaded = false;
    this.settingsSignature = "";
  }

  static get settings() {
    return game.settings.get(MODULE_ID, "settings") ?? {};
  }

  static orderedSources() {
    return ContentSourceService.orderedSources();
  }

  async load({ force = false } = {}) {
    const sources = SourceRegistry.orderedSources();
    const signature = sources
      .map(source => `${source.id}:${source.packCollections.join(",")}`)
      .join("|");
    if (this.loaded && !force && signature === this.settingsSignature) return this;

    this.groups = [];
    this.byUuid.clear();
    this.byKey.clear();
    this.sourceRanks.clear();

    sources.forEach((source, rank) => this.sourceRanks.set(source.id, rank));

    for (const source of sources) {
      if (!ContentSourceService.isActive(source)) continue;

      const packs = source.packCollections.map(id => game.packs.get(id)).filter(pack => pack && this.#belongsToSource(pack, source));
      const items = [];

      for (const pack of packs) {
        let index;
        try {
          index = await pack.getIndex({ fields: pack.collection === "dnd-world-warcraft.spells"
            ? [...INDEX_FIELDS, "system.description.value"] : INDEX_FIELDS });
        } catch (error) {
          console.warn(`${MODULE_ID} | Unable to index ${pack.collection}`, error);
          continue;
        }

        for (const entry of [...index].sort((a,b)=>String(a._id).localeCompare(String(b._id)))) {
          const identifier = String(foundry.utils.getProperty(entry, "system.identifier") ?? "").trim() || `Compendium.${pack.collection}.Item.${entry._id}`;
          const dedupeKey = `${entry.type}:${identifier}`;
          const uuid = `Compendium.${pack.collection}.Item.${entry._id}`;
          const option = {
            id: entry._id,
            uuid,
            name: entry.name,
            img: entry.img || "icons/svg/item-bag.svg",
            type: entry.type,
            identifier,
            sourceId: source.groupId ?? source.id,
            sourceLabel: source.label,
            packLabel: pack.title ?? pack.metadata?.label ?? pack.collection,
            sourceRank: this.sourceRanks.get(source.id) ?? 999,
            search: String(entry.name ?? "").toLowerCase(),
            packCollection: pack.collection,
            system: entry.system ?? {}
          };

          this.byUuid.set(uuid, option);
          const candidates = this.byKey.get(dedupeKey) ?? [];
          candidates.push(option);
          candidates.sort((a, b) => a.sourceRank - b.sourceRank || a.uuid.localeCompare(b.uuid));
          this.byKey.set(dedupeKey, candidates);

          items.push(option);
        }
      }

      items.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
      this.groups.push({ ...source, items });
    }

    this.loaded = true;
    this.settingsSignature = signature;
    return this;
  }


  isUuidAllowed(uuid) {
    if (!uuid) return true;
    if (String(uuid).startsWith("CharacterBuilder.")) return true;
    if (!String(uuid).startsWith("Compendium.")) return true;
    const option = this.byUuid.get(uuid);
    return Boolean(option && ContentSourceService.isPackEnabled(game.packs.get(option.packCollection)));
  }

  enabledSourceIds() {
    return new Set(SourceRegistry.orderedSources().map(source => source.id));
  }

  originFeatOptions() {
    return this.optionsByType("feat", item => item.system?.type?.subtype === "origin")
      .flatMap(group => group.items);
  }

  // All candidates remain indexed. A consumer can constrain the pool before
  // choosing the highest-ranked equivalent, rather than losing a legal option.
  optionsByType(type, eligible = () => true) {
    return this.#eligibleGroups(item => item.type === type && eligible(item));
  }

  allOptionsByType(type) {
    return this.groups.flatMap(group => group.items).filter(item => item.type === type && this.isUuidAllowed(item.uuid));
  }

  preferOptions(options) {
    return ContentIdentityService.prefer(options, {
      key: row => ContentIdentityService.key(this.byUuid.get(row.uuid) ?? row),
      rank: row => row.sourceRank ?? this.sourceRankForUuid(row.uuid)
    });
  }

  #eligibleGroups(eligible) {
    const rows = this.preferOptions(this.groups.flatMap(group => group.items)
      .filter(item => this.isUuidAllowed(item.uuid) && eligible(item)));
    return this.groupOptions(rows);
  }

  optionsForKey(type, identifier) {
    return [...(this.byKey.get(`${type}:${identifier}`) ?? [])].filter(option=>this.isUuidAllowed(option.uuid));
  }

  /**
   * LIMITATION (D&D5e SRD 2024 and Player's Handbook): some spells have another
   * identifier in each book, such as those named after a wizard, but keep the same
   * document ID. When no enabled source has the listed identifier, the enabled
   * spell with that document ID is the same spell. D&D5e does not index the spell
   * level of every book, so the level is compared only when the list knows it.
   */
  spellListCandidates(list) {
    const entries=new Map(Array.from(list?.indexes ?? []).filter(index=>index.system?.identifier)
      .map(index=>[index.system.identifier,index]));
    return [...entries].flatMap(([identifier,index])=>{
      const options=this.optionsForKey("spell",identifier);
      if(options.length)return options;
      const id=index._id ?? String(index.uuid ?? "").split(".").at(-1);
      const level=index.system?.level;
      return id ? [...this.byUuid.values()].filter(option=>option.id===id && option.type==="spell"
        && (level==null || Number(option.system?.level)===Number(level)) && this.isUuidAllowed(option.uuid)) : [];
    });
  }

  preferredOption(type, identifier, allowedUuids = null) {
    let candidates = this.optionsForKey(type, identifier);
    if (allowedUuids?.size) candidates = candidates.filter(candidate => allowedUuids.has(candidate.uuid));
    return candidates[0] ?? null;
  }

  sourceForUuid(uuid) {
    return this.byUuid.get(uuid) ?? null;
  }

  sourceRankForUuid(uuid) {
    return this.byUuid.get(uuid)?.sourceRank ?? 999;
  }

  groupOptions(options) {
    const grouped = new Map();
    for (const option of this.preferOptions(options)) {
      const key = option.sourceId ?? this.byUuid.get(option.uuid)?.sourceId ?? option.packCollection ?? "world";
      const row = grouped.get(key) ?? {
        id: key,
        label: option.sourceLabel ?? this.byUuid.get(option.uuid)?.sourceLabel ?? t("CB.Common.World"),
        rank: option.sourceRank ?? this.sourceRankForUuid(option.uuid),
        items: []
      };
      row.items.push(option);
      grouped.set(key, row);
    }
    return [...grouped.values()]
      .sort((a, b) => a.rank - b.rank)
      .map(group => ({
        ...group,
        items: group.items.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang))
      }));
  }

  equipmentGroups(eligible = () => true) {
    const physicalTypes = new Set(["weapon", "equipment", "consumable", "tool", "container", "loot"]);
    return this.#eligibleGroups(item => physicalTypes.has(item.type) && eligible(item));
  }

  async document(uuid) {
    return fromUuid(uuid);
  }

  findOption(uuid) {
    return this.byUuid.get(uuid) ?? null;
  }

  async enrichDocument(uuid) {
    const document = await this.document(uuid);
    if (!document) return null;
    const description = await TextEditorImplementation.enrichHTML(document.system?.description?.value ?? "", {
      async: true,
      relativeTo: document,
      secrets: document.isOwner
    });
    const advancementCollection = document.advancement;
    let advancements = [];
    if (advancementCollection?.contents) advancements = advancementCollection.contents;
    else if (advancementCollection?.values) advancements = [...advancementCollection.values()];
    else advancements = Object.values(document.system?.advancement ?? {});

    return {
      document,
      uuid,
      name: document.name,
      img: document.img,
      type: document.type,
      description,
      sourceLabel: this.findOption(uuid)?.sourceLabel ?? ContentSourceService.labelForDocument(document),
      advancements: advancements.map(advancement => ({
        id: advancement.id ?? advancement._id,
        type: advancementTypeText(advancement.constructor?.typeName ?? advancement.type),
        title: systemText(advancementName(advancement, advancement._defaultTitle || advancement.constructor?.metadata?.title || advancement.type)),
        hint: plainSummary(advancement.hint),
        level: advancement.level ?? advancement.levels?.[0] ?? 0
      }))
    };
  }

  equipmentCandidates(entry, actor) {
    return this.equipmentGroups(item => this.matchesEquipmentEntry(item, entry, actor));
  }

  #belongsToSource(pack, source) {
    return ContentSourceService.belongsToSource(pack, source, "Item");
  }

  matchesEquipmentEntry(item, entry, actor) {
    const stock = mundaneStock(item);
    if (!stock) return false;
    const typeValue = foundry.utils.getProperty(item, "system.type.value") ?? "";
    const subtype = foundry.utils.getProperty(item, "system.type.subtype") ?? "";
    if (entry.requiresProficiency && actor) {
      if (entry.type === "weapon") {
        const category = String(typeValue).startsWith("simple") ? "sim" :
          String(typeValue).startsWith("martial") ? "mar" : null;
        if (category && !this.#contains(actor.system.traits.weaponProf.value, category)) return false;
      }
      if (entry.type === "armor") {
        const map = { light: "lgt", medium: "med", heavy: "hvy", shield: "shl" };
        const proficiency = map[typeValue];
        if (proficiency && !this.#contains(actor.system.traits.armorProf.value, proficiency)) return false;
      }
    }

    switch (entry.type) {
      case "weapon": {
        if (item.type !== "weapon") return false;
        if (!entry.key) return true;
        if (entry.key === "sim") return String(typeValue).startsWith("simple");
        if (entry.key === "mar") return String(typeValue).startsWith("martial");
        return typeValue === entry.key || stock.identifier === entry.key ||
          foundry.utils.getProperty(item, "system.type.baseItem") === entry.key;
      }
      case "armor": {
        if (item.type !== "equipment") return false;
        const map = { lgt: "light", med: "medium", hvy: "heavy", shl: "shield" };
        const expected = map[entry.key] ?? entry.key;
        return ["light","medium","heavy","shield"].includes(typeValue) && (!expected || typeValue === expected);
      }
      case "tool":
        return item.type === "tool" && (!entry.key || typeValue === entry.key || subtype === entry.key);
      case "focus": {
        return stock.categoryIds.includes(entry.key ? "spellcasting-foci-"+entry.key : "spellcasting-foci");
      }
      default:
        return false;
    }
  }

  #contains(collection, value) {
    if (collection?.has) return collection.has(value);
    return Array.from(collection ?? []).includes(value);
  }

  #slug(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
}
