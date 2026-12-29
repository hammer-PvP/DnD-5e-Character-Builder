import { t } from "../utils/i18n.mjs";
/** Read-only integration with the D&D5e world calendar. Never enables or changes GM settings. */
export class CalendarIntegrationService {
  static status() {
    const fail = (code, reason) => ({ active: false, code, reason, label: t("CB.Common.Unavailable") });
    try {
      const settings = game.settings.get("dnd5e", "calendarConfig");
      if (settings?.enabled !== true) return fail("disabled", t("CB.CalendarIntegration.EnableTheNativeDD5eCalendar"));
      const id = game.settings.get("dnd5e", "calendar");
      const registry = CONFIG.DND5E?.calendar;
      const selected = registry?.calendars?.find?.(entry => entry.value === id);
      if (!selected) return fail("invalid-selection", t("CB.CalendarIntegration.SelectAValidDD5eWorld"));
      if (!registry.application) return fail("unavailable", t("CB.CalendarIntegration.TheNativeCalendarApplicationIsUnavailable"));
      const calendar = game.time?.calendar;
      const worldTime = game.time?.worldTime;
      if (!calendar || typeof calendar.timeToComponents !== "function" || !Number.isFinite(worldTime)) return fail("unavailable", t("CB.CalendarIntegration.TheSelectedCalendarOrWorldTime"));
      const configured = CONFIG.time?.worldCalendarConfig;
      // The native setup stores the selected config directly. Reject a known
      // different registered calendar (e.g. a pending reload), not a cloned config.
      const other = registry.calendars.some(entry => entry.value !== id && entry.config === configured && configured !== selected.config);
      if ((configured && other) || (selected.class && !(calendar instanceof selected.class))) return fail("reload", t("CB.CalendarIntegration.TheSelectedCalendarHasNotBeen"));
      const day = calendar.days;
      const positive = value => Number.isInteger(value) && value > 0;
      if (!positive(day?.hoursPerDay) || !positive(day?.minutesPerHour) || !positive(day?.secondsPerMinute)) return fail("invalid-clock", t("CB.CalendarIntegration.TheSelectedCalendarHasInvalidDay"));
      const components = calendar.timeToComponents(worldTime);
      const inRange = (value, limit) => Number.isFinite(value) && value >= 0 && value < limit;
      if (!components || !inRange(components.hour, day.hoursPerDay) || !inRange(components.minute, day.minutesPerHour) || !inRange(components.second, day.secondsPerMinute) || !Number.isInteger(components.year) || !Number.isInteger(components.day)) return fail("invalid-clock", t("CB.CalendarIntegration.WorldTimeCannotBeConvertedTo"));
      return { active: true, code: "active", reason: "", id, label: game.i18n?.localize?.(selected.label) ?? selected.label ?? id,
        calendar, worldTime, components, manualRecovery: globalThis.dnd5e?.settings?.calendarConfig?.manualRecovery ?? (settings.dailyRecovery === "manual") };
    } catch (_error) { return fail("unavailable", t("CB.CalendarIntegration.TheNativeDD5eCalendarCould")); }
  }

  static requireActive(expectedId = null) {
    const state = this.status();
    if (!state.active) throw new Error(t("CB.CalendarIntegration.CalendarConfigurationRequired", { reason: state.reason }));
    if (expectedId && state.id !== expectedId) throw new Error(t("CB.CalendarIntegration.TheWorldCalendarChangedAfterThis"));
    return state;
  }

  static async openConfiguration() {
    if (!game.user?.isGM) throw new Error(t("CB.CalendarIntegration.OnlyAGMCanConfigureThe"));
    const Menu = game.settings.menus?.get?.("dnd5e.calendarConfiguration")?.type;
    if (typeof Menu !== "function") throw new Error(t("CB.CalendarIntegration.OpenGameSettingsConfigureSettingsD"));
    const app = new Menu();
    await app.render({ force: true });
    return app;
  }
}
