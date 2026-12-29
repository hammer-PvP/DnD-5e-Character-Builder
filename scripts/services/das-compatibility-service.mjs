import { t } from "../utils/i18n.mjs";
/** Runtime interoperability based on the DAS automation tier and ownership policy.
 * The installed version is informational only, never a delegation gate.
 * Do not change DAS settings or the GM's persisted CB preferences.
 */
const DAS_ID = "dnd5e-combat";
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
    let level = null, theater = false, operational = false;
    if (enabled) try {
      const api = module.api;
      level = api?.level?.() ?? null;
      theater = api?.theater?.active?.() === true;
      operational = api?.active === true && !api.reason && !theater && LEVELS.includes(level);
    } catch { level = null; operational = false; }
    const version = module?.version ?? "unknown";
    const prefix = `DAS ${version}`;
    const label = !installed ? t("CB.DasCompatibility.DASNotInstalled") : !enabled ? t("CB.DasCompatibility.Inactive", { prefix })
      : theater ? t("CB.DasCompatibility.TheatreOfTheMindAutomationPaused", { prefix }) : !operational ? t("CB.DasCompatibility.EngineInactive", { prefix })
        : t("CB.DasCompatibility.Automation", { prefix, level: level[0].toUpperCase(), level2: level.slice(1) });
    const versionNotice = enabled ? t("CB.DasCompatibility.IntegrationFollowsTheActiveAutomationSettings") : "";
    return { installed, enabled, operational, version, level, label, versionNotice };
  }
  static setting(key) {
    if (!globalThis.game?.modules?.get?.(DAS_ID)?.active) return undefined;
    try { return globalThis.game?.settings?.get?.(DAS_ID, key); } catch { return undefined; }
  }
  static atLeast(level) {
    const s = this.state();
    return s.operational && LEVELS.includes(level) && LEVELS.indexOf(s.level) >= LEVELS.indexOf(level);
  }
  static delegated(ruleId) {
    // Portent is an automatic DAS Long Rest feature, independent of the combat automation tier.
    if (ruleId === "portent-long-rest") return this.state().enabled;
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
  // Reading raw persisted flags also identifies an existing temporary DAS Actor
  // after DAS is disabled, without invoking Foundry's inactive-package flag API.
  static isWildShapeActor(actor) {
    return Boolean(actor?.flags?.[DAS_ID]?.wildShape ?? actor?._source?.flags?.[DAS_ID]?.wildShape);
  }
  static nativeOnlyUseOptions() {
    return this.state().operational ? { [DAS_ID]: { vanilla: true } } : {};
  }
  static wildShapeDelegated(actor) {
    if (!this.atLeast("full")) return false;
    const options = actor?.getFlag?.("dnd5e", "transformOptions");
    return this.isWildShapeActor(actor) || String(options?.preset ?? "").toLowerCase() === "wildshape";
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
      await DialogV2.wait({ window: { title: t("CB.DasCompatibility.WeaponMasteryCompatibility"), modal: true },
        content: `<p>${t("CB.DasCompatibility.PleaseDisableTheFollowingDASSetting")}</p><p><strong>${t("CB.DasCompatibility.DASCoreSettingsCombatWeaponsWeapon")}</strong></p><p>${t("CB.DasCompatibility.CharacterBuilderManagesWeaponMasterySelection")}</p>`,
        buttons: [{ action: "acknowledge", label: "OK", default: true }], rejectClose: false });
    } finally { this.#warningOpen = false; }
    return true;
  }
}
