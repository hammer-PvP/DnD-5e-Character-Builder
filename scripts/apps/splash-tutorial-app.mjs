import { MODULE_ID } from "../constants.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { t } from "../utils/i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const ASSET = name => `modules/${MODULE_ID}/assets/tutorial/${name}`;

function ownsWizardActor() {
  const ownerLevel = CONST.DOCUMENT_OWNERSHIP_LEVELS?.OWNER ?? 3;
  return game.actors.contents.some(actor => actor.type === "character"
    && actor.testUserPermission(game.user, ownerLevel)
    && actor.items.some(item => item.type === "class"
      && String(item.system?.identifier ?? item.name ?? "").trim().toLowerCase() === "wizard"));
}

function gmPages() {
  return [
    {
      id: "create",
      eyebrow: t("CB.SplashTutorial.CREATEPLAYERCHARACTERS"),
      title: t("CB.SplashTutorial.StartFromTheGoldButton"),
      image: ASSET("start-character.png"),
      alt: t("CB.SplashTutorial.ANewPlayerCharacterSheetWith"),
      text: t("CB.SplashTutorial.WhenCharacterBuilderIsActiveA"),
      bullets: [
        t("CB.SplashTutorial.OpenTheActorAndUseThe"),
        t("CB.SplashTutorial.TheBuilderHandlesOriginsSpeciesClass"),
        t("CB.SplashTutorial.TheLiveActorIsUpdatedOnly")
      ]
    },
    {
      id: "grant",
      eyebrow: t("CB.SplashTutorial.GMPROGRESSION"),
      title: t("CB.SplashTutorial.GrantLevelUpsIndividuallyOrIn"),
      image: ASSET("grant-level-ups.png"),
      alt: t("CB.SplashTutorial.CharacterBuilderToolTheGrantLevel"),
      text: t("CB.SplashTutorial.LevelUpsCanBeGrantedFrom"),
      bullets: [
        t("CB.SplashTutorial.UseTheActorControlForAn"),
        t("CB.SplashTutorial.UseCharacterBuilderToolToSelect"),
        t("CB.SplashTutorial.AfterAGrantTheLevelUp")
      ]
    },
    {
      id: "rests",
      eyebrow: t("CB.SplashTutorial.CHARACTERKEEPER"),
      title: t("CB.SplashTutorial.ClassAwareRestManagement"),
      image: ASSET("rest-management.png"),
      alt: t("CB.SplashTutorial.CharacterKeeperShowingAnOptionalWeapon"),
      text: t("CB.SplashTutorial.CharacterKeeperOpensBeforeAShort"),
      bullets: [
        t("CB.SplashTutorial.OnlyActionsRelevantToThatActor"),
        t("CB.SplashTutorial.PlayersMayMakeAChangeOr"),
        t("CB.SplashTutorial.NormalRecoverySlotsUsesDiceAnd")
      ]
    },
    {
      id: "transactions",
      eyebrow: t("CB.SplashTutorial.PROTECTEDTRANSACTIONS"),
      title: t("CB.SplashTutorial.SafeUpdatesToTheLiveActor"),
      image: ASSET("protected-transaction.png"),
      alt: t("CB.SplashTutorial.ApplyingLevelUpProtectedTransactionOverlay"),
      text: t("CB.SplashTutorial.CreationLevelUpAndKeeperCommits"),
      bullets: [
        t("CB.SplashTutorial.TheInterfaceIsLockedWhileCompleted"),
        t("CB.SplashTutorial.DuplicateSubmissionsAndConflictingInteractionsAre"),
        t("CB.SplashTutorial.TheLiveActorIsChangedOnly")
      ]
    },
    {
      id: "sources",
      eyebrow: t("CB.SplashTutorial.CONTENTANDHELP"),
      title: t("CB.SplashTutorial.ChooseSourcesAndReopenThisGuide"),
      text: t("CB.SplashTutorial.AvailableClassesFeatsSpellsSpeciesBackgrounds"),
      bullets: [
        t("CB.SplashTutorial.PlayersHandbook2024AndSRD5"),
        t("CB.SplashTutorial.ConfigureContentSourcesOpensDD5es"),
        t("CB.SplashTutorial.ThisTutorialCanBeOpenedAgain")
      ]
    }
  ];
}

