import { DASCompatibilityService } from "./das-compatibility-service.mjs";
import {
  MODULE_ID,
  RULES_ASSISTANCE_DEFINITIONS,
  defaultSettings
} from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Resolves the GM world-level master switch and the persisted per-rule choices.
 * Existing worlds that predate granular settings inherit every current rule as
 * enabled while preserving the previous master-switch state.
 */
export class RulesAssistanceSettingsService {
  static settings(candidate = null) {
    const stored = candidate ?? globalThis.game?.settings?.get?.(MODULE_ID, "settings") ?? {};
    const merge = globalThis.foundry?.utils?.mergeObject;
    const resolved = merge
      ? merge(defaultSettings(), stored, { inplace: false })
      : this.#deepMerge(defaultSettings(), stored);
    const old = stored.rulesAssistance?.rules ?? {};
    for (const key of ["hexDamageRider", "huntersMarkDamageRider"]) {
      if (!Object.hasOwn(old, key) && Object.hasOwn(old, "sourceTargetDamageRiders")) resolved.rulesAssistance.rules[key] = old.sourceTargetDamageRiders;
    }
    return resolved;
  }

  static masterEnabled(candidate = null) {
    return this.settings(candidate).assistWithDiceAutomation === true;
  }

  static configuredRuleEnabled(ruleIdOrKey, candidate = null) {
    const definition = this.definition(ruleIdOrKey);
    if (!definition) return false;
    const settings = this.settings(candidate);
    const raw = candidate ?? globalThis.game?.settings?.get?.(MODULE_ID, "settings") ?? {};
    // Preserve the original shared Hex/Hunter's Mark preference on upgrade.
    if (["hex", "hunters-mark"].includes(definition.ruleId)) {
      const rules = raw.rulesAssistance?.rules ?? {};
      return (rules[definition.key] ?? rules.sourceTargetDamageRiders ?? settings.rulesAssistance?.rules?.[definition.key]) !== false;
    }
    return settings.rulesAssistance?.rules?.[definition.key] !== false;
  }

  static ruleEnabled(ruleIdOrKey, candidate = null) {
    const definition = this.definition(ruleIdOrKey);
    if (!definition) return false;
    return (definition.independentOfMaster === true || this.masterEnabled(candidate))
      && this.configuredRuleEnabled(ruleIdOrKey, candidate)
      && !DASCompatibilityService.delegated(definition.ruleId);
  }

  static managedSummonFoldersEnabled(candidate = null) {
    const settings = this.settings(candidate);
    return !DASCompatibilityService.delegated("managed-summons") && settings.rulesAssistance?.managedSummons?.organizeFolders !== false;
  }

  static definition(ruleIdOrKey) {
    const value = String(ruleIdOrKey ?? "");
    return RULES_ASSISTANCE_DEFINITIONS.find(rule => rule.ruleId === value || rule.key === value) ?? null;
  }

  static rows(candidate = null) {
    const settings = this.settings(candidate);
    return RULES_ASSISTANCE_DEFINITIONS.filter(rule => !rule.requiresModule || globalThis.game?.modules?.get?.(rule.requiresModule)?.active).map(rule => ({
      ...rule,
      enabled: this.configuredRuleEnabled(rule.ruleId, candidate),
      delegated: DASCompatibilityService.delegated(rule.ruleId),
      partialDelegation: DASCompatibilityService.atLeast("full") && ["contextual-roll-modifiers", "temporary-transformation-actor-cleanup"].includes(rule.ruleId)
    }));
  }

  static summary(candidate = null) {
    const rows = this.rows(candidate);
    return {
      masterEnabled: this.masterEnabled(candidate),
      enabledCount: rows.filter(rule => rule.enabled && !rule.delegated).length,
      delegatedCount: rows.filter(rule => rule.delegated).length,
      das: DASCompatibilityService.state(),
      totalCount: rows.length,
      rows
    };
  }

  static summaryText({ enabledCount, totalCount, delegatedCount }) {
    return t("CB.RulesAssistanceSettings.OfAssistanceRulesEnabledInCB", { enabledCount, totalCount, delegatedCount });
  }

  static #deepMerge(base, other) {
    if (Array.isArray(base) || Array.isArray(other)) return structuredClone(other ?? base);
    const output = { ...(base ?? {}) };
    for (const [key, value] of Object.entries(other ?? {})) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        output[key] = this.#deepMerge(output[key] ?? {}, value);
      } else output[key] = value;
    }
    return output;
  }
}
