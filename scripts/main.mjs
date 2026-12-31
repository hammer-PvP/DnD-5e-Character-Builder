import { blockTagHtml } from "./utils/block-reason.mjs";
import { registerStageSetting } from "./utils/stage-window.mjs";
import { badgeText } from "./utils/badge-text.mjs";
import { CharacterFixesApp } from "./apps/character-fixes-app.mjs";
import { CharacterDataNormalizerApp } from "./apps/character-data-normalizer-app.mjs";
import { SurvivalStatusApp } from "./apps/survival-status-app.mjs";
import { SurvivalManagementService } from "./services/survival-management-service.mjs";
import { GlobalRestService } from "./services/global-rest-service.mjs";
import { DASCompatibilityService } from "./services/das-compatibility-service.mjs";
import { DASKnownFormsSyncService } from "./services/das-known-forms-sync-service.mjs";
import { MODULE_BUILD, MODULE_ID, MODULE_VERSION, defaultSettings } from "./constants.mjs";
import { CharacterBuilderSettingsApp } from "./apps/settings-app.mjs";
import { SupportCreatorApp } from "./apps/support-creator-app.mjs";
import { CharacterBuilderApp } from "./apps/character-builder-app.mjs";
import { CharacterBuilderToolApp } from "./apps/character-builder-tool-app.mjs";
import { LevelUpCommitService } from "./services/level-up-commit-service.mjs";
import { LevelUpApp } from "./apps/level-up-app.mjs";
import { LevelUpService } from "./services/level-up-service.mjs";
import { LevelUpDraftManager } from "./services/level-up-draft-manager.mjs";
import { AdvancementChoiceAnnotationService } from "./services/advancement-choice-annotation-service.mjs";
import { ActorCommitService } from "./services/actor-commit-service.mjs";
import { EpicBoonService } from "./services/epic-boon-service.mjs";
import { ClassProgressionGuard } from "./services/class-progression-guard.mjs";
import { RestManagementApp } from "./apps/rest-management-app.mjs";
import { SourceRegistry } from "./services/source-registry.mjs";
import { SplashTutorialService } from "./services/splash-tutorial-service.mjs";
import { ContentSourceService } from "./services/content-source-service.mjs";
import { RulesCompatibilityService } from "./services/rules-compatibility-service.mjs";
import { LibWrapperService } from "./services/lib-wrapper-service.mjs";
import { ModalStackService } from "./services/modal-stack-service.mjs";
import { RulesAssistanceService } from "./services/rules-assistance-service.mjs";
import { TemporaryActorService } from "./services/temporary-actor-service.mjs";
import { ShortRestHomebrewService } from "./services/short-rest-homebrew-service.mjs";
import { SharedRollResolutionQueueService } from "./services/shared-roll-resolution-queue-service.mjs";
import { NativeFeatureCompatibilityService } from "./services/native-feature-compatibility-service.mjs";
import { RestAccessService } from "./services/rest-access-service.mjs";
import { PlayerSheetIntegrityService } from "./services/player-sheet-integrity-service.mjs";
import { LevelUpReadySoundService } from "./services/level-up-ready-sound-service.mjs";
import { WarBondManagementService } from "./services/war-bond-management-service.mjs";
import { WarBondManagerApp } from "./apps/war-bond-manager-app.mjs";
import { SourceFeatChoiceService } from "./services/source-feat-choice-service.mjs";
import { BlindSkillToolCheckService } from "./services/blind-skill-tool-check-service.mjs";
import { t, tn } from "./utils/i18n.mjs";

let scribeIconPromise = null;

