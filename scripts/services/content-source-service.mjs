import { MODULE_ID, SOURCE_DEFINITIONS, defaultSettings } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

/** Native D&D5e owns availability, CB owns book/package priority only. */
export class ContentSourceService {
  static nativeMenu() {
    const menu = game.settings.menus?.get("dnd5e.packSourceConfiguration")?.type
      ?? globalThis.dnd5e?.applications?.settings?.CompendiumBrowserSettingsConfig;
    if (typeof menu?.collateSources !== "function" || typeof menu?.isSourceEnabled !== "function")
      throw new Error(t("CB.ContentSource.TheNativeDD5eContentSources"));
    return menu;
  }
  static nativeEnabledPacks() { return this.nativeMenu().collateSources(); }
  static isPackEnabled(pack) {
    return Boolean(pack?.visible && this.nativeMenu().isSourceEnabled(pack));
  }

  static describePack(pack) {
    if (!pack) return null;
    const metadata = pack.metadata ?? {};
    const packageId = metadata.packageName ?? metadata.package ?? pack.collection.split(".")[0];
    const packageType = metadata.packageType ?? (pack.collection.startsWith("world.") ? "world" : packageId === "dnd5e" ? "system" : "module");
    const sourceBook = metadata.flags?.dnd5e?.sourceBook ?? null;
    const builtIn = Object.values(SOURCE_DEFINITIONS).find(row => row.packageId === packageId && (!row.sourceBook || row.sourceBook === sourceBook));
    const id = builtIn?.id ?? (packageType === "world" ? `world:${game.world?.id ?? packageId}` : `${packageType}:${packageId}`);
    const label = builtIn?.label ?? (packageType === "world" ? t("CB.ContentSource.WorldCompendiums") :
      packageType === "system" ? game.system?.title ?? packageId : game.modules.get(packageId)?.title ?? metadata.packageTitle ?? packageId);
    return { id, groupId:id, label, groupLabel:label, packageId, packageType, sourceBook,
      packLabel:pack.title ?? metadata.label ?? pack.collection, builtIn:Boolean(builtIn),
      defaultPriority:builtIn?.defaultPriority ?? 999, installed:true };
  }

  static packCollection(row) {
    return row?.packCollection ?? row?.pack ?? /^Compendium\.(.+)\.(Item|Actor)\.[^.]+$/.exec(row?.uuid ?? "")?.[1]
      ?? /^Compendium\.(.+)\.(Item|Actor)\.[^.]+$/.exec(row?.flags?.dnd5e?.sourceId ?? row?._stats?.compendiumSource ?? "")?.[1];
  }
  static sourceForDocument(row) {
    const pack = this.packCollection(row);
    return pack ? this.describePack(game.packs.get(pack)) : null;
  }
  static labelForDocument(row, fallback=t("CB.Common.World")) {
    return this.sourceForDocument(row)?.label ?? fallback;
  }

