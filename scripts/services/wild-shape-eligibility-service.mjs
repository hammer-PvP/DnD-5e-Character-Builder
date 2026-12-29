import { wildShapeScales } from "../utils/advancement-utils.mjs";
import { t } from "../utils/i18n.mjs";

/** One source-driven rule set for learning, replacing and using known forms.
 * Learning considers all acquired, resource-linked Wild Shape activities;
 * using a particular activity retains that activity's own native restrictions. */
export class WildShapeEligibilityService {
  static number(value) {
    if (value === null || value === undefined || value === "") return null;
    const fraction = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(value));
    const result = fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(value);
    return Number.isFinite(result) && result >= 0 ? result : null;
  }

  static feature(actor) {
    return actor?.items?.find(item => item.type === "feat" && item.system?.identifier === "wild-shape");
  }

  static #subclass(actor, cls) {
    return actor?.items?.find(item => item.type === "subclass" && item.system?.classIdentifier === cls?.system?.identifier);
  }

  static #activities(item) {
    const raw = item?.toObject?.().system?.activities ?? item?.system?.activities ?? {};
    return Object.values(raw).filter(activity => activity.type === "transform" && activity.transform?.preset === "wildshape" && activity.transform?.mode === "cr");
  }

  static #linked(item, activity, feature, subclass) {
    if (item === feature || item.id === feature.id) return true;
    if (!subclass) return false;
    const origin = String(item.getFlag?.("dnd5e", "advancementOrigin") ?? item.flags?.dnd5e?.advancementOrigin ?? "");
    const root = String(item.getFlag?.("dnd5e", "advancementRoot") ?? item.flags?.dnd5e?.advancementRoot ?? "");
    const records = subclass.toObject?.().system?.advancement ?? subclass.system?.advancement ?? {};
    const uuid = item.getFlag?.("dnd5e", "sourceId") ?? item.flags?.dnd5e?.sourceId ?? item._stats?.compendiumSource;
    const granted = [origin, root].some(link => link.split(".")[0] === subclass.id)
      || (uuid && Object.values(records).some(row => row.type === "ItemGrant" && row.configuration?.items?.some(entry => entry.uuid === uuid)));
    if (!granted) return false;
    return (activity.consumption?.targets ?? []).some(row => row.type === "itemUses"
      && [feature.id, `feat:${feature.system.identifier}`, feature.name].includes(row.target));
  }

  static isTrackedActivity(activity) {
    const actor = activity?.actor ?? activity?.item?.actor;
    const feature = this.feature(actor);
    const cls = actor?.items?.find(item => item.type === "class" && item.system?.identifier === "druid");
    if (!feature || !cls || activity.transform?.preset !== "wildshape" || activity.transform?.mode !== "cr") return false;
    const raw = activity.toObject?.() ?? activity;
    return wildShapeScales(feature, cls, Number(cls.system.levels)).tracked
      && this.#linked(activity.item, raw, feature, this.#subclass(actor, cls));
  }

  /** Optional native-only UX handoff. The source feature owns the activity,
   * usage costs, transform settings and profiles; no profile is inflated. */
  static upgradedActivity(activity, usage = {}) {
    // Do not compete with DAS at ANY tier, including paused automation.
    if (globalThis.game?.modules?.get?.("dnd5e-combat")?.active) return null;
    // Respect explicit automation/configured usage and do not reroute a
    // re-entry after a caller has chosen an activity-specific profile.
    if (usage?.transform || usage?.consume != null || usage?.consumption) return null;
    if (!this.isTrackedActivity(activity) || !activity.item?.isOwner) return null;
    const actor=activity.actor ?? activity.item.actor, feature=this.feature(actor);
    if (activity.item.id!==feature?.id || !activity.canUse) return null;
    const cls=actor.items.find(item=>item.type==="class" && item.system?.identifier==="druid");
    const subclass=this.#subclass(actor,cls);
    if (!subclass) return null;
    const candidates=[];
    for (const owner of actor.items) {
      if (owner.type!=="feat" || owner.system?.identifier!=="circle-forms" || !owner.isOwner) continue;
      for (const raw of this.#activities(owner)) {
        if (!this.#linked(owner,raw,feature,subclass)) continue;
        const live=owner.system?.activities?.get?.(raw._id);
        if (!live?.canUse || typeof live.use!=="function" || !live.availableProfiles?.length) continue;
        const limits=this.resolve(actor,cls,Number(cls.system.levels),{activity:live});
        if (limits.profiles?.length && limits.maxCr!==null) candidates.push(live);
      }
    }
    // An ambiguous or incomplete character keeps the authored base activity.
    return candidates.length===1 ? candidates[0] : null;
  }

  static #scale(subclass, level) {
    const records = subclass?.toObject?.().system?.advancement ?? subclass?.system?.advancement ?? {};
    const row = Object.values(records).find(row => row.type === "ScaleValue" && row.configuration?.identifier === "wild-shape-cr");
    return this.number(Object.entries(row?.configuration?.scale ?? {}).filter(([key]) => Number(key) <= level)
      .sort(([a], [b]) => Number(a) - Number(b)).at(-1)?.[1]?.value);
  }

  static resolve(actor, cls, level, { activity = null, profileId = null } = {}) {
    const feature = this.feature(actor);
    const scales = wildShapeScales(feature, cls, level);
    const baseCr = this.number(scales.cr);
    if (!feature || !scales.tracked || baseCr === null) return { ...scales, maxCr: baseCr, flyAllowed: false, profiles: [] };
    const subclass = this.#subclass(actor, cls);
    const subclassCr = this.#scale(subclass, level);
    const profiles = [];
    let foundProfiles = false;
    let linkedSubclassProfiles = false;
    for (const owner of actor.items) {
      if (owner.type !== "feat") continue;
      for (const raw of this.#activities(owner)) {
        if (!this.#linked(owner, raw, feature, subclass)) continue;
        if (activity && (owner.id !== activity.item.id || raw._id !== (activity.id ?? activity._id))) continue;
        const entries = Array.from(raw.profiles ?? []);
        if (!entries.length) continue;
        foundProfiles = true;
        if (owner.id !== feature.id) linkedSubclassProfiles = true;
        // These are acquired features. Native visibility/profile level bounds
        // use the class identifier (Druid for the supplied modern sources).
        const visibility = raw.visibility?.level ?? {};
        const native = owner.system?.activities?.get?.(raw._id);
        const visibilityClass = raw.visibility?.identifier;
        const relevantLevel = Number(visibilityClass === cls.system.identifier ? level : native?.relevantLevel
          ?? (visibilityClass ? actor.items.find(item => item.type === "class" && item.system?.identifier === visibilityClass)?.system?.levels ?? 0
            : [...actor.items].filter(item => item.type === "class").reduce((sum, item) => sum + Number(item.id === cls.id ? level : item.system?.levels ?? 0), 0)));
        const applies = bounds => (bounds?.min == null || relevantLevel >= Number(bounds.min)) && (bounds?.max == null || relevantLevel <= Number(bounds.max));
        if (!applies(visibility)) continue;
        for (const profile of entries) {
          if (!applies(profile.level) || (profileId && profileId !== profile._id)) continue;
          const formula = String(profile.cr ?? "");
          let cr = this.number(formula);
          if (cr === null && formula) {
            const data = native?.getRollData?.({ deterministic: true }) ?? actor.getRollData?.({ deterministic: true }) ?? {};
            const rollData = { ...data, classes: { ...data.classes, [cls.system.identifier]: { ...data.classes?.[cls.system.identifier], levels: level } }, subclasses: { ...data.subclasses } };
            if (subclass) rollData.subclasses[subclass.system.identifier] = { ...rollData.subclasses[subclass.system.identifier], levels: level };
            const simplify = globalThis.dnd5e?.utils?.simplifyBonus;
            if (typeof simplify !== "function") throw new Error(t("CB.WildShapeEligibility.TheNativeCRFormulaEvaluatorIs"));
            if (globalThis.Roll && !new Roll(formula, rollData).isDeterministic) throw new Error(t("CB.WildShapeEligibility.NonDeterministicWildShapeCRFormula", { ownerName: owner.name }));
            cr = this.number(simplify(formula, rollData, { strict: true }));
          }
          if (cr === null && !formula) cr = subclassCr ?? baseCr; // Known forms still have a finite entitlement.
          if (cr === null) throw new Error(t("CB.WildShapeEligibility.InvalidWildShapeCRFormulaOn", { ownerName: owner.name }));
          // Explicit subclass CR ScaleValue defines the known-form ceiling. In
          // imported sources an activity can use an unrounded formula instead.
          if (subclassCr !== null) cr = Math.min(cr, Math.max(baseCr, subclassCr));
          profiles.push({ maxCr: cr, types: Array.from(profile.types ?? []), sizes: Array.from(profile.sizes ?? []), excludedMovement: Array.from(profile.movement ?? []), uuid: profile.uuid ?? null, ownerId: owner.id });
        }
      }
    }
    // Legacy sources have no structured transform profiles. Keep the prior
    // tracked-forms fallback without creating native Activities or rules.
    if (!foundProfiles) profiles.push({ maxCr: subclassCr ?? baseCr, types: ["beast"], sizes: [], excludedMovement: level >= 8 ? [] : ["fly"], ownerId: feature.id });
    // A subclass may provide only a CR ScaleValue. Extend the learning pool
    // without rewriting the activity's own runtime constraints.
    if (!activity && subclassCr !== null && !linkedSubclassProfiles) {
      for (const profile of profiles.slice()) if (profile.ownerId === feature.id && subclassCr > profile.maxCr) profiles.push({ ...profile, maxCr: subclassCr });
    }
    const maxCr = profiles.length ? Math.max(...profiles.map(row => row.maxCr)) : null;
    return { ...scales, maxCr, cr: maxCr, profiles, flyAllowed: profiles.some(row => !row.excludedMovement.includes("fly")) };
  }

  static eligible(document, limits) {
    if (!document || document.type !== "npc") return false;
    const get = globalThis.foundry?.utils?.getProperty ?? ((obj, path) => path.split(".").reduce((value, key) => value?.[key], obj));
    const type = String(get(document, "system.details.type.value") ?? get(document, "system.details.type") ?? "").toLowerCase();
    const cr = this.number(get(document, "system.details.cr"));
    if (type !== "beast" || cr === null) return false;
    const size = get(document, "system.traits.size");
    const hasMovement = mode => Number(get(document, `system.attributes.movement.speeds.${mode}`) ?? get(document, `system.attributes.movement.${mode}`) ?? 0) > 0;
    return (limits.profiles ?? [{ maxCr: limits.maxCr, types: ["beast"], sizes: [], excludedMovement: limits.flyAllowed ? [] : ["fly"] }]).some(profile =>
      cr <= profile.maxCr && (!profile.types.length || profile.types.includes(type))
      && (!profile.sizes.length || profile.sizes.includes(size))
      && !profile.excludedMovement.some(hasMovement));
  }
}
