import { MODULE_ID } from "../constants.mjs";
import { independentSource, isCastCopy } from "../utils/spell-source.mjs";

/**
 * Class-local access for additional, D&D5e-registered spellcasting progressions.
 * No third-party/module/class identifiers are hard-coded here. The registered
 * SpellcastingModel, not artificial slot counts, is authoritative for a
 * non-slot progression. Legacy PHB progressions continue through their
 * long-tested class formulas in the calling services.
 */
export class AdditionalNativeSpellProgressionService {
  static #legacy = new Set(["full", "half", "third", "pact"]);

  static registration(progression) {
    const key = String(progression ?? "").trim().toLowerCase();
    if (!key || key === "none" || this.#legacy.has(key)) return null;
    const config = globalThis.CONFIG?.DND5E;
    const entry = config?.spellProgression?.[key];
    const method = entry?.type ? config?.spellcasting?.[entry.type] : null;
    return method ? { key, entry, method, methodKey: entry.type } : null;
  }

  static isAdditionalRegistered(progression) {
    return Boolean(this.registration(progression));
  }

  /** Resolve persisted Spell.system.method without changing PHB behavior. */
  static spellMethod(progression) {
    const key = String(progression ?? "").trim().toLowerCase();
    if (key === "pact") return "pact";
    return this.registration(key)?.methodKey ?? "spell";
  }

  /**
   * A non-standard full-list class must advertise native preparation and an
   * explicit numerical preparation formula. No access model is inferred from
   * its name, module, or whether it happens to use spell slots.
   */
  static hasPreparedClassList(cls) {
    const registration = this.registration(cls?.system?.spellcasting?.progression);
    if (!registration || registration.method?.prepares !== true) return false;
    const formula = String(cls?.system?.spellcasting?.preparation?.formula ?? "").trim();
    return Boolean(formula);
  }

  /**
   * Return exact class-local spell levels. For non-slot methods use the public
   * SpellcastingModel#getAvailableLevels(actor), which may return noncontiguous
   * tiers. The actor passed here must represent the class level being queried:
   * source Actor before Level Up, Draft Actor after native progression.
   */
  static availableSpellLevels(progression, classLevel, actor = null) {
    const level = Math.trunc(Number(classLevel));
    const registered = this.registration(progression);
    if (!Number.isFinite(level) || level <= 0 || !registered) return [];
    const { key, entry, method } = registered;

    if (method.slots === false) {
      if (!actor || typeof method.getAvailableLevels !== "function") {
        throw new Error(`Registered non-slot spell progression '${key}' lacks an Actor or native getAvailableLevels().`);
      }
      const levels = method.getAvailableLevels(actor);
      if (!Array.isArray(levels)) throw new Error(`Native spell progression '${key}' returned an invalid spell-level list.`);
      return [...new Set(levels.map(Number))].filter(tier => Number.isInteger(tier) && tier >= 1 && tier <= 9)
        .sort((a, b) => a - b);
    }

    const definition = method?.progression?.[key] ?? entry;
    const divisor = Number(definition?.divisor ?? 1);
    if (typeof method.calculateSlots !== "function" || !Number.isFinite(divisor) || divisor <= 0) {
      throw new Error(`Invalid native D&D5e spell progression '${key}': missing slot calculation or divisor.`);
    }
    const effectiveLevel = (definition.roundUp ? Math.ceil : Math.floor)(level / divisor);
    if (effectiveLevel <= 0) return [];
    const slots = method.calculateSlots(effectiveLevel) ?? {};
    return Object.entries(slots)
      .filter(([tier, amount]) => Number.isInteger(Number(tier)) && Number(tier) >= 1
        && Number(tier) <= 9 && Number(amount) > 0)
      .map(([tier]) => Number(tier)).sort((a, b) => a - b);
  }

  /**
   * The one casting resource of a character whose classes have no spell slots, or null.
   * A character with any slot progression pays for these spells with the slots.
   */
  static #soleResource(actor, casters) {
    const registrations = casters.map(item => this.registration(item.system.spellcasting.progression));
    const [first] = registrations;
    if (!first || registrations.some(row => row?.method?.slots !== false || row.methodKey !== first.methodKey)) return null;
    if (typeof first.method.getAvailableLevels !== "function") return null;
    const levels = casters.flatMap((item, index) => this.availableSpellLevels(registrations[index].key,
      item.system.levels ?? actor.items.find(row => row.type === "class" && row.system?.identifier === item.system.classIdentifier)?.system.levels, actor));
    return { methodKey: first.methodKey, levels: new Set(levels) };
  }