Hooks.once("init", async () => {
  ModalStackService.initialize();
  LibWrapperService.register();

  Handlebars.registerHelper("dnd5eCharacterBuilderEq", (a, b) => a === b);
  Handlebars.registerHelper("dnd5eCharacterBuilderGt", (a, b) => Number(a) > Number(b));
  Handlebars.registerHelper("dnd5eCharacterBuilderAdd", (a, b) => Number(a) + Number(b));
  // Sentences with values. Unlike the `localize` of Foundry, they leave an empty value blank instead of writing "undefined".
  // Html is for our sentences with bold words, and Plural for those that change with a number: there the values are escaped here.
  const values = (hash, write) => Object.fromEntries(Object.entries(hash).map(([name, value]) => [name, write(value ?? "")]));
  Handlebars.registerHelper("dnd5eCharacterBuilderText", (key, options) => t(key, values(options.hash, String)));
  Handlebars.registerHelper("dnd5eCharacterBuilderHtml", (key, options) => new Handlebars.SafeString(t(key, values(options.hash, Handlebars.escapeExpression))));
  Handlebars.registerHelper("dnd5eCharacterBuilderPlural", (key, count, options) =>
    new Handlebars.SafeString(tn(key, Number(count), values(options.hash, Handlebars.escapeExpression))));
  Handlebars.registerHelper("dnd5eCharacterBuilderBlockTag", reason => new Handlebars.SafeString(blockTagHtml(String(reason ?? ""), Handlebars.escapeExpression)));
  Handlebars.registerHelper("dnd5eCharacterBuilderConcat", (...values) => values.slice(0, -1).join(""));
  await loadTemplates([
    `modules/${MODULE_ID}/templates/partials/warcraft-class-options.hbs`,
    `modules/${MODULE_ID}/templates/partials/source-preview.hbs`,
    `modules/${MODULE_ID}/templates/partials/stage-details.hbs`,
    `modules/${MODULE_ID}/templates/partials/creation-choice-field.hbs`,
    `modules/${MODULE_ID}/templates/partials/creation-choices.hbs`,
    `modules/${MODULE_ID}/templates/partials/creation-gives.hbs`,
    `modules/${MODULE_ID}/templates/partials/level-up-progression.hbs`,
    `modules/${MODULE_ID}/templates/partials/pact-of-the-tome-selection.hbs`,
    `modules/${MODULE_ID}/templates/partials/source-feat-choices.hbs`,
    `modules/${MODULE_ID}/templates/partials/native-swap.hbs`,
    `modules/${MODULE_ID}/templates/partials/invocation-targets.hbs`,
    `modules/${MODULE_ID}/templates/partials/native-item-choices.hbs`
  ]);

  game.settings.register(MODULE_ID, "settings", {
    scope: "world",
    config: false,
    type: Object,
    default: defaultSettings(),
    onChange: () => {
      // World-setting changes are broadcast by Foundry. Refresh any open
      // character sheets on every client so managed rest button state tracks
      // the setting immediately without requiring a manual sheet reopen.
      for (const actor of game.actors?.filter?.(candidate => candidate.type === "character") ?? []) {
        actor.sheet?.render?.(false);
      }
    }
  });

  registerStageSetting();

  game.settings.register(MODULE_ID, GlobalRestService.KEY, { scope: "world", config: false, type: Object, default: {} });

  game.settings.register(MODULE_ID, "progressionBatchLedger", {
    scope: "world",
    config: false,
    type: Object,
    default: { entries: [] }
  });

  game.settings.register(MODULE_ID, "defaultPartyGroupId", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });


  RulesAssistanceService.initialize();
  BlindSkillToolCheckService.initialize();
  PlayerSheetIntegrityService.initialize();

  // Eldritch Knight War Bond uses the source-native Bond with Weapon Activity
  // as its capability/eligibility anchor, but replaces the incomplete native
  // maintenance flow with Character Builder's reusable manager. Summon Weapon
  // and every other War Bond Activity remain untouched.
  Hooks.on("dnd5e.preUseActivity", (activity, usageConfig = {}) => {
    if (usageConfig?.characterBuilderWarBondBypass) return;
    if (!WarBondManagementService.matchesActivity(activity)) return;
    const actor = WarBondManagementService.actorForActivity(activity);
    if (!WarBondManagementService.canManage(actor)) return;
    const liveFeature = WarBondManagementService.feature(actor, activity?.item?.id ?? null);
    const liveActivity = WarBondManagementService.activity(liveFeature, activity?.id ?? activity?._id ?? null);
    if (!liveFeature || !liveActivity) return;
    setTimeout(() => {
      void WarBondManagerApp.launch(actor, {
        featureItemId: liveFeature.id,
        activityId: liveActivity.id ?? liveActivity._id ?? null
      });
    }, 0);
    return false;
  });

  game.settings.register(MODULE_ID, "tutorialForceRevision", {
    scope: "world",
    config: false,
    type: Number,
    default: 0
  });

  // Foundry translates these keys itself. The languages are not loaded yet during `init`.
  game.settings.registerMenu(MODULE_ID, "supportCreator", {
    name: "CB.Main.SupportTheCreator",
    label: "CB.Main.BuyMeACoffee",
    hint: "CB.Main.SupportContinuedDevelopmentOfHammerPvP",
    icon: "fa-solid fa-mug-hot",
    type: SupportCreatorApp,
    restricted: false
  });

  game.settings.registerMenu(MODULE_ID, "dataNormalizer", {
    name: "CB.Common.CharacterDataNormalizer",
    label: "CB.Main.ReviewCharacterMetadata",
    hint: "CB.Main.GMOnlyReportAndSelectiveRepair",
    icon: "fa-solid fa-shield-halved",
    type: CharacterDataNormalizerApp,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "characterFixes", {
    name: "CB.Main.CharacterDataNormalizerFixesMigrations",
    label: "CB.Main.FixesMigrations",
    hint: "CB.Main.ScanExistingCharactersRunSelectedFixes",
    icon: "fa-solid fa-screwdriver-wrench",
    type: CharacterFixesApp,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "configuration", {
    name: "CB.Settings.Title",
    label: "CB.Settings.Button",
    hint: "CB.Settings.Hint",
    icon: "fa-solid fa-arrow-up-right-dots",
    type: CharacterBuilderSettingsApp,
    restricted: false
  });

  game.keybindings.register(MODULE_ID, "openBuilder", {
    name: "CB.Main.OpenCharacterBuilder",
    hint: "CB.Main.OpenCharacterBuilderAnAvailableLevel",
    editable: [{ key: "KeyB", modifiers: ["CONTROL", "SHIFT"] }],
    restricted: false,
    onDown: () => {
      const actor = canvas?.tokens?.controlled?.[0]?.actor;
      if (!actor) {
        ui.notifications.warn(t("CB.Main.ControlAPlayerCharacterTokenBefore"));
        return false;
      }
      openForActor(actor);
      return true;
    }
  });

  const api = {
    open: actor => openForActor(actor),
    eligible: actor => isCreationEligible(actor),
    levelUpEligible: actor => LevelUpService.eligibility(actor),
    epicBoonEligible: actor => EpicBoonService.grantEligibility(actor),
    claimEpicBoon: actor => EpicBoonService.claim(actor),
    openKeeper: (actor, restType = "long", config = {}) => RestManagementApp.launch(actor, restType, config),
    scribeSpell: actor => RestManagementApp.launchScribe(actor),
    manageWarBonds: actor => WarBondManagerApp.launch(actor),
    reconcileRulesAssistance: actor => RulesAssistanceService.reconcileActor(actor),
    rulesAssistanceDiagnostics: actor => RulesAssistanceService.diagnostics(actor),
    rollResolutionQueue: SharedRollResolutionQueueService.api(),
    contextualRollModifiers: RulesAssistanceService.contextualRollModifierApi(),
    resourceEvents: RulesAssistanceService.resourceEventApi(),
    contextualEffects: Object.freeze({
      bindEffectData: (effectData, lifecycle = {}) => RulesAssistanceService.bindManagedEffectData(effectData, lifecycle),
      createEffect: (actor, effectData, lifecycle = {}) => RulesAssistanceService.createManagedEffect(actor, effectData, lifecycle)
    }),
    openTool: () => game.user.isGM ? new CharacterBuilderToolApp().render({ force: true }) : null,
    recoverFailedLevelUp: recoverLevelUp,
    openTutorial: () => SplashTutorialService.openNow()
  };
  game.modules.get(MODULE_ID).api = api;
  // Backward-compatible alias retained for macros created during the beta.
  game.characterBuilder = api;
});

Hooks.once("ready", async () => {
  TemporaryActorService.ready();
  ShortRestHomebrewService.ready();
  console.info(`Character Builder ${MODULE_VERSION} (${MODULE_BUILD}) loaded.`);
  LibWrapperService.ready();
  if (!LibWrapperService.registered && game.user.isGM) {
    const message = globalThis.libWrapper?.register
      ? t("CB.Main.CharacterBuilderCouldNotInitializeA", { failure: LibWrapperService.failure })
      : t("CB.Main.CharacterBuilderRequiresTheLibWrapperAPI");
    ui.notifications.error(message, { permanent: true });
  }
  if (game.system.id !== "dnd5e") {
    ui.notifications.error(t("CB.Main.CharacterBuilderRequiresTheDD5e"));
    return;
  }
  await ActorCommitService.recoverOwnedInterruptedTransactions();
  await NativeFeatureCompatibilityService.ready();
  if (game.user.isGM) {
    try {
      await ContentSourceService.synchronizeWorldSettings({ force: true, persist: true });
    } catch (error) {
      console.warn(`${MODULE_ID} | Initial content-source discovery failed.`, error);
    }
    try {
      await RulesCompatibilityService.applyWorldPolicy();
    } catch (error) {
      console.warn(`${MODULE_ID} | Initial rules-policy normalization failed.`, error);
    }
  }
  const settings = LevelUpService.settings();
  if (game.user.isGM) {
    try {
      if (SourceRegistry.orderedSources().some(source => source.groupId === "srd51") && settings.rulesMode !== "legacy2014")
        ui.notifications.info(t("CB.Main.SRD51LegacyIsEnabled"));
    } catch(error) { console.warn(`${MODULE_ID} | Unable to inspect native source configuration.`,error); }
  }
  if (game.user.isGM) {
    for (const actor of game.actors.filter(candidate => candidate.type === "character"
      && !candidate.getFlag(MODULE_ID, "isDraft")
      && !candidate.getFlag(MODULE_ID, "isLevelUpDraft"))) {
      try {
        await AdvancementChoiceAnnotationService.migrateActor(actor);
      } catch (error) {
        console.warn(`${MODULE_ID} | Could not migrate Level Up badges for ${actor.name}.`, error);
      }
    }
  }

  await RulesAssistanceService.ready();
  await DASKnownFormsSyncService.ready();
  void DASCompatibilityService.warnMasteryConflict().catch(error => console.warn(`${MODULE_ID} | DAS mastery warning failed.`, error));
  await PlayerSheetIntegrityService.ready();
  await SourceFeatChoiceService.ready();
  await SplashTutorialService.initializeForCurrentUser();
});

Hooks.on("preCreateItem", (item, data, options) => {
  if (ClassProgressionGuard.blockDirectCreate(item, data, options) === false) return false;
  SourceFeatChoiceService.prepareCreate(item, options);
});

Hooks.on("dnd5e.preAdvancementManagerComplete", (manager, updates, toCreate, toUpdate, toDelete) => {
  const integrity = PlayerSheetIntegrityService.blockNativeAdvancement(manager, updates, toCreate, toUpdate, toDelete);
  if (integrity === false) return false;
  return ClassProgressionGuard.blockNativeAdvancement(manager, updates, toCreate, toUpdate, toDelete);
});

Hooks.on("dnd5e.preShortRest", (actor, config) => interceptRest(actor, "short", config));
Hooks.on("dnd5e.preLongRest", (actor, config) => interceptRest(actor, "long", config));
for (const type of ["short", "long"]) Hooks.on(`dnd5e.${type}Rest`, (actor, config) => {
  if (!config?.characterBuilderRestBypass || !RestAccessService.enabled() || !RestAccessService.eligibleActor(actor)) return;
  const grant = RestAccessService.entry(actor, type);
  const session = actor.getFlag(MODULE_ID, "restManagementSession");
  if (!grant?.available || session?.grantId !== grant.grantId || session?.nativeRestCompleted
    || (config.characterBuilderRestSessionId && config.characterBuilderRestSessionId !== session.id)) return false;
  config.advanceTime = false; config.advanceBastionTurn = false;
  // The handoff service restores the authoritative calendar and daily recovery options after the native dialog.
});

Hooks.on("preUpdateActor", (actor, changes, options) => {
  LevelUpReadySoundService.captureTransition(actor, changes, options ?? {});
});
Hooks.on("updateActor", (actor, changes, options, userId) => {
  if (actor.sheet?.rendered && actor.sheet.element) injectSurvivalStatusButton(actor, actor.sheet.element);
  SurvivalStatusApp.refresh(actor);
  if (userId !== game.user.id) return;
  LevelUpReadySoundService.completeTransition(actor, changes, options ?? {});
});

for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(hook, effect => {
  const actor = effect.parent;
  if (actor?.documentName !== "Actor" || actor.type !== "character") return;
  if (actor.sheet?.rendered && actor.sheet.element) injectSurvivalStatusButton(actor, actor.sheet.element);
  SurvivalStatusApp.refresh(actor);
});

Hooks.on("createActor", async (actor, _options, userId) => {
  if (userId !== game.user.id || !isCreationEligible(actor)) return;
  const settings = foundry.utils.mergeObject(defaultSettings(), game.settings.get(MODULE_ID, "settings") ?? {}, {
    inplace: false
  });
  if (!settings.promptOnCreate) return;
  setTimeout(() => promptCreationMode(actor), 250);
});

Hooks.on("renderApplicationV2", (app, element) => {
  if (isActorDirectoryApp(app)) injectActorDirectoryTool(app, element);
  if (isCharacterActorSheet(app)) renderCharacterActorSheetControls(app, element);
  PlayerSheetIntegrityService.protectEmbeddedItemSheet(app, element);
});

Hooks.on("renderActorDirectory", (app, html) => injectActorDirectoryTool(app, html));

Hooks.on("getActorDirectoryEntryContext", (_application, options) => {
  if (!game.user.isGM || !Array.isArray(options)) return;
  LibWrapperService.addRecoveryControl(options);

});

// Retain a small compatibility fallback for any legacy Actor sheet selected by the world.
Hooks.on("renderActorSheet", (app, html) => {
  if (isCharacterActorSheet(app)) return;
  const actor = app.actor ?? app.document;
  if (!actor || actor.type !== "character") return;
  const root = html instanceof HTMLElement ? html : html?.[0] ?? app.element;
  if (!root) return;
  renderCharacterActorSheetControls(app, root);
});

Hooks.on("renderItemSheet", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0] ?? app.element;
  PlayerSheetIntegrityService.protectEmbeddedItemSheet(app, root);
});

Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  if (!isCharacterActorSheet(app) || !game.user.isGM) return;
  const actor = app.actor ?? app.document;
  if (!actor || actor.type !== "character" || actor.getFlag(MODULE_ID, "isDraft") || actor.getFlag(MODULE_ID, "isLevelUpDraft")) return;

  const settings = LevelUpService.settings();
  const eligibility = LevelUpService.eligibility(actor);
  const hasPending = eligibility.hasDraft || Boolean(actor.getFlag(MODULE_ID, "levelUpHitPointRoll"));
  const hasClass = actor.items.some(item => item.type === "class");
  const belowLevelCap = LevelUpService.actorLevel(actor) < 20;
  const moduleControls = [];

  if (settings.levelUpMode === "milestone" && hasClass && belowLevelCap) {
    const granted = Boolean(actor.getFlag(MODULE_ID, "levelUpGrant")?.available);
    moduleControls.push({
      action: "cbToggleLevelUpGrant",
      label: granted ? t("CB.Main.RevokeLevelUp") : t("CB.Main.GrantLevelUp"),
      icon: granted ? "fa-solid fa-arrow-rotate-left" : "fa-solid fa-arrow-up",
      visible: true,
      disabled: hasPending,
      onClick: async () => {
        try {
          if (hasPending) {
            ui.notifications.warn(t("CB.Main.FinishOrResetThePendingLevel"));
            return;
          }
          if (actor.getFlag(MODULE_ID, "levelUpGrant")?.available) {
            await LevelUpService.revoke(actor);
            ui.notifications.info(t("CB.Main.LevelUpRevokedFor", { actorName: actor.name }));
          } else {
            await LevelUpService.grant(actor);
            ui.notifications.info(t("CB.Main.LevelUpGrantedTo", { actorName: actor.name }));
          }
          await app.render({ force: true });
        } catch (error) {
          console.error(`${MODULE_ID} | Grant Level Up failed.`, error);
          ui.notifications.error(error.message);
        }
      }
    });
  }

  if (RestAccessService.enabled() && RestAccessService.eligibleActor(actor)) {
    for (const type of ["short", "long"]) {
      const granted = Boolean(RestAccessService.entry(actor, type)?.available);
      moduleControls.push({ action: `cbToggle${type}Rest`, label: `${granted ? t("CB.Main.Revoke") : t("CB.Main.Grant")} ${RestAccessService.label(type)}`,
        icon: type === "short" ? "fa-solid fa-mug-hot" : "fa-solid fa-bed", visible: true,
        disabled: Boolean(actor.getFlag(MODULE_ID, "restManagementSession")),
        onClick: async () => {
          try {
            if (granted) await RestAccessService.revoke(actor, type);
            else await RestAccessService.grant(actor, type);
            await app.render({ force: true });
          } catch (error) { ui.notifications.error(error.message); }
        } });
    }
  }

  if (hasPending) {
    moduleControls.push({
      action: "cbResetPendingLevelUp",
      label: t("CB.Main.ResetPendingLevelUp"),
      icon: "fa-solid fa-rotate-left",
      visible: true,
      onClick: async () => {
        try {
          const confirmed = await confirmAction({
            title: t("CB.Main.ResetPendingLevelUp"),
            content: `<p>${t("CB.Main.DeleteThePendingLevelUpFor", { actorName: foundry.utils.escapeHTML(actor.name) })}</p>`,
            yes: t("CB.Main.ResetLevelUp")
          });
          if (!confirmed) return;
          await LevelUpDraftManager.discard(actor, { gmReset: true });
          ui.notifications.info(t("CB.Main.PendingLevelUpResetFor", { actorName: actor.name }));
          await app.render({ force: true });
        } catch (error) {
          console.error(`${MODULE_ID} | Reset Pending Level Up failed.`, error);
          ui.notifications.error(error.message);
        }
      }
    });
  }

  if (EpicBoonService.pending(actor)?.available) {
    moduleControls.push({
      action: "cbRevokeEpicBoon",
      label: t("CB.Main.RevokeEpicBoon"),
      icon: "fa-solid fa-star-half-stroke",
      visible: true,
      onClick: async () => {
        try {
          await EpicBoonService.revoke(actor);
          ui.notifications.info(t("CB.Main.PendingEpicBoonRevokedFor", { actorName: actor.name }));
          await app.render({ force: true });
        } catch (error) {
          console.error(`${MODULE_ID} | Revoke Epic Boon failed.`, error);
          ui.notifications.error(error.message);
        }
      }
    });
  }

  if (moduleControls.length) controls.unshift(...moduleControls);
});

