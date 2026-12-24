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

  static maximumSpellLevel(progression, classLevel, actor = null) {
    const levels = this.availableSpellLevels(progression, classLevel, actor);
    return levels.length ? Math.max(...levels) : 0;
  }
}