function playerPages() {
  const pages = [
    {
      id: "create",
      eyebrow: t("CB.SplashTutorial.STARTYOURCHARACTER"),
      title: t("CB.SplashTutorial.UseTheGoldButtonOnYour"),
      image: ASSET("start-character.png"),
      alt: t("CB.SplashTutorial.ANewPlayerCharacterSheetWith"),
      text: t("CB.SplashTutorial.OpenThePlayerCharacterActorAssigned"),
      bullets: [
        t("CB.SplashTutorial.TheGuidedFlowCoversYourOrigin"),
        t("CB.SplashTutorial.YourSheetIsFilledOnlyAfter"),
        t("CB.SplashTutorial.UseTheCharacterBuilderLauncherInstead")
      ]
    },
    {
      id: "level-up",
      eyebrow: t("CB.SplashTutorial.LEVELUP"),
      title: t("CB.SplashTutorial.LookForTheLevelUpArrow"),
      image: ASSET("level-up-ready.png"),
      alt: t("CB.SplashTutorial.ACompletedCharacterSheetShowingThe"),
      text: t("CB.SplashTutorial.WhenTheGMGrantsALevel"),
      bullets: [
        t("CB.SplashTutorial.ClickItToChooseTheClass"),
        t("CB.SplashTutorial.TheFlowReviewsHitPointsClass"),
        t("CB.SplashTutorial.WhenAllowedByTheGMThe")
      ]
    },
    {
      id: "rests",
      eyebrow: t("CB.SplashTutorial.SHORTANDLONGRESTS"),
      title: t("CB.SplashTutorial.CharacterKeeperShowsOptionalActions"),
      image: ASSET("rest-management.png"),
      alt: t("CB.SplashTutorial.CharacterKeeperShowingAnOptionalClass"),
      text: t("CB.SplashTutorial.IfYourCharacterHasSomethingOptional"),
      bullets: [
        t("CB.SplashTutorial.MakeAnyClassRelatedChangeYou"),
        t("CB.SplashTutorial.UseContinueShortRestOrContinue"),
        t("CB.SplashTutorial.DD5eStillHandlesNormalRecovery")
      ]
    }
  ];

  if (ownsWizardActor()) {
    pages.push({
      id: "wizard",
      eyebrow: t("CB.SplashTutorial.WIZARDSPELLBOOK"),
      title: t("CB.SplashTutorial.ScribeEligibleSpellScrolls"),
      image: ASSET("wizard-spellbook.png"),
      alt: t("CB.SplashTutorial.AWizardCharacterSheetShowingThe"),
      text: t("CB.SplashTutorial.WizardsReceiveASpellbookManagementButton"),
      bullets: [
        t("CB.SplashTutorial.OpenItToReviewEligibleSpell"),
        t("CB.SplashTutorial.CostTimeCheckRequirementsAndConsequences"),
        t("CB.SplashTutorial.NothingIsConsumedUntilTheProtected")
      ]
    });
  }

  return pages;
}

export class SplashTutorialApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance = null;

  constructor({ pageIndex = 0, parentApp = null, options = {} } = {}) {
    super(options);
    this.pageIndex = Math.max(0, Number(pageIndex) || 0);
    this.parentApp = parentApp;
    this.modalStackToken = null;
  }

  static DEFAULT_OPTIONS = {
    id: "character-builder-splash-tutorial",
    classes: ["dnd5e-character-builder", "character-builder", "splash-tutorial-app", "standard-form"],
    tag: "form",
    position: { width: 940, height: 780 },
    window: { title: "CB.SplashTutorial.CharacterBuilderTutorial", resizable: true }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/splash-tutorial.hbs` }
  };

  static open({ pageIndex = 0, parentApp = null } = {}) {
    const existing = this.#instance;
    if (existing && !existing._stateIsClosing) {
      existing.pageIndex = Math.max(0, Number(pageIndex) || 0);
      existing.parentApp ??= parentApp;
      existing.render({ force: true });
      existing.bringToFront?.();
      return existing;
    }
    const app = new this({ pageIndex, parentApp });
    this.#instance = app;
    if (parentApp) {
      ModalStackService.renderChild(parentApp, app, { force: true }, {
        label: t("CB.SplashTutorial.CharacterBuilderTutorial"),
        message: t("CB.SplashTutorial.FinishOrCloseTheTutorialTo")
      });
    } else {
      app.render({ force: true });
    }
    return app;
  }

  get pages() {
    return game.user.isGM ? gmPages() : playerPages();
  }

  async _prepareContext() {
    const pages = this.pages;
    this.pageIndex = Math.min(Math.max(0, this.pageIndex), Math.max(0, pages.length - 1));
    const page = pages[this.pageIndex];
    return {
      page,
      pageIndex: this.pageIndex,
      pageNumber: this.pageIndex + 1,
      pageCount: pages.length,
      first: this.pageIndex === 0,
      last: this.pageIndex === pages.length - 1,
      roleLabel: game.user.isGM ? t("CB.SplashTutorial.GameMasterGuide") : t("CB.SplashTutorial.PlayerGuide"),
      suppressed: Boolean(game.user.getFlag(MODULE_ID, "tutorialSuppressed")),
      steps: pages.map((entry, index) => ({
        id: entry.id,
        index,
        active: index === this.pageIndex,
        complete: index < this.pageIndex
      }))
    };
  }

  _onRender() {
    if (this.parentApp) {
      this.modalStackToken ??= ModalStackService.beginRoot(this, {
        ownerApp: this.parentApp,
        ownerElement: this.parentApp?.element,
        label: t("CB.SplashTutorial.CharacterBuilderTutorial"),
        message: t("CB.SplashTutorial.FinishOrCloseTheTutorialTo")
      });
    }
    const root = this.element;
    root.querySelector('[data-action="back"]')?.addEventListener("click", event => {
      event.preventDefault();
      if (this.pageIndex <= 0) return;
      this.pageIndex -= 1;
      this.render({ force: true });
    });
    root.querySelector('[data-action="next"]')?.addEventListener("click", event => {
      event.preventDefault();
      if (this.pageIndex >= this.pages.length - 1) return;
      this.pageIndex += 1;
      this.render({ force: true });
    });
    root.querySelectorAll('[data-action="go-to-page"]').forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();
        this.pageIndex = Math.max(0, Number(button.dataset.pageIndex) || 0);
        this.render({ force: true });
      });
    });
    root.querySelector('[data-action="finish"]')?.addEventListener("click", event => this.#finish(event));
  }

  async #finish(event) {
    event.preventDefault();
    const suppress = Boolean(this.element.querySelector('[name="tutorialSuppressed"]')?.checked);
    await game.user.setFlag(MODULE_ID, "tutorialSuppressed", suppress);
    await this.close();
  }

  async _onClose(options = {}) {
    if (this.modalStackToken) {
      ModalStackService.end(this.modalStackToken, { closeDescendants: true });
      this.modalStackToken = null;
    }
    SplashTutorialApp.#instance = null;
    return super._onClose(options);
  }
}