async function recoverLevelUp(actor) {
  try {
    const plan = LevelUpCommitService.inspectRecovery(actor);
    const escape = foundry.utils.escapeHTML;
    const items = plan.remove.map(item => "<li>" + escape(item.name) + "</li>").join("");
    const content = `<p>${t("CB.Main.RestoreToItsVerifiedPreLevel", { actorName: escape(actor.name) })}</p>${items ? `<p>${t("CB.Main.RemoveTheseItemsFromTheFailed")}</p><ul>${items}</ul>` : ""}<p>${t("CB.Main.TheNextLevelUpStartsWith")}</p>`;
    if (!await confirmAction({ title: t("CB.Common.RecoverFailedLevelUp"), content, yes: t("CB.Main.RecoverActor") })) return;
    await LevelUpCommitService.recover(actor, plan.token, plan.remove.map(item => item._id));
    ui.notifications.info(t("CB.Main.OriginalActorVerifiedAndUnlockedStart"));
  } catch (error) {
    ui.notifications.error(error.message, { permanent: true });
  }
}

async function confirmAction({ title, content, yes }) {
  const DialogV2 = foundry.applications.api.DialogV2;
  if (DialogV2?.confirm) {
    return DialogV2.confirm({
      window: { title, modal: true },
      content,
      yes: { label: yes, icon: "fa-solid fa-check" },
      no: { label: t("CB.Common.Cancel"), icon: "fa-solid fa-xmark" }
    });
  }
  return new Promise(resolve => {
    new Dialog({
      title, content,
      buttons: {
        yes: { label: yes, callback: () => resolve(true) },
        no: { label: t("CB.Common.Cancel"), callback: () => resolve(false) }
      },
      default: "no",
      close: () => resolve(false)
    }).render(true);
  });
}