  static #groups() {
    const groups = new Map();
    for (const pack of game.packs) {
      if (!["Item","Actor"].includes(pack.documentName)) continue;
      const row = this.describePack(pack);
      if (!this.isActive(row)) continue;
      const entry = groups.get(row.id) ?? {...row,packCollections:[],allPackCollections:[]};
      entry.allPackCollections.push(pack.collection);
      if (pack.visible && this.isPackEnabled(pack)) entry.packCollections.push(pack.collection);
      groups.set(row.id,entry);
    }
    return [...groups.values()].map(row=>({...row,packCollections:row.packCollections.sort(),allPackCollections:row.allPackCollections.sort()}));
  }

  static #historicalGroup(packId, groups, legacy) {
    const local = groups.find(row=>row.allPackCollections.includes(packId));
    if (local) return local.id;
    const prior = legacy.find(row=>row.packCollections?.includes(packId));
    if (prior) return prior.id;
    const pkg = String(packId).split(".")[0];
    if (pkg === "world") return `world:${game.world?.id ?? "world"}`;
    if (pkg === "dnd-players-handbook") return "phb2024";
    // The SRD 5.1 and 5.2 share a package. Never collapse the two into one.
    if (pkg === "dnd5e") return null;
    return pkg ? `module:${pkg}` : null;
  }

  static priorityOrder(settings = game.settings.get(MODULE_ID,"settings") ?? {}) {
    const groups = this.#groups();
    const legacy = [...(settings.sources ?? defaultSettings().sources ?? [])].sort((a,b)=>Number(a.priority)-Number(b.priority));
    let order = [];
    if (Array.isArray(settings.sourceGroupPriority)) order = settings.sourceGroupPriority.filter(id=>typeof id==="string" && id);
    else {
      // v0.10.6 pack positions coalesce at the first occurrence of their source.
      // Retain disabled legacy source slots; do not import any enabled flags.
      if (Array.isArray(settings.sourcePackPriority))
        order.push(...settings.sourcePackPriority.map(pack=>this.#historicalGroup(pack,groups,legacy)).filter(Boolean));
      for (const row of legacy) {
        const matches = (row.packCollections ?? []).map(pack=>this.#historicalGroup(pack,groups,legacy)).filter(Boolean);
        order.push(...(matches.length ? matches : row.id ? [row.id] : []));
      }
      order.push(...groups.filter(row=>row.packCollections.length)
        .sort((a,b)=>a.defaultPriority-b.defaultPriority || a.id.localeCompare(b.id)).map(row=>row.id));
    }
    return [...new Set([...order,...groups.filter(row=>row.packCollections.length).map(row=>row.id).sort()])];
  }

  static orderedSources(settings=game.settings.get(MODULE_ID,"settings") ?? {}) {
    const byId = new Map(this.#groups().map(row=>[row.id,row]));
    return this.priorityOrder(settings).map(id=>byId.get(id)).filter(row=>row?.packCollections.length)
      .map((row,priority)=>({...row,priority,enabled:true}));
  }
  static rankMap(settings) {
    return new Map(this.orderedSources(settings).flatMap(row=>row.packCollections.map(pack=>[pack,row.priority])));
  }

  static async synchronizeWorldSettings({persist=true}={}) {
    const stored=game.settings.get(MODULE_ID,"settings") ?? {};
    const order=this.priorityOrder(stored);
    if (persist && game.user.isGM && JSON.stringify(stored.sourceGroupPriority)!==JSON.stringify(order)) {
      const merged=foundry.utils.mergeObject(defaultSettings(),stored,{inplace:false});
      await game.settings.set(MODULE_ID,"settings",{...merged,sourceGroupPriority:order});
    }
    return this.orderedSources({...stored,sourceGroupPriority:order});
  }

  static async savePriority(ids) {
    if (!game.user.isGM) throw new Error(t("CB.ContentSource.OnlyAGMCanConfigureSource"));
    const settings=game.settings.get(MODULE_ID,"settings") ?? {};
    const enabled=this.orderedSources(settings).map(row=>row.id);
    if (ids.length!==enabled.length || new Set(ids).size!==enabled.length || ids.some(id=>!enabled.includes(id)))
      throw new Error(t("CB.ContentSource.EnabledContentSourcesChangedReopenSource"));
    const set=new Set(enabled), next=[...ids];
    const order=this.priorityOrder(settings).map(id=>set.has(id)?next.shift():id);
    await game.settings.set(MODULE_ID,"settings",{...settings,sourceGroupPriority:order});
  }

  static isActive(source) {
    return source.packageType!=="module" || !source.packageId || Boolean(game.modules.get(source.packageId)?.active);
  }
  static belongsToSource(pack,source,documentName="Item") {
    return pack.documentName===documentName && this.isActive(source)
      && source.packCollections.includes(pack.collection) && this.isPackEnabled(pack);
  }
}
