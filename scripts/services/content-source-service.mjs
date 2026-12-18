import { MODULE_ID, SOURCE_DEFINITIONS, defaultSettings } from "../constants.mjs";

/** Availability is authoritative in D&D5e; CB stores only pack preference. */
export class ContentSourceService {
  static nativeMenu() {
    const menu = game.settings.menus?.get("dnd5e.packSourceConfiguration")?.type
      ?? globalThis.dnd5e?.applications?.settings?.CompendiumBrowserSettingsConfig;
    if (typeof menu?.collateSources !== "function" || typeof menu?.isSourceEnabled !== "function")
      throw new Error("The native D&D5e Content Sources API is unavailable.");
    return menu;
  }
  static nativeEnabledPacks() { return this.nativeMenu().collateSources(); }
  static isPackEnabled(pack) {
    return Boolean(pack?.visible && this.nativeMenu().isSourceEnabled(pack));
  }

  static #describe(pack) {
    const metadata = pack.metadata ?? {};
    const packageId = metadata.packageName ?? metadata.package ?? pack.collection.split(".")[0];
    const packageType = metadata.packageType ?? (pack.collection.startsWith("world.") ? "world" : packageId === "dnd5e" ? "system" : "module");
    const sourceBook = metadata.flags?.dnd5e?.sourceBook ?? null;
    const builtIn = Object.values(SOURCE_DEFINITIONS).find(row => row.packageId === packageId && (!row.sourceBook || row.sourceBook === sourceBook));
    const groupId = builtIn?.id ?? (packageType === "world" ? `world:${game.world?.id ?? packageId}` : `${packageType}:${packageId}`);
    const groupLabel = builtIn?.label ?? (packageType === "world" ? game.world?.title ?? "World" :
      packageType === "system" ? game.system?.title ?? packageId : game.modules.get(packageId)?.title ?? metadata.packageTitle ?? packageId);
    return {
      id: pack.collection, groupId, groupLabel,
      label: pack.title ?? metadata.label ?? pack.collection,
      packageId, packageType, sourceBook, builtIn: Boolean(builtIn),
      packCollections: [pack.collection], documentName: pack.documentName,
      defaultPriority: builtIn?.defaultPriority ?? 999,
      installed: true
    };
  }

  static #live() {
    return [...game.packs].filter(pack => ["Item","Actor"].includes(pack.documentName) && pack.visible)
      .map(pack => this.#describe(pack)).filter(row => this.isActive(row));
  }

  /** Expand legacy source-group priorities once. Disabled/uninstalled historical
   * packs in the old rows retain their place; later new packs append. */
  static priorityOrder(settings = game.settings.get(MODULE_ID, "settings") ?? {}) {
    const live = this.#live();
    const enabled = this.nativeEnabledPacks();
    let order;
    if (Array.isArray(settings.sourcePackPriority)) {
      order = settings.sourcePackPriority.filter(id => typeof id === "string");
    } else {
      const legacy = [...(settings.sources ?? defaultSettings().sources ?? [])]
        .sort((a,b) => Number(a.priority) - Number(b.priority));
      order = [];
      for (const row of legacy) {
        order.push(...(row.packCollections ?? []));
        order.push(...live.filter(pack => pack.groupId === row.id).map(pack => pack.id).sort());
      }
      order.push(...live.filter(row => enabled.has(row.id))
        .sort((a,b) => a.defaultPriority-b.defaultPriority || a.id.localeCompare(b.id)).map(row => row.id));
    }
    const known = new Set(order);
    return [...new Set([...order, ...live.filter(row => enabled.has(row.id) && !known.has(row.id))
      .map(row => row.id).sort()])];
  }

  static orderedSources(settings = game.settings.get(MODULE_ID, "settings") ?? {}) {
    const byId = new Map(this.#live().map(row => [row.id,row]));
    const enabled = this.nativeEnabledPacks();
    return this.priorityOrder(settings).map(id => byId.get(id)).filter(row => row && enabled.has(row.id))
      .map((row,priority) => ({...row,priority,enabled:true}));
  }

  static async synchronizeWorldSettings({ persist = true } = {}) {
    const stored = game.settings.get(MODULE_ID,"settings") ?? {};
    const order = this.priorityOrder(stored);
    if (persist && game.user.isGM && JSON.stringify(stored.sourcePackPriority) !== JSON.stringify(order)) {
      const merged = foundry.utils.mergeObject(defaultSettings(),stored,{inplace:false});
      // Preserve old rows for downgrade/history, never read their enabled flags.
      await game.settings.set(MODULE_ID,"settings",{...merged,sourcePackPriority:order});
    }
    return this.orderedSources({...stored,sourcePackPriority:order});
  }

  /** Reorder only the displayed enabled pack slots, preserving hidden priorities.
   * Reject stale dialogs rather than overwrite a newly changed source menu. */
  static async savePriority(ids) {
    if (!game.user.isGM) throw new Error("Only a GM can configure source priority.");
    const settings = game.settings.get(MODULE_ID,"settings") ?? {};
    const enabled = this.orderedSources(settings).map(row=>row.id);
    if (ids.length !== enabled.length || new Set(ids).size !== enabled.length || ids.some(id=>!enabled.includes(id)))
      throw new Error("Enabled Content Sources changed. Reopen Source Priority and try again.");
    const set = new Set(enabled);
    const next = [...ids];
    const order = this.priorityOrder(settings).map(id=>set.has(id)?next.shift():id);
    await game.settings.set(MODULE_ID,"settings",{...settings,sourcePackPriority:order});
  }

  static isActive(source) {
    return source.packageType !== "module" || !source.packageId || Boolean(game.modules.get(source.packageId)?.active);
  }
  static belongsToSource(pack,source,documentName="Item") {
    return pack.documentName===documentName && this.isActive(source)
      && source.packCollections.includes(pack.collection) && this.isPackEnabled(pack);
  }
}