function isCharacterActorSheet(app) {
  const actor = app?.actor ?? app?.document;
  if (!actor || actor.type !== "character") return false;
  const classes = app?.options?.classes ?? [];
  const ApplicationV2 = foundry.applications.api.ApplicationV2;
  const isV2 = ApplicationV2 ? app instanceof ApplicationV2 : false;
  return app.constructor?.name === "CharacterActorSheet"
    || (isV2 && classes.includes("actor") && classes.includes("character"));
}

function renderCharacterActorSheetControls(app, element) {
  const actor = app.actor ?? app.document;
  if (!actor || actor.type !== "character" || actor.getFlag(MODULE_ID, "isDraft") || actor.getFlag(MODULE_ID, "isLevelUpDraft")) return;
  const root = element instanceof HTMLElement ? element : element?.[0] ?? app.element;
  if (!root) return;

  const progressionControls = sheetProgressionContainer(root);
  progressionControls?.classList.toggle("cb-sheet-control-grid", isCreationEligible(actor)
    || Boolean(actor.isOwner && actor.items.some(item => item.type === "class")));
  if (isCreationEligible(actor)) injectCreationButton(actor, root);
  else if (actor.isOwner && actor.items.some(item => item.type === "class")) injectLevelUpButton(actor, root);
  replaceNativeClassEntryControls(actor, root);
  injectScribeSpellButton(actor, root);
  configureManagedRestButtons(actor, root);
  injectSurvivalStatusButton(actor, root);
  PlayerSheetIntegrityService.protectSheet(actor, root, app);
  injectCantripAugmentAnnotations(actor, root);
  injectInvocationTargetAnnotations(actor, root);
  injectAdvancementChoiceAnnotations(actor, root);
}

