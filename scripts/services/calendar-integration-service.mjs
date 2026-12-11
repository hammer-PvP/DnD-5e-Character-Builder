/** Read-only integration with the D&D5e world calendar. Never enables or changes GM settings. */
export class CalendarIntegrationService {
  static status() {
    const fail = (code, reason) => ({ active: false, code, reason, label: "Unavailable" });
    try {
      const settings = game.settings.get("dnd5e", "calendarConfig");
      if (settings?.enabled !== true) return fail("disabled", "Enable the native D&D5e calendar in Calendar Configuration.");
      const id = game.settings.get("dnd5e", "calendar");
      const registry = CONFIG.DND5E?.calendar;
      const selected = registry?.calendars?.find?.(entry => entry.value === id);
      if (!selected) return fail("invalid-selection", "Select a valid D&D5e world calendar in Calendar Configuration.");
      if (!registry.application) return fail("unavailable", "The native calendar application is unavailable.");
      const calendar = game.time?.calendar;
      const worldTime = game.time?.worldTime;
      if (!calendar || typeof calendar.timeToComponents !== "function" || !Number.isFinite(worldTime)) return fail("unavailable", "The selected calendar or World Time is unavailable. Reload the world after configuring the calendar.");
      const configured = CONFIG.time?.worldCalendarConfig;
      // The native setup stores the selected config directly. Reject a known
      // different registered calendar (e.g. a pending reload), not a cloned config.
      const other = registry.calendars.some(entry => entry.value !== id && entry.config === configured && configured !== selected.config);
      if ((configured && other) || (selected.class && !(calendar instanceof selected.class))) return fail("reload", "The selected calendar has not been loaded. Reload the world before using Global Rest.");
      const day = calendar.days;
      const positive = value => Number.isInteger(value) && value > 0;
      if (!positive(day?.hoursPerDay) || !positive(day?.minutesPerHour) || !positive(day?.secondsPerMinute)) return fail("invalid-clock", "The selected calendar has invalid day or clock units.");
      const components = calendar.timeToComponents(worldTime);
      const inRange = (value, limit) => Number.isFinite(value) && value >= 0 && value < limit;
      if (!components || !inRange(components.hour, day.hoursPerDay) || !inRange(components.minute, day.minutesPerHour) || !inRange(components.second, day.secondsPerMinute) || !Number.isInteger(components.year) || !Number.isInteger(components.day)) return fail("invalid-clock", "World Time cannot be converted to valid native calendar date and time components.");
      return { active: true, code: "active", reason: "", id, label: game.i18n?.localize?.(selected.label) ?? selected.label ?? id,
        calendar, worldTime, components, manualRecovery: globalThis.dnd5e?.settings?.calendarConfig?.manualRecovery ?? (settings.dailyRecovery === "manual") };
    } catch (_error) { return fail("unavailable", "The native D&D5e calendar could not be read. Check Calendar Configuration and reload the world."); }
  }

  static requireActive(expectedId = null) {
    const state = this.status();
    if (!state.active) throw new Error(`Calendar Configuration Required: ${state.reason}`);
    if (expectedId && state.id !== expectedId) throw new Error("The world calendar changed after this global rest was granted. Restore the original calendar or ask the GM to resolve the pending event.");
    return state;
  }

  static async openConfiguration() {
    if (!game.user?.isGM) throw new Error("Only a GM can configure the world calendar.");
    const Menu = game.settings.menus?.get?.("dnd5e.calendarConfiguration")?.type;
    if (typeof Menu !== "function") throw new Error("Open Game Settings > Configure Settings > D&D5e > Calendar Configuration.");
    const app = new Menu();
    await app.render({ force: true });
    return app;
  }
}
