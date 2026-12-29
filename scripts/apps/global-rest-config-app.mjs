import { MODULE_ID } from "../constants.mjs";
import { GlobalRestService } from "../services/global-rest-service.mjs";
import { CalendarIntegrationService } from "../services/calendar-integration-service.mjs";
import { RestAccessService } from "../services/rest-access-service.mjs";
import { t, tn } from "../utils/i18n.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export function formatRestDuration(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(value / 60), m = value % 60;
  return [h ? tn("CB.Duration.Hours", h, { count: h }) : "", m || !h ? tn("CB.Duration.Minutes", m, { count: m }) : ""].filter(Boolean).join(" ");
}
export class GlobalRestConfigApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;
  static DEFAULT_OPTIONS = { id: "cb-global-rest-config", classes: ["dnd5e-character-builder", "character-builder", "cb-global-rest-config", "standard-form"], tag: "form", position: { width: 470, height: "auto" }, window: { title: "CB.GlobalRestConfig.GlobalRest", resizable: true } };
  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/global-rest-config.hbs` } };
  constructor(type, options = {}) { super(options); this.type = type === "long" ? "long" : "short"; this.busy = false; this.mode = "duration"; this.foodProvided = false; this.drinksProvided = false; }
  static async open(type) {
    if (!game.user.isGM) throw new Error(t("CB.GlobalRestConfig.OnlyAGMCanGrantGlobal"));
    if (this.instance?.busy) return;
    if (this.instance?.rendered) await this.instance.close();
    this.instance = new this(type, { window: { title: t("CB.GlobalRestConfig.Global2", { type: RestAccessService.label(type) }) } });
    await this.instance.render({ force: true });
  }
  async _prepareContext() {
    const clock = CalendarIntegrationService.status(), actors = GlobalRestService.actors(), settings = GlobalRestService.settings();
    const event = GlobalRestService.current(), pending = Boolean(event?.id && event.phase !== "complete");
    const protectedActors = actors.filter(a => RestAccessService.globalReplacementBlocked(a));
    const reasons = [];
    if (!clock.active) reasons.push(clock.reason);
    if (!actors.length) reasons.push(t("CB.Common.NoEligiblePlayerCharacters"));
    if (!RestAccessService.enabled()) reasons.push(t("CB.Common.GMManagedRestAvailabilityIsDisabled"));
    if (game.users?.activeGM && game.users.activeGM.id !== game.user.id) reasons.push(t("CB.GlobalRestConfig.OnlyTheActiveGMMayGrant"));
    if (game.modules?.get?.("rest-recovery")?.active) reasons.push(t("CB.Common.DisableRestRecoveryBeforeGrantingA"));
    const canResume = pending && !this.busy && reasons.length === 0;
    if (pending) reasons.push(t("CB.GlobalRestConfig.AnIncompleteGlobalRestMustBe"));
    const protectedNotice = protectedActors.length ? t("CB.GlobalRestConfig.ProtectedRestSessionsWillBeKept", { protectedActors: protectedActors.map(a=>a.name).join(", ") }) : "";
    const duration = formatRestDuration(this.type === "long" ? settings.longMinutes : settings.shortMinutes);
    return { long: this.type === "long", label: RestAccessService.label(this.type), duration, clock, count: actors.length, reasons, protectedNotice, pending, canResume, busy: this.busy, disabled: this.busy || reasons.length > 0, foodProvided: this.foodProvided, drinksProvided: this.drinksProvided, durationMode: this.mode === "duration", noneMode: this.mode === "none", newDayMode: this.mode === "newDay" };
  }
  _onRender() {
    const root = this.element;
    const remember = () => { this.mode = root.querySelector('[name="mode"]:checked')?.value ?? this.mode; this.foodProvided = !!root.querySelector('[name="foodProvided"]')?.checked; this.drinksProvided = !!root.querySelector('[name="drinksProvided"]')?.checked; };
    root.addEventListener("change", remember);
    const run = async (resume = false) => {
      if (this.busy) return; remember(); this.busy = true;
      for (const el of root.querySelectorAll("button, input")) el.disabled = true;
      try {
        const result = resume ? await GlobalRestService.resume() : await GlobalRestService.grant(this.type, this.mode, { foodProvided: this.foodProvided, drinksProvided: this.drinksProvided });
        ui.notifications.info(t("CB.GlobalRestConfig.GrantedToPlayerCharacters", { type: RestAccessService.label(result.type), grantedCount: result.granted.length }));
        if (result.skipped?.length) ui.notifications.warn(t("CB.GlobalRestConfig.KeptProtectedRestSessionsForReview", { skipped: result.skipped.map(id=>game.actors.get(id)?.name ?? id).join(", ") }), { permanent: true });
        this.busy = false; await this.close();
      } catch (error) { this.busy = false; ui.notifications.error(error.message, { permanent: true }); await this.render({ force: true }); }
    };
    root.querySelector('[data-action="grant"]')?.addEventListener("click", () => run());
    root.querySelector('[data-action="resume"]')?.addEventListener("click", () => run(true));
    root.querySelector('[data-action="cancel"]')?.addEventListener("click", () => { if (!this.busy) this.close(); });
    root.querySelector('[data-action="refresh"]')?.addEventListener("click", () => { remember(); this.render({ force: true }); });
    root.querySelector('[data-action="calendar"]')?.addEventListener("click", async () => { try { await CalendarIntegrationService.openConfiguration(); } catch (error) { ui.notifications.warn(error.message); } });
  }
}