function interceptRest(actor, restType, config = {}) {
  if (config?.characterBuilderRestBypass) return true;
  if (!RestAccessService.eligibleActor(actor)) return true;
  if (actor.getFlag(MODULE_ID, "isDraft") || actor.getFlag(MODULE_ID, "isLevelUpDraft")) return true;
  if (!actor.isOwner) return true;
  const requestGrantId = config?.request?.getFlag?.(MODULE_ID, "restGrantId");
  if (RestAccessService.enabled() && requestGrantId && requestGrantId !== RestAccessService.entry(actor, restType)?.grantId) {
    ui.notifications.warn(t("CB.Main.ThisRestRequestExpiredUseThe"));
    return false;
  }
  if (RestAccessService.enabled() && !RestAccessService.available(actor, restType)) {
    ui.notifications.warn(t("CB.Main.IsCurrentlyLockedForThisCharacter", { restType: RestAccessService.label(restType) }));
    return false;
  }
  if (actor.getFlag(MODULE_ID, "runtimeManagementSafetyLock")) {
    ui.notifications.error(t("CB.Main.CharacterKeeperIsSafetyLockedFor"), { permanent: true });
    return false;
  }
  void RestManagementApp.launch(actor, restType, config ?? {}).catch(error => {
    console.error(`${MODULE_ID} | Character Keeper could not start.`, error);
    ui.notifications.error(error.message);
  });
  return false;
}

function configureManagedRestButtons(actor, root) {
  const settings = LevelUpService.settings();
  const managed = settings.gmManagedRestAccess === true && RestAccessService.eligibleActor(actor);
  for (const type of ["short", "long"]) {
    let button = root.querySelector(`[data-action="rest"][data-type="${type}"]`);
    const restricted = !game.user.isGM && !game.settings.get("dnd5e", "allowRests");
    if (!managed && button?.dataset.cbGrantedRestFallback === "true") { button.remove(); continue; }
    if (!button && managed && actor.isOwner && restricted) {
      const container = sheetProgressionContainer(root);
      if (!container) continue;
      button = document.createElement("button");
      button.type = "button";
      button.className = `${type}-rest ${sheetButtonClass(container)}`;
      button.dataset.action = "rest";
      button.dataset.type = type;
      button.dataset.cbGrantedRestFallback = "true";
      const icon = document.createElement("i");
      icon.className = CONFIG.DND5E.restTypes[type].icon ?? "fa-solid fa-bed";
      icon.setAttribute("inert", ""); button.append(icon); container.append(button);
    }
    if (!button) continue;
    // D&D5e checks allowRests before its pre-rest hook. A managed player
    // uses the existing grant-aware Keeper entry point in that case.
    if (managed && restricted && !button.dataset.cbGrantedRestListener) {
      button.dataset.cbGrantedRestListener = "true";
      button.addEventListener("click", event => {
        if (!RestAccessService.enabled() || game.user.isGM || game.settings.get("dnd5e", "allowRests")) return;
        event.preventDefault(); event.stopImmediatePropagation();
        if (!actor.isOwner || !RestAccessService.eligibleActor(actor) || !RestAccessService.available(actor,type)) return;
        if (actor.getFlag(MODULE_ID,"runtimeManagementSafetyLock")) return ui.notifications.error(t("CB.Main.AGMMustInspectThePrevious"));
        void RestManagementApp.launch(actor,type,{}).catch(error=>ui.notifications.error(error.message));
      }, { capture:true });
    }
    const wasManagedByCharacterBuilder = button.dataset.cbRestManaged === "true";
    // Preserve the native/third-party disabled state captured before Character
    // Builder first took ownership of the button. Repeated sheet decoration
    // must not reinterpret Character Builder's own disabled state as external,
    // nor forget a real external lock on the next pass.
    const disabledOutsideCharacterBuilder = wasManagedByCharacterBuilder
      ? button.dataset.cbRestExternalDisabled === "true"
      : button.disabled;
    button.classList.remove("cb-managed-rest", "cb-rest-available", "cb-rest-locked");
    button.removeAttribute("data-cb-rest-managed");
    button.removeAttribute("data-cb-rest-external-disabled");
    if (!managed) {
      button.disabled = disabledOutsideCharacterBuilder;
      button.setAttribute("aria-disabled", button.disabled ? "true" : "false");
      continue;
    }

    const available = RestAccessService.available(actor, type);
    button.classList.add("cb-managed-rest", available ? "cb-rest-available" : "cb-rest-locked");
    button.dataset.cbRestManaged = "true";
    button.dataset.cbRestExternalDisabled = disabledOutsideCharacterBuilder ? "true" : "false";
    button.disabled = !available || disabledOutsideCharacterBuilder;
    button.setAttribute("aria-disabled", button.disabled ? "true" : "false");
    button.dataset.tooltip = available
      ? t("CB.Main.AvailableGrantedByTheGM", { type: RestAccessService.label(type) })
      : t("CB.Main.LockedTheGMMustGrantIt", { type: RestAccessService.label(type) });
    button.setAttribute("aria-label", button.dataset.tooltip);
  }
}

function injectSurvivalStatusButton(actor, root) {
  const container = sheetProgressionContainer(root);
  if (!container?.classList.contains("cb-sheet-control-grid")) return;
  let button = container.querySelector(".cb-survival-sheet-button");
  if (!actor.isOwner || isCreationEligible(actor) || !RestAccessService.eligibleActor(actor) || !Object.values(SurvivalManagementService.settings()).some(rule => rule.enabled)) {
    button?.remove(); return;
  }
  if (!button) {
    button = document.createElement("button"); button.type = "button";
    button.className = `cb-survival-sheet-button ${sheetButtonClass(container)}`;
    button.innerHTML = '<i class="fa-solid fa-utensils" inert></i>';
    button.addEventListener("click", event => {
      event.preventDefault(); event.stopPropagation();
      void SurvivalStatusApp.open(actor).catch(error => ui.notifications.error(error.message));
    });
    container.append(button);
  }
  const status = SurvivalManagementService.status(actor);
  button.dataset.survivalSeverity = status.severity;
  button.dataset.tooltip = t("CB.Main.SurvivalStatus", { label: status.label });
  button.setAttribute("aria-label", button.dataset.tooltip);
}

