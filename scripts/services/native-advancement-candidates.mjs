import { missingFeatLevel } from "./warcraft-content-compatibility.mjs";
import { ContentSourceService } from "./content-source-service.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { t } from "../utils/i18n.mjs";

/** Read-only adapter. Restrict the native index before resolving any Item documents. */
export class NativeAdvancementCandidates {
  static describe(flow) {
    const a = flow.advancement;
    const config = a.configuration;
    const kind = a.constructor.typeName || a.constructor.name.replace(/Advancement$/, "");
    if (kind === "Subclass" && !config.suggested?.fixed) {
      const parent = flow.item?.identifier ?? a.item?.system?.identifier;
      return parent ? { kind: "subclass", type: "subclass", parent } : null;
    }
    if (kind === "ItemChoice" && config.allowDrops && config.type === "feat") {
      const { type, subtype } = config.restriction ?? {};
      // The class level for an invocation need not be the total character level.
      return { kind: "choice", type: "feat", category: type, subtype, level: flow.featureLevel };
    }
    if (kind === "AbilityScoreImprovement" && a.allowFeat && !a.isEpicBoon) {
      return { kind: "asi", type: "feat", category: "feat", level: a.actor.system.details.level };
    }
    return null;
  }

  static #matches(item, spec) {
    if (item?.type !== spec.type || !item.uuid || !item.system) return false;
    if (spec.kind === "subclass") return item.system.classIdentifier === spec.parent;
    const type = item.system.type;
    if (spec.category && type?.value !== spec.category) return false;
    if (spec.subtype && type?.subtype !== spec.subtype) return false;
    const minimum = item.system.prerequisites?.level ?? missingFeatLevel(item);
    return minimum == null || !Number.isFinite(spec.level) || Number(minimum) <= spec.level;
  }

  static async load(spec) {
    const browser = globalThis.dnd5e?.applications?.CompendiumBrowser;
    if (!browser?.fetch) throw new Error(t("CB.NativeAdvancementCandidates.DD5eCompendiumBrowserUnavailable"));
    // fetch merges every filter key into the projection. Never project a parent
    // alongside its children (system.type and system.type.value conflict in V14).
    const fields = spec.kind === "subclass" ? ["system.classIdentifier"]
      : ["system.type.value", "system.type.subtype", "system.prerequisites.level", "system.identifier"];
    const rows = await browser.fetch(CONFIG.Item.documentClass, {
      types: new Set([spec.type]), filters: [], index: true, indexFields: new Set(fields), sort: false
    });
    const uuids = [...new Set(rows.filter(row => this.#matches(row, spec)).map(row => row.uuid))];
    if (!uuids.length) return [];
    // Resolve only prefiltered documents, grouped by pack by D&D5e. Prerequisite
    // methods and canonical identifiers belong to the Item, not its index row.
    if (typeof dnd5e.utils?.bulkFromUuid === "function") {
      const docs = await dnd5e.utils.bulkFromUuid(uuids);
      return [...docs.values()].filter(Boolean);
    }
    const result = [];
    for (let i = 0; i < uuids.length; i += 12) {
      result.push(...await Promise.all(uuids.slice(i, i + 12).map(uuid => fromUuid(uuid))));
    }
    return result.filter(Boolean);
  }

  static eligible(item, flow, spec, settings, { showMessage = false } = {}) {
    if (!this.#matches(item, spec)) return false;
    const pack = ContentSourceService.packCollection(item);
    if (!pack || !ContentSourceService.isPackEnabled(game.packs.get(pack))) return false;
    if (spec.kind === "subclass") return true;
    const a = flow.advancement;
    if (NativeFeatChoiceGuard.isAbilityScoreImprovement(item)) return false;
    if (spec.kind === "asi" && !settings.enableFeats) return false;
    if (NativeFeatChoiceGuard.isEpicBoon(item) && (!settings.enableEpicBoons || !(spec.level >= 19))) return false;
    if (spec.kind === "choice" && a._validateItemType?.(item, { strict: false }) === false) return false;
    if (!NativeFeatChoiceGuard.isRepeatable(item)) {
      if (flow.selected?.has(item.uuid)) return false;
      if (item.system.type?.value === "feat" && NativeFeatChoiceGuard.findOwnedEquivalent(item, a.actor)) return false;
      // A mirror in another pack has a different UUID. Account for existing
      // choices of this same advancement, including previous class levels.
      if (spec.kind === "choice" && item.system.identifier) {
        for (const added of Object.values(a.value.added ?? {})) {
          for (const id of Object.keys(added)) {
            const owned = a.actor.items.get(id);
            if (owned?.system?.identifier === item.system.identifier
              && owned.system.type?.subtype === item.system.type?.subtype) return false;
          }
        }
      }
    }
    if (typeof item.system.validatePrerequisites === "function") {
      const results = item.system.validatePrerequisites({ actor: a.actor, level: spec.level });
      if (results?.values && [...results.values()].some(test => test.valid === false)) return false;
    }
    if (typeof item.system.assertPrerequisites === "function") {
      return item.system.assertPrerequisites(a.actor, { level: spec.level, showMessage }) === true;
    }
    return spec.kind === "choice"; // ASI's native browser requires explicit success.
  }
}