  /**
   * LIMITATION (books and D&D5e): a species, background or feat grants its spells for spell slots,
   * whatever the class uses. With a class that has a resource instead of slots, nothing can pay for them.
   * The commit moves them to that resource, on `itemData` only. It cannot happen when the spell is
   * granted: D&D5e adds the free casting only for a method with slots, and the species comes before the class.
   * A spell above the levels that the resource reaches keeps its method, or it would cost nothing.
   */
  static assignGrantedSpells(actor, itemData) {
    const casters = actor.items.filter(item => ["class", "subclass"].includes(item.type)
      && !["", "none"].includes(String(item.system?.spellcasting?.progression ?? "").trim()));
    const resource = this.#soleResource(actor, casters);
    const slots = method => Boolean(globalThis.CONFIG?.DND5E?.spellcasting?.[method]?.slots);
    const hasSlots = casters.some(item => slots(this.spellMethod(item.system.spellcasting.progression)));
    const resources = new Set(casters.map(item => this.registration(item.system.spellcasting.progression))
      .filter(row => row?.method.slots === false).map(row => row.methodKey));
    for (const row of itemData) {
      if (row.type !== "spell" || !(Number(row.system?.level) > 0)) continue;
      const flags = row.flags?.[MODULE_ID] ?? {};
      if (flags.slotMethod && hasSlots) {
        // A slot class came later. The spell returns to what its source gave.
        row.system.method = flags.slotMethod;
        flags.slotMethod = null;
        this.#slotScaling(row, true);
        continue;
      }
      if (resources.has(row.system.method)) this.#slotScaling(row, false);
      const item = actor.items.get(row._id);
      if (!resource?.levels.has(Number(row.system.level)) || !slots(row.system.method) || !item
        || isCastCopy(item) || !independentSource(item, actor)) continue;
      row.flags ??= {};
      row.flags[MODULE_ID] = { ...flags, slotMethod: row.system.method };
      row.system.method = resource.methodKey;
      this.#slotScaling(row, false);
    }
  }

  /**
   * LIMITATION (D&D5e 6.1): an activity with "Allow Scaling" asks for a spell slot, also when the method
   * of the spell has none, and then nothing can cast it. Some books turn it on for a few spells. The
   * module of the resource scales the damage by itself. `scalingOff` keeps what this changed.
   */
  static #slotScaling(row, allowed) {
    const activities = row.system.activities ?? {};
    const own = row.flags?.[MODULE_ID]?.scalingOff ?? [];
    const ids = allowed ? own.filter(id => activities[id]) : Object.keys(activities).filter(id => activities[id].consumption?.scaling?.allowed);
    if (!ids.length) return;
    for (const id of ids) {
      activities[id].consumption ??= {};
      activities[id].consumption.scaling = { ...activities[id].consumption.scaling, allowed };
    }
    row.flags ??= {};
    row.flags[MODULE_ID] = { ...row.flags[MODULE_ID], scalingOff: allowed ? [] : [...new Set([...own, ...ids])] };
  }

  static maximumSpellLevel(progression, classLevel, actor = null) {
    const levels = this.availableSpellLevels(progression, classLevel, actor);
    return levels.length ? Math.max(...levels) : 0;
  }
}