function injectScribeSpellButton(actor, root) {
  const container = sheetProgressionContainer(root);
  if (!container) return;
  const existing = container.querySelector(".cb-scribe-spell-sheet-button");
  const wizard = actor.items.find(item => item.type === "class" && item.system?.identifier === "wizard");
  const settings = LevelUpService.settings();
  if (!actor.isOwner || !wizard || settings.allowSpellScrollScribing === false) {
    existing?.remove();
    return;
  }
  const longRest = container.querySelector('[data-action="rest"][data-type="long"]');
  if (!longRest) {
    existing?.remove();
    return;
  }
  let button = existing;
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.className = `cb-scribe-spell-sheet-button ${sheetButtonClass(container)}`;
    button.innerHTML = '<img class="cb-scribe-spell-sheet-icon" src="systems/dnd5e/icons/svg/ink-pot.svg" alt="" draggable="false" inert>';
    button.dataset.tooltip = t("CB.Common.ScribeSpellToSpellbook");
    button.setAttribute("aria-label", t("CB.Common.ScribeSpellToSpellbook"));
    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await RestManagementApp.launchScribe(actor);
      } catch (error) {
        console.error(`${MODULE_ID} | Scribe Spell could not open.`, error);
        ui.notifications.error(error.message);
      }
    });
    container.append(button);
  }
  void resolveScribeSpellIcon().then(src => {
    const icon = button?.querySelector?.(".cb-scribe-spell-sheet-icon");
    if (icon && src) icon.src = src;
  });
}

async function resolveScribeSpellIcon() {
  scribeIconPromise ??= (async () => {
    try {
      const registry = new SourceRegistry();
      await registry.load();
      const options = registry.optionsForKey("spell", "comprehend-languages");
      return options.find(option => option.sourceId === "phb2024")?.img
        ?? options.find(option => option.sourceId === "srd52")?.img
        ?? options[0]?.img
        ?? "systems/dnd5e/icons/svg/ink-pot.svg";
    } catch (error) {
      console.warn(`${MODULE_ID} | Could not resolve the Scribe Spell placeholder icon.`, error);
      return "systems/dnd5e/icons/svg/ink-pot.svg";
    }
  })();
  return scribeIconPromise;
}

// Tidy 5e Sheets names the parts of its sheet for other modules with this attribute.
const TIDY_HEADER_ACTIONS = '[data-tidy-sheet-part="sheet-header-actions-container"]';

/** The classes that make a button look like the rest buttons beside it. */
function sheetButtonClass(container) {
  return container.matches(TIDY_HEADER_ACTIONS) ? "button button-icon-only button-gold" : "gold-button";
}

function findSheetHeader(root) {
  if (root.matches?.(".sheet-header")) return root;
  return root.querySelector?.(".sheet-header") ?? null;
}

function sheetProgressionContainer(root) {
  const header = findSheetHeader(root);
  if (!header) return null;
  const existing = header.querySelector(`.sheet-header-buttons, ${TIDY_HEADER_ACTIONS}`);
  if (existing) return existing;
  const rightColumn = header.querySelector(":scope > .right > div:last-child") ?? header.querySelector(".right");
  if (!rightColumn) return null;
  const container = document.createElement("div");
  container.className = "sheet-header-buttons cb-sheet-header-buttons-fallback";
  rightColumn.prepend(container);
  return container;
}

function injectCreationButton(actor, root) {
  const container = sheetProgressionContainer(root);
  if (!container) return;
  container.querySelector(".cb-level-up-sheet-button")?.remove();
  let button = container.querySelector(".cb-start-sheet-button");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.className = `cb-start-sheet-button ${sheetButtonClass(container)}`;
    button.innerHTML = '<i class="fa-solid fa-arrow-up-right-dots" inert></i>';
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      openBuilder(actor);
    });
    container.append(button);
  }
  button.dataset.tooltip = actor.getFlag(MODULE_ID, "draftActorId") ? t("CB.Main.ResumeCharacterBuilder") : t("CB.Main.StartCharacterBuilder");
  button.setAttribute("aria-label", button.dataset.tooltip);
}

function injectLevelUpButton(actor, root) {
  const container = sheetProgressionContainer(root);
  if (!container) return;
  container.querySelector(".cb-start-sheet-button")?.remove();

  const settings = LevelUpService.settings();
  const eligibility = LevelUpService.eligibility(actor);
  const pendingEpicBoon = Boolean(settings.enableEpicBoons && EpicBoonService.pending(actor)?.available
    && !eligibility.hasDraft);
  let button = container.querySelector(".cb-level-up-sheet-button");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.className = `cb-level-up-sheet-button ${sheetButtonClass(container)}`;
    button.innerHTML = '<i class="fa-solid fa-arrow-up" inert></i>';
    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      try {
        const current = LevelUpService.eligibility(actor);
        if (EpicBoonService.pending(actor)?.available && !current.hasDraft) {
          await openEpicBoon(actor);
          return;
        }
        if (!current.ready) return;
        openLevelUp(actor);
      } catch (error) {
        console.error(`${MODULE_ID} | Epic Boon claim failed.`, error);
        ui.notifications.error(error.message, { permanent: true });
      }
    });
    container.append(button);
  }

  const available = pendingEpicBoon || Boolean(eligibility.ready);
  button.disabled = !available;
  button.setAttribute("aria-disabled", available ? "false" : "true");
  button.classList.toggle("available", available && !eligibility.hasDraft);
  button.classList.toggle("has-draft", available && eligibility.hasDraft);
  button.classList.toggle("unavailable", !available);
  button.dataset.tooltip = pendingEpicBoon
    ? t("CB.Common.ClaimEpicBoon")
    : eligibility.hasDraft
      ? t("CB.Main.ResumeLevelUp")
      : available
        ? t("CB.Main.StartLevelUpToCharacterLevel", { targetLevel: eligibility.targetLevel })
        : t("CB.Main.LevelUpIsNotCurrentlyAvailable", { reason: eligibility.reason });
  button.setAttribute("aria-label", button.dataset.tooltip);
}

