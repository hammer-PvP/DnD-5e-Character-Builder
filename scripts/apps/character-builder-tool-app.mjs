import { GlobalRestConfigApp } from "./global-rest-config-app.mjs";
import { MODULE_ID } from "../constants.mjs";
import { LevelUpService } from "../services/level-up-service.mjs";
import { EpicBoonService } from "../services/epic-boon-service.mjs";
import { ProgressionToolService } from "../services/progression-tool-service.mjs";
import { RestAccessService } from "../services/rest-access-service.mjs";
import { PartyGroupService } from "../services/party-group-service.mjs";
import { ProtectedTransactionDialogService } from "../services/protected-transaction-dialog-service.mjs";
import { t, tn } from "../utils/i18n.mjs";
import { bindIconPickers } from "../utils/icon-picker.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class CharacterBuilderToolApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.busy = false;
    this.defaultPartyGroupId = String(game.settings.get(MODULE_ID, "defaultPartyGroupId") ?? "");
    this.partyGroupId = String(options?.partyGroupId ?? this.defaultPartyGroupId ?? "");
  }

  static DEFAULT_OPTIONS = {
    id: "character-builder-tool",
    classes: ["dnd5e-character-builder", "character-builder", "character-builder-tool", "standard-form"],
    tag: "form",
    position: { width: 680, height: 720 },
    window: { title: "CB.Common.CharacterBuilderTool", resizable: true }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/character-builder-tool.hbs` }
  };

  async _prepareContext() {
    if (!game.user.isGM) throw new Error(t("CB.Common.OnlyAGMCanUseThe"));
    const settings = LevelUpService.settings();
    const mode = settings.levelUpMode;
    const epicBoonEnabled = Boolean(settings.enableEpicBoons && settings.enableGrantEpicBoons);
    const managedRestAccess = settings.gmManagedRestAccess === true;
    const partyGroups = PartyGroupService.groups();
    if (this.defaultPartyGroupId && !PartyGroupService.group(this.defaultPartyGroupId)) {
      this.defaultPartyGroupId = "";
      await game.settings.set(MODULE_ID, "defaultPartyGroupId", "");
    }
    if (this.partyGroupId && !PartyGroupService.group(this.partyGroupId)) this.partyGroupId = this.defaultPartyGroupId;
    const selectedPartyGroup = PartyGroupService.group(this.partyGroupId);
    const defaultPartyGroup = PartyGroupService.group(this.defaultPartyGroupId);
    const actors = PartyGroupService.characters(this.partyGroupId)
      .map(actor => {
        const level = LevelUpService.actorLevel(actor);
        const created = actor.items.some(item => item.type === "class");
        const hasDraft = Boolean(actor.getFlag(MODULE_ID, "levelUpDraftId") && game.actors.get(actor.getFlag(MODULE_ID, "levelUpDraftId")));
        const hpLocked = Boolean(actor.getFlag(MODULE_ID, "levelUpHitPointRoll"));
        const granted = Boolean(actor.getFlag(MODULE_ID, "levelUpGrant")?.available);
        const pendingEpicBoon = Boolean(EpicBoonService.pending(actor)?.available);
        const levelUpDisabledReason = !created
          ? t("CB.Common.CompleteCharacterCreationFirst")
          : level >= 20
            ? t("CB.Common.CharacterIsAlreadyLevel20")
            : mode === "milestone" && (hasDraft || hpLocked)
              ? t("CB.Common.FinishOrResetThePendingLevel")
              : mode === "milestone" && granted
                ? t("CB.CharacterBuilderTool.LevelUpAlreadyGranted")
                : "";
        const boonEligibility = EpicBoonService.grantEligibility(actor);
        const levelUpEligible = mode !== "free" && !levelUpDisabledReason;
        const epicBoonEligible = epicBoonEnabled && boonEligibility.eligible;
        const restEligible = managedRestAccess && RestAccessService.eligibleActor(actor);
        const restAccess = RestAccessService.state(actor);
        const shortRestAvailable = restAccess.short?.available === true;
        const longRestAvailable = restAccess.long?.available === true;
        const selectable = levelUpEligible || epicBoonEligible || restEligible;
        const disabledReason = selectable
          ? ""
          : pendingEpicBoon
            ? t("CB.Common.EpicBoonAlreadyPending")
            : levelUpDisabledReason || (epicBoonEnabled ? boonEligibility.reason : t("CB.CharacterBuilderTool.NoAvailableProgressionAction"));
        const status = pendingEpicBoon
          ? t("CB.CharacterBuilderTool.EpicBoonPending2")
          : epicBoonEligible
            ? t("CB.CharacterBuilderTool.EpicBoonReady")
            : levelUpEligible
              ? t("CB.CharacterBuilderTool.Ready")
              : restEligible
                ? t("CB.CharacterBuilderTool.RestControls")
                : disabledReason;
        return {
          id: actor.id,
          name: actor.name,
          img: actor.img,
          level,
          xp: Math.max(0, Math.trunc(Number(actor.system?.details?.xp?.value ?? 0))),
          xpRequired: Number(actor.system?.details?.xp?.max ?? 0),
          created,
          hasDraft,
          granted,
          pendingEpicBoon,
          levelUpEligible,
          epicBoonEligible,
          restEligible,
          shortRestAvailable,
          longRestAvailable,
          disabled: !selectable,
          disabledReason,
          status,
          search: actor.name.toLowerCase()
        };
      });
    return {
      mode,
      milestone: mode === "milestone",
      xpMode: mode === "xp",
      freeMode: mode === "free",
      epicBoonEnabled,
      managedRestAccess,
      actors,
      partyGroups: partyGroups.map(group => ({
        id: group.id,
        name: group.name,
        selected: group.id === this.partyGroupId,
        defaultSelected: group.id === this.defaultPartyGroupId,
        characterCount: PartyGroupService.characters(group.id).length
      })),
      hasPartyGroups: partyGroups.length > 0,
      defaultPartyGroupId: this.defaultPartyGroupId,
      defaultPartyGroupName: defaultPartyGroup?.name ?? t("CB.CharacterBuilderTool.AllCharacters"),
      selectedPartyGroupId: this.partyGroupId,
      selectedPartyGroupName: selectedPartyGroup?.name ?? t("CB.CharacterBuilderTool.AllCharacters"),
      selectedPartyIsGroup: Boolean(selectedPartyGroup),
      busy: this.busy
    };
  }

  _onRender() {
    bindIconPickers(this.element);
    const root = this.element;
    root.querySelector('[data-action="close"]')?.addEventListener("click", () => this.close());
    root.querySelector('[data-action="select-all"]')?.addEventListener("click", event => this.#selectAll(event));
    root.querySelector('[data-action="clear-selection"]')?.addEventListener("click", event => this.#clear(event));
    root.querySelector('[data-action="current-scene"]')?.addEventListener("click", event => this.#selectCurrentScene(event));
    root.querySelector('[data-default-party-group]')?.addEventListener("change", event => this.#changeDefaultPartyGroup(event));
    root.querySelector('[data-party-group]')?.addEventListener("change", event => this.#changePartyGroup(event));
    root.querySelector('[data-action="open-party-group"]')?.addEventListener("click", event => this.#openPartyGroup(event));
    root.querySelector('[data-action="apply"]')?.addEventListener("click", event => this.#applyProgression(event));
    root.querySelector('[data-action="grant-epic-boon"]')?.addEventListener("click", event => this.#grantEpicBoons(event));
    root.querySelector('[data-action="short-rest-access"]')?.addEventListener("click", event => this.#changeRestAccess(event, "short"));
    root.querySelector('[data-action="long-rest-access"]')?.addEventListener("click", event => this.#changeRestAccess(event, "long"));
    root.querySelector('[data-character-search]')?.addEventListener("input", event => this.#filter(event));
    root.querySelector('[name="totalXp"]')?.addEventListener("input", () => this.#refreshPreview());
    root.querySelectorAll('[name="actorIds"]').forEach(input => input.addEventListener("change", () => this.#refreshPreview()));
    this.#refreshPreview();
  }

  async #changeDefaultPartyGroup(event) {
    if (this.busy) return;
    const requested = String(event.currentTarget?.value ?? "");
    this.defaultPartyGroupId = PartyGroupService.group(requested)?.id ?? "";
    await game.settings.set(MODULE_ID, "defaultPartyGroupId", this.defaultPartyGroupId);
    ui.notifications.info(this.defaultPartyGroupId
      ? t("CB.CharacterBuilderTool.DefaultCharacterBuilderGroupSetTo", { name: PartyGroupService.group(this.defaultPartyGroupId)?.name ?? t("CB.CharacterBuilderTool.TheSelectedGroup") })
      : t("CB.CharacterBuilderTool.DefaultCharacterBuilderGroupClearedThe"));
    await this.render({ force: true });
  }

  async #changePartyGroup(event) {
    if (this.busy) return;
    this.partyGroupId = String(event.currentTarget?.value ?? "");
    await this.render({ force: true });
  }

  #openPartyGroup(event) {
    event.preventDefault();
    const group = PartyGroupService.group(this.partyGroupId);
    if (!group) return ui.notifications.warn(t("CB.CharacterBuilderTool.SelectADD5eGroupFirst"));
    group.sheet?.render?.(true);
  }

  #selectedRows() {
    return [...this.element.querySelectorAll('[data-actor-row]')]
      .filter(row => row.querySelector('[name="actorIds"]:checked:not(:disabled)'));
  }

  #selectedActors(kind) {
    const dataKey = kind === "epicBoon"
      ? "epicBoonEligible"
      : kind === "rest"
        ? "restEligible"
        : "levelUpEligible";
    return this.#selectedRows()
      .filter(row => row.dataset[dataKey] === "true")
      .map(row => game.actors.get(row.dataset.actorId))
      .filter(Boolean);
  }

  #visibleSelectableInputs() {
    return [...this.element.querySelectorAll('[data-actor-row]:not([hidden]) [name="actorIds"]:not(:disabled)')];
  }

  #selectAll(event) {
    event.preventDefault();
    for (const input of this.#visibleSelectableInputs()) input.checked = true;
    this.#refreshPreview();
  }

  #clear(event) {
    event.preventDefault();
    for (const input of this.element.querySelectorAll('[name="actorIds"]')) input.checked = false;
    this.#refreshPreview();
  }

  #selectCurrentScene(event) {
    event.preventDefault();
    const sceneActorIds = new Set((canvas?.scene?.tokens ?? []).map(token => token.actorId).filter(Boolean));
    for (const input of this.element.querySelectorAll('[name="actorIds"]')) {
      input.checked = !input.disabled && sceneActorIds.has(input.value);
    }
    this.#refreshPreview();
  }

  #filter(event) {
    const query = String(event.currentTarget.value ?? "").trim().toLowerCase();
    for (const row of this.element.querySelectorAll('[data-actor-row]')) {
      row.hidden = Boolean(query && !String(row.dataset.search ?? "").includes(query));
    }
  }

  #refreshPreview() {
    const progressionActors = this.#selectedActors("levelUp");
    const boonActors = this.#selectedActors("epicBoon");
    const restActors = this.#selectedActors("rest");
    const countNode = this.element.querySelector('[data-selected-count]');
    if (countNode) countNode.textContent = String(this.#selectedRows().length);

    const totalInput = this.element.querySelector('[name="totalXp"]');
    const preview = ProgressionToolService.previewXp(totalInput?.value ?? 0, progressionActors.length);
    for (const [key, value] of Object.entries({
      xpPerActor: preview.xpPerActor,
      totalDistributed: preview.totalDistributed,
      remainder: preview.remainder
    })) {
      const node = this.element.querySelector(`[data-${key.replace(/[A-Z]/g, match => `-${match.toLowerCase()}`)}]`);
      if (node) node.textContent = Number(value).toLocaleString();
    }

    const progressionIds = new Set(progressionActors.map(actor => actor.id));
    for (const row of this.element.querySelectorAll('[data-actor-row]')) {
      const actorId = row.dataset.actorId;
      const award = progressionIds.has(actorId) ? preview.xpPerActor : 0;
      const current = Number(row.dataset.currentXp ?? 0);
      const awardNode = row.querySelector('[data-actor-award]');
      const resultNode = row.querySelector('[data-actor-result]');
      if (awardNode) awardNode.textContent = `+${award.toLocaleString()}`;
      if (resultNode) resultNode.textContent = (current + award).toLocaleString();
    }

    const apply = this.element.querySelector('[data-action="apply"]');
    if (apply) {
      const xpMode = this.element.querySelector(".cb-tool-shell")?.dataset.mode === "xp";
      apply.disabled = this.busy || progressionActors.length === 0 || (xpMode && preview.xpPerActor <= 0);
    }
    const boon = this.element.querySelector('[data-action="grant-epic-boon"]');
    if (boon) boon.disabled = this.busy || boonActors.length === 0;
    this.#refreshRestActionButton("short", restActors);
    this.#refreshRestActionButton("long", restActors);
  }

  async #applyProgression(event) {
    event.preventDefault();
    if (this.busy) return;
    if (LevelUpService.settings().levelUpMode === "free") return;
    const actors = this.#selectedActors("levelUp");
    if (!actors.length) return ui.notifications.warn(t("CB.CharacterBuilderTool.SelectAtLeastOneCharacterEligible"));

    const xpMode = this.element.querySelector(".cb-tool-shell")?.dataset.mode === "xp";
    const totalXp = Math.trunc(Number(this.element.querySelector('[name="totalXp"]')?.value ?? 0));
    const preview = ProgressionToolService.previewXp(totalXp, actors.length);
    if (xpMode && preview.xpPerActor <= 0) return ui.notifications.warn(t("CB.CharacterBuilderTool.EnterEnoughXPToGrantAt"));

    const content = xpMode
      ? `<p>${t("CB.CharacterBuilderTool.DistributeXPToEachOfEligible", { xpPerActor: preview.xpPerActor.toLocaleString(), actorsCount: actors.length })}</p><p>${t("CB.CharacterBuilderTool.TotalDistributedXP", { totalDistributed: preview.totalDistributed.toLocaleString() })}<br>${t("CB.CharacterBuilderTool.UnassignedRemainderXP", { remainder: preview.remainder.toLocaleString() })}</p>`
      : `<p>${tn("CB.CharacterBuilderTool.GrantOneLevelUpToSelected", actors.length, { actorsCount: actors.length })}</p>`;
    const confirmed = await this.#confirm({
      title: xpMode ? t("CB.CharacterBuilderTool.ConfirmXPDistribution") : t("CB.CharacterBuilderTool.ConfirmLevelUpGrants"),
      content,
      yes: xpMode ? t("CB.CharacterBuilderTool.DistributeXP") : t("CB.CharacterBuilderTool.GrantLevelUps")
    });
    if (!confirmed) return;

    await this.#runBatch(async () => xpMode
      ? ProgressionToolService.distributeXp(actors, totalXp)
      : ProgressionToolService.grantLevelUps(actors), { xpMode });
  }

  async #grantEpicBoons(event) {
    event.preventDefault();
    if (this.busy) return;
    const actors = this.#selectedActors("epicBoon");
    if (!actors.length) return ui.notifications.warn(t("CB.CharacterBuilderTool.SelectAtLeastOneCharacterThat"));

    const names = actors.map(actor => `<li>${t("CB.CharacterBuilderTool.Level", { actorName: foundry.utils.escapeHTML(actor.name), actor: LevelUpService.actorLevel(actor) })}</li>`).join("");
    const early = actors.filter(actor => LevelUpService.actorLevel(actor) < 20).length;
    const warning = early
      ? `<p>${t("CB.CharacterBuilderTool.BelowLevel20TheRulesGive", { early })}</p>`
      : "";
    const confirmed = await this.#confirm({
      title: t("CB.CharacterBuilderTool.ConfirmEpicBoonGrants"),
      content: `<p>${tn("CB.CharacterBuilderTool.AreYouSureYouWantTo", actors.length, { actorsCount: actors.length })}</p><ul>${names}</ul>${warning}`,
      yes: t("CB.CharacterBuilderTool.GrantEpicBoons")
    });
    if (!confirmed) return;

    await this.#runBatch(() => ProgressionToolService.grantEpicBoons(actors), { epicBoon: true });
  }

  #refreshRestActionButton(restType) {
    const button = this.element.querySelector(`[data-action="${restType}-rest-access"]`);
    if (button) button.disabled = this.busy;
  }

  async #changeRestAccess(event, restType) {
    event.preventDefault();
    if (this.busy) return;
    try { await GlobalRestConfigApp.open(restType); } catch (error) { ui.notifications.error(error.message); }
  }

  async #runBatch(operation, { xpMode = false, epicBoon = false, restType = null, restAction = null } = {}) {
    this.busy = true;
    let refreshAfter = false;
    this.#setBusy(true);
    try {
      const result = await operation();
      const successes = result.results.filter(row => row.ok).length;
      const failures = result.results.filter(row => !row.ok);
      const summary = result.results.map(row => `${row.ok ? "✓" : "✗"} ${row.name}: ${row.message}`).join("\n");
      if (failures.length) {
        ui.notifications.warn(t("CB.CharacterBuilderTool.CharacterSUpdatedFailedSeeConsole", { successes, failuresCount: failures.length }), { permanent: true });
        console.warn(`${MODULE_ID} | Character Builder Tool partial result\n${summary}`, result);
      } else if (epicBoon) {
        ui.notifications.info(t("CB.CharacterBuilderTool.GrantedAnEpicBoonToCharacter", { successes }));
      } else if (restType) {
        ui.notifications.info(restAction === "revoke"
          ? t("CB.CharacterBuilderTool.RevokedFromCharacterS", { restType: RestAccessService.label(restType), successes })
          : t("CB.CharacterBuilderTool.GrantedToCharacterS", { restType: RestAccessService.label(restType), successes }));
      } else {
        ui.notifications.info(xpMode
          ? t("CB.CharacterBuilderTool.DistributedXPToCharacterS", { xpPerActor: result.xpPerActor.toLocaleString(), successes })
          : t("CB.CharacterBuilderTool.GrantedLevelUpToCharacterS", { successes }));
      }
      refreshAfter = true;
    } catch (error) {
      console.error(`${MODULE_ID} | Character Builder Tool failed.`, error);
      ui.notifications.error(error.message, { permanent: true });
    } finally {
      this.busy = false;
      this.#setBusy(false);
      if (refreshAfter) await this.render({ force: true });
    }
  }

  #setBusy(busy) {
    this.element?.classList.toggle("busy", busy);
    this.element?.querySelectorAll("button, input, select").forEach(control => {
      if (busy) control.dataset.cbWasDisabled = control.disabled ? "true" : "false";
      control.disabled = busy || control.dataset.cbWasDisabled === "true";
      if (!busy) delete control.dataset.cbWasDisabled;
    });
  }

  async #confirm({ title, content, yes }) {
    const key = `character-builder-tool-confirm:${String(title ?? "confirm").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return ProtectedTransactionDialogService.confirm({
      key,
      matchClass: "cb-character-builder-tool-confirm-dialog",
      dialogOptions: {
        classes: ["dnd5e-character-builder", "character-builder", "cb-protected-transaction-dialog", "cb-character-builder-tool-confirm-dialog"],
        window: { title, modal: true },
        content,
        yes: { label: yes, icon: "fa-solid fa-check" },
        no: { label: t("CB.Common.Cancel"), icon: "fa-solid fa-xmark" }
      },
      fallback: () => Dialog.confirm({ title, content, yes: () => true, no: () => false, defaultYes: false })
    });
  }
}
