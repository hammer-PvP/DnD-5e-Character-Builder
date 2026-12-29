import { MODULE_ID, CUSTOM_ARRAY_SLOT_COUNT, SUGGESTED_CUSTOM_ARRAY, normalizeCustomBackgroundGold, RULES_MODES, defaultSettings } from "../constants.mjs";
import { SplashTutorialService } from "../services/splash-tutorial-service.mjs";
import { ContentSourceService } from "../services/content-source-service.mjs";
import { RulesCompatibilityService } from "../services/rules-compatibility-service.mjs";
import { SourceRegistry } from "../services/source-registry.mjs";
import { SpellcastingRulesService } from "../services/spellcasting-rules-service.mjs";
import { SettingsResetService } from "../services/settings-reset-service.mjs";
import { ContentSourcesApp } from "./content-sources-app.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { RulesAssistanceService } from "../services/rules-assistance-service.mjs";
import { RulesAssistanceSettingsService } from "../services/rules-assistance-settings-service.mjs";
import { RulesAssistanceConfigApp } from "./rules-assistance-config-app.mjs";
import { PlayerSheetIntegrityService } from "../services/player-sheet-integrity-service.mjs";
import { PlayerSheetIntegritySettingsService } from "../services/player-sheet-integrity-settings-service.mjs";
import { PlayerSheetIntegrityConfigApp } from "./player-sheet-integrity-config-app.mjs";
import { RestAccessService } from "../services/rest-access-service.mjs";
import { LevelUpReadySoundService } from "../services/level-up-ready-sound-service.mjs";
import { t, tn } from "../utils/i18n.mjs";
import { bindIconPickers, refreshIconPickers } from "../utils/icon-picker.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class CharacterBuilderSettingsApp extends HandlebarsApplicationMixin(ApplicationV2) {
  _settingsScrollTop = 0;

  static DEFAULT_OPTIONS = {
    id: "character-builder-settings",
    classes: ["dnd5e-character-builder", "character-builder", "settings-app"],
    tag: "form",
    position: { width: 900, height: 820 },
    window: { title: "CB.Settings.CharacterBuilderSettings", resizable: true }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/settings.hbs` }
  };

  async _prepareContext() {
    const storedSettings = game.settings.get(MODULE_ID, "settings") ?? {};
    const settings = foundry.utils.mergeObject(defaultSettings(), storedSettings, {
      inplace: false
    });
    const legacyRollSets = Number(storedSettings.rollSets ?? settings.rollSets ?? 2);
    const configuredRollMode = String(storedSettings.rollAbilityScores?.mode ?? "");
    const rollMode = ["single", "limited", "unlimited"].includes(configuredRollMode)
      ? configuredRollMode
      : legacyRollSets === 0 ? "unlimited" : legacyRollSets === 1 ? "single" : "limited";
    const rollLimit = rollMode === "single" ? 1 : Math.max(1, Math.trunc(Number(
      settings.rollAbilityScores?.limit ?? (legacyRollSets > 0 ? legacyRollSets : 2)
    ) || 2));
    settings.rollAbilityScores = { mode: rollMode, limit: rollLimit };
    settings.customArray = Array.from({ length: CUSTOM_ARRAY_SLOT_COUNT }, (_, index) => {
      const value = Number(settings.customArray?.[index] ?? [15, 14, 13, 12, 10, 8][index]);
      return Number.isInteger(value) ? Math.min(20, Math.max(1, value)) : [15, 14, 13, 12, 10, 8][index];
    });
    settings.customBackgroundGold = normalizeCustomBackgroundGold(settings.customBackgroundGold);
    const enabledSources = ContentSourceService.orderedSources(settings);
    const rulesAssistanceSummary = RulesAssistanceSettingsService.summary(settings);
    const playerSheetIntegritySummary = PlayerSheetIntegritySettingsService.summary(settings);
    return {
      isGM: game.user.isGM,
      tutorialSuppressed: SplashTutorialService.isSuppressed(),
      settings,
      spellcastingRules: game.user.isGM ? await this.#spellcastingRules(settings) : [],
      longRestHours: settings.restManagement.longMinutes / 60,
      rulesModes: Object.values(RULES_MODES).map(mode => ({
        ...mode,
        selected: settings.rulesMode === mode.id
      })),
      enabledSourceCount: enabledSources.length,
      availableSourceCount: enabledSources.length,
      rulesAssistanceEnabledCount: rulesAssistanceSummary.enabledCount,
      rulesAssistanceRuleCount: rulesAssistanceSummary.totalCount,
      rulesAssistanceDelegatedCount: rulesAssistanceSummary.delegatedCount,
      playerSheetIntegrityEnabledCount: playerSheetIntegritySummary.enabledCount,
      playerSheetIntegrityRuleCount: playerSheetIntegritySummary.totalCount,
      unpreparedSpellUsageLabel: playerSheetIntegritySummary.unpreparedSpellUsageLabel,
      unpreparedSpellUsageOptions: PlayerSheetIntegritySettingsService.unpreparedSpellUsageOptions(settings),
      enabledSourceLabels: enabledSources
        .sort((a, b) => Number(a.priority) - Number(b.priority))
        .slice(0, 4)
        .map(row => row.label ?? row.id)
        .join(" → ")
    };
  }

  /** One row per caster class of the enabled sources. Unreadable sources only hide the list. */
  async #spellcastingRules(settings) {
    try {
      const registry = await new SourceRegistry().load();
      return SpellcastingRulesService.settingRows(registry.optionsByType("class").flatMap(group => group.items), settings.spellcastingRules);
    } catch (error) {
      console.warn(`${MODULE_ID} | The caster classes could not be listed.`, error);
      return [];
    }
  }

  _onRender() {
    bindIconPickers(this.element);
    const root = this.element;
    const body = root.querySelector(".cb-settings-body");
    if (body) {
      body.scrollTop = this._settingsScrollTop;
      body.addEventListener("scroll", () => {
        this._settingsScrollTop = body.scrollTop;
      }, { passive: true });
    }
    root.querySelector('[data-action="cancel"]')?.addEventListener("click", event => {
      event.preventDefault();
      this.close();
    });
    root.querySelector('[data-action="save"]')?.addEventListener("click", event => this.#save(event));
    root.querySelector('[data-action="open-tutorial"]')?.addEventListener("click", event => {
      event.preventDefault();
      SplashTutorialService.openNow({ parentApp: this });
    });
    root.querySelector('[data-action="force-tutorial"]')?.addEventListener("click", event => this.#forceTutorial(event));
    root.querySelector('[data-action="configure-sources"]')?.addEventListener("click", event => {
      event.preventDefault();
      try {
        const NativeMenu = ContentSourceService.nativeMenu();
        const app = new NativeMenu();
        // Native settings are saved immediately by D&D5e. Wrap the close hook
        // only to refresh the displayed summary, without saving our form.
        app.addEventListener("close", async () => {
          let enabled;
          try { enabled = await ContentSourceService.synchronizeWorldSettings(); }
          catch (error) { ui.notifications.error(error.message); return; }
          // Update just the source summary; preserve unsaved Settings inputs.
          const summary = this.element?.querySelector('[data-source-summary]');
          const labels = this.element?.querySelector('[data-source-priority-labels]');
          if (summary) summary.textContent = t("CB.Settings.EnabledContentSources2", { enabledCount: enabled.length });
          if (labels) labels.textContent = enabled.length ? t("CB.Settings.Priority2", { enabled: enabled.slice(0, 4).map(row => row.label).join(" → ") }) : t("CB.Common.NoInstalledSourceIsCurrentlyEnabled");
        }, { once: true });
        ModalStackService.renderChild(this, app, { force: true }, { label: t("CB.Settings.ContentSources") });
      } catch (error) {
        ui.notifications.error(error.message);
      }
    });
    root.querySelector('[data-action="configure-source-priority"]')?.addEventListener("click", event => {
      event.preventDefault();
      const sourcesApp = new ContentSourcesApp(this);
      ModalStackService.renderChild(this, sourcesApp, { force: true }, {
        label: t("CB.Common.SourcePriority"),
        message: t("CB.Settings.CompleteOrCloseSourcePriorityTo")
      });
    });
    root.querySelector('[data-action="restore-defaults"]')?.addEventListener("click", event => this.#restoreDefaults(event));
    root.querySelector('[data-action="configure-assistance-rules"]')?.addEventListener("click", event => {
      event.preventDefault();
      const assistanceApp = new RulesAssistanceConfigApp(this);
      assistanceApp.render({ force: true });
    });
    root.querySelector('[data-action="configure-sheet-integrity"]')?.addEventListener("click", event => {
      event.preventDefault();
      const integrityApp = new PlayerSheetIntegrityConfigApp(this);
      ModalStackService.renderChild(this, integrityApp, { force: true }, {
        label: t("CB.Common.ConfigureSheetIntegrity"),
        message: t("CB.Settings.SaveOrCloseConfigureSheetIntegrity")
      });
    });
    root.querySelectorAll('[name^="hpMethod."]').forEach(input => {
      input.addEventListener("change", () => this.#refreshHpDefaults());
    });
    root.querySelector('[name="allowMulticlassing"]')?.addEventListener("change", () => this.#refreshMulticlassRequirements());
    root.querySelector('[name="requireArcanaCheckForSpellScrollScribing"]')?.addEventListener("change", () => this.#refreshScribeSettings());
    root.querySelector('[name="customArray"]')?.addEventListener("change", () => this.#refreshCustomArraySettings());
    root.querySelector('[data-action="apply-suggested-array"]')?.addEventListener("click", event => {
      event.preventDefault();
      if (!game.user.isGM || !root.querySelector('[name="customArray"]')?.checked) return;
      SUGGESTED_CUSTOM_ARRAY.forEach((score, index) => {
        const input = root.querySelector(`[name="customArray.${index}"]`);
        if (input) input.value = String(score);
      });
    });
    root.querySelector('[name="rollMode"]')?.addEventListener("change", () => this.#refreshRollSettings());
    for (const name of ["enableEpicBoons", "enableGrantEpicBoons"]) {
      root.querySelector(`[name="${name}"]`)?.addEventListener("change", () => this.#refreshEpicBoonSettings());
    }
    root.querySelector('[name="halfLongRestRecoveryOnShortRest"]')?.addEventListener("change", () => this.#refreshShortRestHomebrewSettings());
    root.querySelector('[data-action="browse-level-up-sound"]')?.addEventListener("click", event => this.#browseLevelUpSound(event));
    root.querySelector('[data-action="test-level-up-sound"]')?.addEventListener("click", event => this.#testLevelUpSound(event));
    root.querySelector('[name="levelUpReadySound"]')?.addEventListener("input", () => this.#refreshLevelUpSoundControls());
    this.#refreshHpDefaults();
    this.#refreshMulticlassRequirements();
    this.#refreshScribeSettings();
    this.#refreshCustomArraySettings();
    this.#refreshRollSettings();
    this.#refreshEpicBoonSettings();
    this.#refreshShortRestHomebrewSettings();
    this.#refreshLevelUpSoundControls();
  }

  async #save(event) {
    event.preventDefault();
    const form = this.element;
    const tutorialSuppressed = Boolean(form.querySelector('[name="tutorialSuppressed"]')?.checked);

    if (!game.user.isGM) {
      await SplashTutorialService.setSuppressed(tutorialSuppressed);
      ui.notifications.info(t("CB.Settings.CharacterBuilderTutorialPreferenceSaved"));
      await this.close();
      if (!tutorialSuppressed) setTimeout(() => SplashTutorialService.openNow(), 150);
      return;
    }
    const rollMode = String(form.querySelector('[name="rollMode"]')?.value ?? "limited");
    const rawRollLimit = Number(form.querySelector('[name="rollLimit"]')?.value ?? 2);
    const rollLimit = Math.max(1, Math.trunc(Number.isFinite(rawRollLimit) ? rawRollLimit : 2));
    const rollSets = rollMode === "unlimited" ? 0 : rollMode === "single" ? 1 : rollLimit;
    const customArray = Array.from({ length: CUSTOM_ARRAY_SLOT_COUNT }, (_, index) =>
      Number(form.querySelector(`[name="customArray.${index}"]`)?.value)
    );
    const rawCustomBackgroundGold = form.querySelector('[name="customBackgroundGold"]')?.value?.trim() ?? "";
    const customBackgroundGold = Number(rawCustomBackgroundGold);
    if (!rawCustomBackgroundGold || !Number.isSafeInteger(customBackgroundGold) || customBackgroundGold < 0) {
      return ui.notifications.error(t("CB.Settings.CustomBackgroundGoldAmountMustBe"));
    }
    const rawShopBonusGold = Number(form.querySelector('[name="shopBonusGold"]')?.value ?? 0);
    const shopBonusGold = Number.isFinite(rawShopBonusGold)
      ? Math.max(0, Math.trunc(rawShopBonusGold))
      : 0;
    const rawShortRestCooldown = Number(form.querySelector('[name="shortRestHomebrewCooldownMinutes"]')?.value ?? 5);
    const shortRestHomebrewCooldownMinutes = Number.isFinite(rawShortRestCooldown)
      ? Math.min(10080, Math.max(0, Math.trunc(rawShortRestCooldown)))
      : 5;
    const hpMethods = {
      roll: form.querySelector('[name="hpMethod.roll"]')?.checked ?? false,
      average: form.querySelector('[name="hpMethod.average"]')?.checked ?? false,
      maximum: form.querySelector('[name="hpMethod.maximum"]')?.checked ?? false
    };
    const enabledHpMethods = Object.entries(hpMethods).filter(([, enabled]) => enabled).map(([id]) => id);
    const requestedDefault = String(form.querySelector('[name="hpDefaultMethod"]')?.value ?? "average");
    const defaultMethod = enabledHpMethods.includes(requestedDefault) ? requestedDefault : enabledHpMethods[0];

    const storedWorldSettings = foundry.utils.mergeObject(
      defaultSettings(),
      game.settings.get(MODULE_ID, "settings") ?? {},
      { inplace: false }
    );
    const playerSheetIntegrityConfig = foundry.utils.deepClone(storedWorldSettings.playerSheetIntegrityConfig ?? defaultSettings().playerSheetIntegrityConfig);
    const unpreparedSpellUsage = String(form.querySelector('[name="unpreparedSpellUsage"]')?.value ?? playerSheetIntegrityConfig.unpreparedSpellUsage ?? "off");
    const allowedUnpreparedModes = new Set(PlayerSheetIntegritySettingsService.unpreparedSpellUsageOptions({
      ...storedWorldSettings,
      playerSheetIntegrityConfig
    }).map(row => row.value));
    playerSheetIntegrityConfig.unpreparedSpellUsage = allowedUnpreparedModes.has(unpreparedSpellUsage)
      ? unpreparedSpellUsage
      : "off";

    const settings = foundry.utils.mergeObject(storedWorldSettings, {
      promptOnCreate: form.querySelector('[name="promptOnCreate"]')?.checked ?? true,
      rulesMode: String(form.querySelector('[name="rulesMode"]')?.value ?? "modern2024"),
      sources: foundry.utils.deepClone(storedWorldSettings.sources ?? []),
      abilityMethods: {
        pointBuy: form.querySelector('[name="pointBuy"]')?.checked ?? false,
        standardArray: form.querySelector('[name="standardArray"]')?.checked ?? false,
        customArray: form.querySelector('[name="customArray"]')?.checked ?? false,
        roll: form.querySelector('[name="roll"]')?.checked ?? false,
        manual: form.querySelector('[name="manual"]')?.checked ?? false
      },
      customArray,
      rollAbilityScores: { mode: rollMode, limit: rollLimit },
      rollSets,
      shopBonusGold,
      customBackgroundGold,
      levelUpMode: String(form.querySelector('[name="levelUpMode"]')?.value ?? "milestone"),
      levelUpReadySound: String(form.querySelector('[name="levelUpReadySound"]')?.value ?? "").trim(),
      allowMulticlassing: form.querySelector('[name="allowMulticlassing"]')?.checked ?? false,
      enforceMulticlassRequirements: form.querySelector('[name="enforceMulticlassRequirements"]')?.checked ?? true,
      enableFeats: form.querySelector('[name="enableFeats"]')?.checked ?? true,
      enableAbilityScoreImprovement: form.querySelector('[name="enableAbilityScoreImprovement"]')?.checked ?? true,
      enableEpicBoons: form.querySelector('[name="enableEpicBoons"]')?.checked ?? true,
      enableGrantEpicBoons: (form.querySelector('[name="enableEpicBoons"]')?.checked ?? true)
        && (form.querySelector('[name="enableGrantEpicBoons"]')?.checked ?? false),
      epicBoonsOnlyForEligible: form.querySelector('[name="epicBoonsOnlyForEligible"]')?.checked ?? true,
      allowSpellScrollScribing: form.querySelector('[name="allowSpellScrollScribing"]')?.checked ?? true,
      chargeWizardScribingCosts: form.querySelector('[name="chargeWizardScribingCosts"]')?.checked ?? true,
      requireArcanaCheckForSpellScrollScribing: form.querySelector('[name="requireArcanaCheckForSpellScrollScribing"]')?.checked ?? true,
      chargeScribingCostOnFailedCheck: form.querySelector('[name="chargeScribingCostOnFailedCheck"]')?.checked ?? true,
      manageSpellPreparationWithKeeper: form.querySelector('[name="manageSpellPreparationWithKeeper"]')?.checked ?? true,
      spellcastingRules: Object.fromEntries([...form.querySelectorAll("[data-spellcasting-rule]")]
        .map(select => [select.dataset.spellcastingRule, select.value])),
      halfLongRestRecoveryOnShortRest: form.querySelector('[name="halfLongRestRecoveryOnShortRest"]')?.checked ?? false,
      shortRestHomebrewCooldownMinutes,
      blindSkillToolChecks: form.querySelector('[name="blindSkillToolChecks"]')?.checked ?? false,
      restManagement: {
        shortMinutes: Number(form.querySelector('[name="restManagement.shortMinutes"]')?.value ?? 60),
        longMinutes: Math.round(Number(form.querySelector('[name="restManagement.longHours"]')?.value ?? 8) * 60),
        startHour: Number(form.querySelector('[name="restManagement.startHour"]')?.value ?? 6)
      },
      requireSeparateSurvivalServings: form.querySelector('[name="requireSeparateSurvivalServings"]')?.checked === true,
      survivalManagement: Object.fromEntries(["nutrition", "hydration"].map(key => [key, {
        enabled: form.querySelector(`[name="survivalManagement.${key}.enabled"]`)?.checked === true,
        grace: Number(form.querySelector(`[name="survivalManagement.${key}.grace"]`)?.value ?? (key === "nutrition" ? 4 : 0)),
        penalty: Number(form.querySelector(`[name="survivalManagement.${key}.penalty"]`)?.value ?? 1)
      }])),
      gmManagedRestAccess: form.querySelector('[name="gmManagedRestAccess"]')?.checked ?? false,
      playerSheetIntegrity: form.querySelector('[name="playerSheetIntegrity"]')?.checked ?? false,
      playerSheetIntegrityConfig,
      assistWithDiceAutomation: form.querySelector('[name="assistWithDiceAutomation"]')?.checked ?? false,
      rulesAssistance: foundry.utils.deepClone(storedWorldSettings.rulesAssistance ?? defaultSettings().rulesAssistance),
      hitPointAdvancement: {
        methods: hpMethods,
        defaultMethod,
        minimumAverageOnRoll: form.querySelector('[name="minimumAverageOnRoll"]')?.checked ?? false,
        lockRoll: true
      }
    }, {
      inplace: false,
      recursive: true,
      overwrite: true,
      insertKeys: true,
      insertValues: true
    });

    for (const rule of Object.values(settings.survivalManagement)) {
      if (!Number.isInteger(rule.grace) || rule.grace < 0 || rule.grace > 365 || !Number.isInteger(rule.penalty) || rule.penalty < 1 || rule.penalty > 6) return ui.notifications.error(t("CB.Settings.InvalidSurvivalGracePeriodOrExhaustion"));
      if (rule.enabled && !settings.gmManagedRestAccess) return ui.notifications.error(t("CB.Settings.SurvivalManagementRequiresGMManagedRest"));
    }
    const { shortMinutes, longMinutes, startHour } = settings.restManagement;
    if (![shortMinutes, longMinutes].every(v => Number.isInteger(v) && v >= 1 && v <= 10080) || !Number.isInteger(startHour) || startHour < 0 || startHour > 23) return ui.notifications.error(t("CB.Settings.InvalidRestDurationOrStartOf"));
    if (!Object.values(settings.abilityMethods).some(Boolean)) {
      return ui.notifications.error(t("CB.Settings.EnableAtLeastOneAbilityScore"));
    }
    if (settings.abilityMethods.customArray
      && customArray.some(value => !Number.isInteger(value) || value < 1 || value > 20)) {
      return ui.notifications.error(t("CB.Settings.EveryCustomArraySlotMustBe"));
    }
    if (!["single", "limited", "unlimited"].includes(rollMode)) {
      return ui.notifications.error(t("CB.Settings.ChooseAValidAbilityScoreRoll"));
    }
    if (rollMode === "limited" && (!Number.isInteger(rawRollLimit) || rawRollLimit < 1)) {
      return ui.notifications.error(t("CB.Settings.LimitedRollsRequiresAPositiveWhole"));
    }
    if (!Object.hasOwn(RULES_MODES, settings.rulesMode)) {
      return ui.notifications.error(t("CB.Settings.ChooseAValidRulesProgressionModel"));
    }
    if (!enabledHpMethods.length) {
      return ui.notifications.error(t("CB.Settings.EnableAtLeastOneHitPoint"));
    }
    if (!['xp', 'milestone', 'free'].includes(settings.levelUpMode)) {
      return ui.notifications.error(t("CB.Settings.ChooseAValidLevelUpMode"));
    }
    if (settings.levelUpReadySound) {
      const AudioHelper = foundry.audio?.AudioHelper ?? globalThis.AudioHelper;
      if (AudioHelper?.hasAudioExtension && !AudioHelper.hasAudioExtension(settings.levelUpReadySound)) {
        return ui.notifications.error(t("CB.Settings.LevelUpReadySoundMustBe"));
      }
    }
    if (!Number.isInteger(rawShortRestCooldown) || rawShortRestCooldown < 0 || rawShortRestCooldown > 10080) {
      return ui.notifications.error(t("CB.Settings.ShortRestHomebrewCooldownMustBe"));
    }

    await SplashTutorialService.setSuppressed(tutorialSuppressed);
    const previousStoredRaw = foundry.utils.deepClone(game.settings.get(MODULE_ID, "settings") ?? {});
    const previousRulesMode = String(previousStoredRaw.rulesMode ?? "modern2024");
    const previousManagedRestAccess = storedWorldSettings.gmManagedRestAccess === true;
    await game.settings.set(MODULE_ID, "settings", settings);
    const integrityReconciliation = await PlayerSheetIntegrityService.onSettingsChanged(previousStoredRaw, settings);
    if (integrityReconciliation?.preparedSpellsChanged) {
      ui.notifications.info(tn("CB.Settings.ExcessPreparedSpellsWereAutomaticallyUnprepared", integrityReconciliation.preparedSpellsChanged, { preparedSpellsChanged: integrityReconciliation.preparedSpellsChanged }));
    }
    if (previousManagedRestAccess && settings.gmManagedRestAccess !== true) {
      try { await RestAccessService.clearAllGrants(); }
      catch (error) { console.warn(`${MODULE_ID} | Could not clear managed rest grants after disabling the setting.`, error); }
    }
    await RulesAssistanceService.refresh();
    if (previousRulesMode !== settings.rulesMode) {
      const result = await RulesCompatibilityService.applyWorldPolicy();
      if (result.failed) ui.notifications.warn(t("CB.Settings.RulesModeSavedButClassItems", { failed: result.failed }));
    }
    ui.notifications.info(t("CB.Settings.CharacterBuilderSettingsSaved"));
    await this.close();
    if (!tutorialSuppressed) setTimeout(() => SplashTutorialService.openNow(), 150);
  }


  async #browseLevelUpSound(event) {
    event.preventDefault();
    if (!game.user.isGM) return;
    const button = event.currentTarget;
    const input = this.element?.querySelector?.('[name="levelUpReadySound"]');
    const FilePicker = foundry.applications?.apps?.FilePicker?.implementation
      ?? foundry.applications?.apps?.FilePicker
      ?? globalThis.FilePicker;
    if (!FilePicker?.fromButton || !button || !input) {
      return ui.notifications.error(t("CB.Settings.FoundryFilePickerIsUnavailable"));
    }
    const picker = FilePicker.fromButton(button);
    picker.callback = path => {
      input.value = String(path ?? "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    await picker.render({ force: true });
  }

  async #testLevelUpSound(event) {
    event.preventDefault();
    const input = this.element?.querySelector?.('[name="levelUpReadySound"]');
    try {
      await LevelUpReadySoundService.playLocal(input?.value ?? "");
    } catch (error) {
      ui.notifications.warn(error.message);
    }
  }

  #refreshLevelUpSoundControls() {
    const input = this.element?.querySelector?.('[name="levelUpReadySound"]');
    const test = this.element?.querySelector?.('[data-action="test-level-up-sound"]');
    if (test) test.disabled = !String(input?.value ?? "").trim();
  }


  refreshRulesAssistanceSummary(settings = null) {
    const summary = RulesAssistanceSettingsService.summary(settings);
    const element = this.element?.querySelector?.("[data-rules-assistance-summary]");
    if (element) element.textContent = RulesAssistanceSettingsService.summaryText(summary);
  }

  refreshPlayerSheetIntegritySummary(settings = null) {
    const summary = PlayerSheetIntegritySettingsService.summary(settings);
    const element = this.element?.querySelector?.("[data-player-sheet-integrity-summary]");
    if (element) element.textContent = t("CB.Settings.OfIntegrityProtectionsEnabledUnpreparedCasting2", { enabledCount: summary.enabledCount, totalCount: summary.totalCount, unpreparedSpellUsageLabel: summary.unpreparedSpellUsageLabel });
    const usage = this.element?.querySelector?.('[name="unpreparedSpellUsage"]');
    if (usage) usage.value = summary.unpreparedSpellUsageMode;
  }


  async #restoreDefaults(event) {
    event.preventDefault();
    if (!game.user.isGM) return;
    try {
      const result = await SettingsResetService.confirmAndRestore();
      if (!result.restored) return;
      this._settingsScrollTop = 0;
      await this.render({ force: true });
      const userSummary = result.resetUserPreferences
        ? ` ${(result.failedUsers ? tn("CB.Settings.IndividualPreferencesWereResetForUsers", result.resetUsers, { resetUsers: result.resetUsers, failedUsers: result.failedUsers }) : tn("CB.Settings.IndividualPreferencesWereResetForUsers2", result.resetUsers, { resetUsers: result.resetUsers }))}`
        : "";
      ui.notifications.info(t("CB.Settings.CharacterBuilderSettingsWereRestoredTo", { userSummary }));
    } catch (error) {
      console.error(`${MODULE_ID} | Could not restore current-version defaults.`, error);
      ui.notifications.error(error.message);
    }
  }

  async #forceTutorial(event) {
    event.preventDefault();
    try {
      await SplashTutorialService.forceForEveryone();
      await this.render({ force: true });
    } catch (error) {
      console.error(`${MODULE_ID} | Could not reopen the tutorial for everyone.`, error);
      ui.notifications.error(error.message);
    }
  }

  #refreshCustomArraySettings() {
    const enabled = this.element?.querySelector?.('[name="customArray"]')?.checked ?? false;
    const suggested = this.element?.querySelector?.('[data-action="apply-suggested-array"]');
    if (suggested) suggested.disabled = !enabled;
    this.element?.querySelectorAll?.('[name^="customArray."]').forEach(input => {
      input.disabled = !enabled;
      input.closest("label")?.classList.toggle("disabled", !enabled);
    });
  }

  #refreshRollSettings() {
    const mode = String(this.element?.querySelector?.('[name="rollMode"]')?.value ?? "limited");
    const limit = this.element?.querySelector?.('[name="rollLimit"]');
    if (!limit) return;
    const limited = mode === "limited";
    limit.disabled = !limited;
    limit.closest("label")?.classList.toggle("disabled", !limited);
  }

  #refreshEpicBoonSettings() {
    const enabled = this.element?.querySelector?.('[name="enableEpicBoons"]')?.checked ?? true;
    const grant = this.element?.querySelector?.('[name="enableGrantEpicBoons"]');
    if (!grant) return;
    const only = this.element.querySelector('[name="epicBoonsOnlyForEligible"]');
    for (const [input, active] of [[grant, enabled], [only, enabled && grant.checked]]) {
      if (!input) continue;
      input.disabled = !active;
      input.closest("label")?.classList.toggle("disabled", !active);
    }
  }

  #refreshMulticlassRequirements() {
    const allow = this.element?.querySelector?.('[name="allowMulticlassing"]');
    const enforce = this.element?.querySelector?.('[name="enforceMulticlassRequirements"]');
    if (!allow || !enforce) return;
    enforce.disabled = !allow.checked;
    enforce.closest("label")?.classList.toggle("disabled", !allow.checked);
  }

  #refreshScribeSettings() {
    const requireCheck = this.element?.querySelector?.('[name="requireArcanaCheckForSpellScrollScribing"]');
    const chargeFailure = this.element?.querySelector?.('[name="chargeScribingCostOnFailedCheck"]');
    if (!requireCheck || !chargeFailure) return;
    chargeFailure.disabled = !requireCheck.checked;
    chargeFailure.closest("label")?.classList.toggle("disabled", !requireCheck.checked);
  }

  #refreshShortRestHomebrewSettings() {
    const enabled = this.element?.querySelector?.('[name="halfLongRestRecoveryOnShortRest"]')?.checked ?? false;
    const cooldown = this.element?.querySelector?.('[name="shortRestHomebrewCooldownMinutes"]');
    if (!cooldown) return;
    cooldown.disabled = !enabled;
    cooldown.closest(".form-group")?.classList.toggle("disabled", !enabled);
  }

  #refreshHpDefaults() {
    const select = this.element?.querySelector?.('[name="hpDefaultMethod"]');
    if (!select) return;
    for (const option of select.options) {
      const checkbox = this.element.querySelector(`[name="hpMethod.${option.value}"]`);
      option.disabled = !checkbox?.checked;
    }
    if (select.selectedOptions[0]?.disabled) {
      const first = [...select.options].find(option => !option.disabled);
      if (first) select.value = first.value;
    }
    refreshIconPickers(this.element);
  }

}