function replaceNativeClassEntryControls(actor, root) {
  if (root.classList.contains("tidy5e-sheet")) return replaceTidyClassEntryControls(actor, root);
  const classSection = root.querySelector("section.classes");
  if (!classSection) return;

  for (const control of classSection.querySelectorAll('[data-action="findItem"][data-item-type="subclass"]')) {
    control.remove();
  }

  const classControls = [...classSection.querySelectorAll('[data-action="findItem"][data-item-type="class"]')];
  const existingSlot = classSection.querySelector(".cb-start-character-builder-class-slot");
  if (!isCreationEligible(actor)) {
    existingSlot?.remove();
    for (const control of classControls) control.remove();
    return;
  }

  let slot = existingSlot ?? classControls.shift();
  for (const extra of classControls) {
    if (extra !== slot) extra.remove();
  }
  if (!slot) {
    slot = document.createElement("div");
    slot.className = "pill-lg empty roboto-upper";
    classSection.append(slot);
  }
  slot.removeAttribute("data-action");
  slot.removeAttribute("data-item-type");
  slot.classList.add("cb-start-character-builder-class-slot");
  slot.setAttribute("role", "button");
  slot.setAttribute("tabindex", "0");
  const label = actor.getFlag(MODULE_ID, "draftActorId") ? t("CB.Main.ResumeCharacterBuilder") : t("CB.Main.StartCharacterBuilder");
  slot.innerHTML = `<i class="fa-solid fa-arrow-up-right-dots" inert></i><span>${label}</span>`;
  slot.dataset.tooltip = label;
  slot.setAttribute("aria-label", label);
  const activate = event => {
    if (event.type === "keydown" && !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    openBuilder(actor);
  };
  slot.onclick = activate;
  slot.onkeydown = activate;
}

/**
 * The same replacement on a Tidy sheet. Svelte owns these controls and updates them in place,
 * so they are hidden and never removed.
 */
function replaceTidyClassEntryControls(actor, root) {
  const eligible = isCreationEligible(actor);
  let slot = root.querySelector(".cb-start-character-builder-class-slot");
  if (!eligible) slot?.remove();
  for (const control of root.querySelectorAll('.character-traits [data-action="findItem"]:is([data-item-type="class"], [data-item-type="subclass"])')) {
    const content = control.closest(".list-content");
    if (!content) continue;
    const replace = eligible && control.dataset.itemType === "class";
    content.closest(".list-entry")?.classList.toggle("cb-native-class-entry", !replace);
    if (!replace) continue;
    for (const child of content.children) child.classList.toggle("cb-native-class-entry", child !== slot);
    if (!slot) {
      slot = document.createElement("button");
      slot.type = "button";
      slot.className = "button button-primary cb-start-character-builder-class-slot";
      slot.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        openBuilder(actor);
      });
      content.append(slot);
    }
    const label = actor.getFlag(MODULE_ID, "draftActorId") ? t("CB.Main.ResumeCharacterBuilder") : t("CB.Main.StartCharacterBuilder");
    slot.innerHTML = `<i class="fa-solid fa-arrow-up-right-dots" inert></i> ${label}`;
  }
}

function injectCantripAugmentAnnotations(actor, root) {
  for (const item of actor.items.filter(candidate => candidate.type === "spell")) {
    const augments = item.getFlag(MODULE_ID, "eldritchInvocationAugments") ?? [];
    if (!augments.length) continue;
    const escapedId = globalThis.CSS?.escape ? CSS.escape(item.id) : item.id;
    const row = root.querySelector?.(`[data-item-id="${escapedId}"]`);
    if (!row || row.querySelector(".cb-eldritch-augment")) continue;
    const badge = document.createElement("span");
    badge.className = "cb-eldritch-augment";
    const names = augments.map(entry => entry.name).filter(Boolean);
    badge.dataset.tooltip = t("CB.Main.AugmentedBy", { names: names.join(", ") });
    badge.innerHTML = `<i class="fa-solid fa-wand-sparkles" inert></i> ${t("CB.Main.Augmented", { names: foundry.utils.escapeHTML(names.join(", ")) })}`;
    const destination = row.querySelector(".item-name, .name, .item-summary") ?? row;
    destination.append(badge);
  }
}

function injectInvocationTargetAnnotations(actor, root) {
  for (const item of actor.items) {
    const target = AdvancementChoiceAnnotationService.invocationTarget(actor, item);
    if (!target) continue;
    const escapedId = globalThis.CSS?.escape ? CSS.escape(item.id) : item.id;
    const row = root.querySelector?.(`[data-item-id="${escapedId}"]`);
    if (!row || row.querySelector(".cb-invocation-target-badge")) continue;
    const badge = document.createElement("span");
    badge.className = `cb-invocation-target-badge cb-advancement-choice-badge${target.missing ? " missing" : ""}`;
    badge.dataset.tooltip = target.tooltip;
    badge.innerHTML = `<i class="fa-solid ${target.missing ? "fa-triangle-exclamation" : "fa-bullseye"}" inert></i> ${foundry.utils.escapeHTML(target.label)}`;
    const destination = row.querySelector(".item-name, .name, .item-summary") ?? row;
    destination.append(badge);
  }
}

function injectAdvancementChoiceAnnotations(actor, root) {
  const byItem = AdvancementChoiceAnnotationService.sheetBadges(actor);
  for (const item of actor.items) {
    const escapedId = globalThis.CSS?.escape ? CSS.escape(item.id) : item.id;
    const row = root.querySelector?.(`[data-item-id="${escapedId}"]`);
    if (!row) continue;
    row.querySelector(".cb-advancement-choice-badges")?.remove();

    const badges = byItem.get(item.id);
    if (!badges.length) continue;
    const group = document.createElement("span");
    group.className = "cb-advancement-choice-badges";
    for (const data of badges) {
      const badge = document.createElement("span");
      badge.className = `cb-advancement-choice-badge cb-badge-${data.kind ?? "choice"}`;
      badge.dataset.tooltip = badgeText(data.tooltip ?? data.label);
      const icon = document.createElement("i");
      icon.className = data.icon ?? "fa-solid fa-tag";
      icon.setAttribute("inert", "");
      badge.append(icon, document.createTextNode(badgeText(data.label)));
      group.append(badge);
    }
    const destination = row.querySelector(".item-name, .name, .item-summary") ?? row;
    destination.append(group);
  }
}

