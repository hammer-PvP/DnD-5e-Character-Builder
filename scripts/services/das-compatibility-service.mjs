/** Runtime interoperability based on the DAS automation tier and ownership policy.
 * Source-reviewed versions are diagnostic only, never a delegation gate.
 * Do not change DAS settings or the GM's persisted CB preferences.
 */
const DAS_ID = "dnd5e-combat";
const SOURCE_REVIEWED_VERSIONS = ["0.302.0", "0.303.0"];
const LEVELS = ["essentials", "assisted", "full"];
const FULL_RULES = new Set([
  "great-weapon-fighting", "thrown-weapon-fighting", "cleric-potent-spellcasting",
  "druid-potent-spellcasting", "empowered-evocation", "bardic-inspiration-post-failure",
  "cutting-words-reaction", "lay-on-hands-remove-poison", "hex", "hunters-mark",
  "weapon-mastery-chat-assistance", "mage-armor-effect-application", "require-ammunition",
  "druid-wild-shape-restore-lifecycle", "managed-summons", "ranger-primal-companion", "paladin-find-steed"
]);

export class DASCompatibilityService {
  static state() {
    const module = globalThis.game?.modules?.get?.(DAS_ID);
    const installed = Boolean(module);
    const enabled = module?.active === true;
    const api = enabled ? module.api : null;
    let level = null, theater = false;
    try { level = api?.level?.() ?? null; theater = api?.theater?.active?.() === true; } catch { level = null; }
    const operational = api?.active === true && !api.reason && !theater && LEVELS.includes(level);
    const version = module?.version ?? "unknown";
    const sourceReviewed = SOURCE_REVIEWED_VERSIONS.includes(version);
    const prefix = `DAS ${version}`;
    const label = !installed ? "DAS not installed" : !enabled ? `${prefix} — inactive`
      : theater ? `${prefix} — Theatre of the Mind (automation paused)` : !operational ? `${prefix} — engine inactive`
        : `${prefix} — ${level[0].toUpperCase()}${level.slice(1)} Automation`;
    const versionNotice = enabled && !sourceReviewed
      ? `DAS version not yet reviewed (reference: ${SOURCE_REVIEWED_VERSIONS.join(", ")}). Integration follows the active automation settings; unexpected behavior may occur.`
      : enabled ? "DAS source reviewed; live interoperability QA is pending." : "";
    return { installed, enabled, operational, version, sourceReviewed, level, label, versionNotice };
  }
  static setting(key) {
    try { return globalThis.game?.settings?.get?.(DAS_ID, key); } catch { return undefined; }
  }
  static atLeast(level) {
    const s = this.state();
    return s.operational && LEVELS.includes(level) && LEVELS.indexOf(s.level) >= LEVELS.indexOf(level);
  }
  static delegated(ruleId) {
    if (FULL_RULES.has(ruleId)) return this.atLeast("full");
    if (ruleId === "concentration-effect-lifecycle") return this.atLeast("assisted");
    // DAS accepts native bonus-action potion activities only. Custom/legacy
    // potions must retain CB support; use the item-scoped predicate below.
    return false;
  }
  static summonDelegated(activity) {
    return this.atLeast("full") && activity?.type === "summon";
  }
  static contextualDelegated(adapterId) { return this.atLeast("full") && adapterId === "phb2024-blade-ward"; }
  static potionDelegated(activity) {
    return this.atLeast("assisted") && this.setting("potionHealing") === true
      && activity?.type === "heal" && activity.item?.type === "consumable"
      && activity.item.system?.type?.value === "potion" && activity.activation?.type === "bonus";
  }
  static wildShapeDelegated(actor) {
    if (!this.atLeast("full")) return false;
    const options = actor?.getFlag?.("dnd5e", "transformOptions");
    return Boolean(actor?.getFlag?.(DAS_ID, "wildShape")) || String(options?.preset ?? "").toLowerCase() === "wildshape";
  }
  static masteryConflict() {
    return this.atLeast("assisted") && this.setting("masteryRules") === true;
  }
  static #warningOpen = false;
  static async warnMasteryConflict() {
    if (!globalThis.game?.user?.isGM || !this.masteryConflict() || this.#warningOpen) return false;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait) return false;
    this.#warningOpen = true;
    try {
      await DialogV2.wait({ window: { title: "Weapon Mastery Compatibility", modal: true },
        content: '<p>Please disable the following DAS setting to avoid conflicting Weapon Mastery management:</p><p><strong>DAS Core Settings → Combat → Weapons → Weapon Mastery: number and changes</strong></p><p>Character Builder manages Weapon Mastery selection. DAS Full manages combat execution.</p>',
        buttons: [{ action: "acknowledge", label: "OK", default: true }], rejectClose: false });
    } finally { this.#warningOpen = false; }
    return true;
  }
}