function actorFromDirectoryTarget(target) {
  const element = target instanceof HTMLElement ? target : target?.[0] ?? null;
  if (!element) return null;
  const entry = element.closest?.("[data-entry-id], [data-document-id], [data-actor-id], [data-entity-id]") ?? element;
  const id = entry.dataset?.entryId
    ?? entry.dataset?.documentId
    ?? entry.dataset?.actorId
    ?? entry.dataset?.entityId
    ?? null;
  return id ? game.actors.get(id) ?? null : null;
}

function isActorDirectoryApp(app) {
  const name = String(app?.constructor?.name ?? "");
  const classes = app?.options?.classes ?? [];
  return name.includes("ActorDirectory")
    || name.includes("ActorsDirectory")
    || (app?.collection === game.actors)
    || (classes.includes("directory") && classes.includes("actors"));
}

function injectActorDirectoryTool(_app, element) {
  if (!game.user.isGM) return;
  const root = element instanceof HTMLElement ? element : element?.[0] ?? _app?.element;
  if (!root || root.querySelector(".cb-actor-directory-tool")) return;
  const header = root.querySelector(".directory-header") ?? root.querySelector("header");
  if (!header) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cb-actor-directory-tool";
  button.innerHTML = `<i class="fa-solid fa-arrow-up-right-dots" inert></i><span>${t("CB.Common.CharacterBuilderTool")}</span>`;
  button.dataset.tooltip = t("CB.Main.OpenTheGMCharacterBuilderProgression");
  button.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    new CharacterBuilderToolApp().render({ force: true });
  });
  const actions = header.querySelector(".header-actions, .action-buttons") ?? header;
  actions.append(button);
}

function isCreationEligible(actor) {
  if (!actor || actor.type !== "character" || !actor.isOwner) return false;
  if (actor.getFlag(MODULE_ID, "isDraft") || actor.getFlag(MODULE_ID, "isLevelUpDraft")) return false;
  if (actor.getFlag(MODULE_ID, "commitSafetyLock") || actor.getFlag(MODULE_ID, "creationTransaction")) return false;
  return !actor.items.some(item => item.type === "class") || Boolean(actor.getFlag(MODULE_ID, "draftActorId"));
}

function openForActor(actor) {
  if (isCreationEligible(actor)) return openBuilder(actor);
  const eligibility = LevelUpService.eligibility(actor);
  if (LevelUpService.settings().enableEpicBoons && EpicBoonService.pending(actor)?.available
    && !eligibility.hasDraft) return openEpicBoon(actor);
  if (eligibility.ready) return openLevelUp(actor);
  return ui.notifications.warn(eligibility.reason || t("CB.Main.CharacterBuilderIsNotCurrentlyAvailable"));
}

function minimizeTargetActorSheet(actor) {
  const sheet = actor?.sheet ?? null;
  if (!sheet || typeof sheet.minimize !== "function") return;

  const HTMLElementCtor = globalThis.HTMLElement;
  const connected = HTMLElementCtor && sheet.element instanceof HTMLElementCtor && sheet.element.isConnected;
  if (sheet.rendered !== true && !connected) return;

  try {
    const result = sheet.minimize();
    if (result?.catch) result.catch(error => {
      console.warn(`${MODULE_ID} | Could not minimize the target Actor sheet before opening Character Builder.`, error);
    });
  } catch (error) {
    console.warn(`${MODULE_ID} | Could not minimize the target Actor sheet before opening Character Builder.`, error);
  }
}

function openBuilder(actor) {
  if (!actor || actor.type !== "character") return ui.notifications.error(t("CB.Main.CharacterBuilderCanOnlyBeUsed"));
  if (!actor.isOwner) return ui.notifications.error(t("CB.Common.YouDoNotOwnThisActor"));
  if (actor.getFlag(MODULE_ID, "commitSafetyLock")) return ui.notifications.error(t("CB.Main.CharacterBuilderIsLockedForThis"), { permanent: true });
  if (!isCreationEligible(actor)) return ui.notifications.warn(t("CB.Main.ThisActorHasAlreadyCompletedLevel"));
  minimizeTargetActorSheet(actor);
  CharacterBuilderApp.open(actor);
}

async function openEpicBoon(actor) {
  if (!LevelUpService.settings().enableEpicBoons) {
    return ui.notifications.warn(t("CB.Common.EpicBoonsAreDisabledByThe"));
  }
  if (!EpicBoonService.pending(actor)?.available) {
    return ui.notifications.warn(t("CB.Common.ThisActorHasNoPendingEpic"));
  }
  return EpicBoonService.claim(actor);
}

function openLevelUp(actor) {
  if (game.user.isGM && actor.getFlag(MODULE_ID, "commitSafetyLock")?.safetyBackupActorId) return recoverLevelUp(actor);
  const eligibility = LevelUpService.eligibility(actor);
  if (!eligibility.ready) return ui.notifications.warn(eligibility.reason);
  minimizeTargetActorSheet(actor);
  return LevelUpApp.open(actor);
}

async function promptCreationMode(actor) {
  const content = `
    <div class="character-builder-prompt">
      <p>${t("CB.Main.HowWouldYouLikeToCreate", { actorName: foundry.utils.escapeHTML(actor.name) })}</p>
    </div>`;

  if (globalThis.Dialog) {
    new Dialog({
      title: t("CB.Main.CreatePlayerCharacter"),
      content,
      buttons: {
        builder: {
          icon: '<i class="fa-solid fa-arrow-up-right-dots"></i>',
          label: t("CB.Main.UseCharacterBuilder"),
          callback: () => openBuilder(actor)
        },
        defaults: {
          icon: '<i class="fa-solid fa-file-pen"></i>',
          label: t("CB.Main.UseFoundryDefaults")
        }
      },
      default: "builder"
    }).render(true);
    return;
  }

  const DialogV2 = foundry.applications.api.DialogV2;
  const result = await DialogV2.wait({
    window: { title: t("CB.Main.CreatePlayerCharacter"), modal: true },
    content,
    buttons: [
      { action: "builder", label: t("CB.Main.UseCharacterBuilder"), icon: "fa-solid fa-arrow-up-right-dots" },
      { action: "defaults", label: t("CB.Main.UseFoundryDefaults"), icon: "fa-solid fa-file-pen" }
    ],
    default: "builder"
  });
  if (result === "builder") openBuilder(actor);
}

// Preserve newly enabled source slots even when configured outside CB.
Hooks.on("updateSetting", setting => {
  if (setting?.key !== "dnd5e.packSourceConfiguration" || !game.ready || !game.user?.isGM) return;
  if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) return;
  ContentSourceService.synchronizeWorldSettings().catch(error => console.warn(`${MODULE_ID} | Source priority synchronization failed.`,error));
});
