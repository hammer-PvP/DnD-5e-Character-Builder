import { advancementError, lockedError } from "../utils/errors.mjs";
import { CalendarIntegrationService } from "./calendar-integration-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { RestAccessService } from "./rest-access-service.mjs";

/** One active GM coordinates a durable global rest event. Never automatically
 * repeat an ambiguous world-clock update after a crash. */
export class GlobalRestService {
  static KEY = "globalRestEvent";
  static #running = false;
  static settings() {
    const raw = game.settings.get(MODULE_ID, "settings")?.restManagement ?? {};
    const integer = (v, fallback, min, max) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : fallback;
    return { shortMinutes: integer(raw.shortMinutes, 60, 1, 10080), longMinutes: integer(raw.longMinutes, 480, 1, 10080),
      startHour: integer(raw.startHour, 6, 0, 23) };
  }
  static actors() { return Array.from(game.actors ?? []).filter(actor => RestAccessService.eligibleActor(actor)); }
  static current() { return game.settings.get(MODULE_ID, this.KEY) ?? null; }
  static #assertGM() {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) throw new Error("Only the active GM may coordinate a global rest.");
    if (!RestAccessService.enabled()) throw new Error("GM-Managed Rest Availability is disabled.");
    if (game.modules?.get?.("rest-recovery")?.active) throw new Error("Disable Rest Recovery before granting a global rest.");
  }
  static plan(type, mode, worldTime, settings, calendar) {
    if (!["short", "long"].includes(type)) throw new Error("Invalid rest type.");
    const allowed = type === "short" ? ["duration", "none"] : ["duration", "newDay", "none"];
    if (!allowed.includes(mode)) throw advancementError("Invalid time advancement mode.");
    if (!Number.isFinite(worldTime)) throw new Error("World Time is unavailable.");
    const duration = type === "short" ? settings.shortMinutes : settings.longMinutes;
    if (!Number.isInteger(duration) || duration <= 0) throw new Error("Invalid rest duration.");
    let seconds = mode === "none" ? 0 : duration * 60;
    if (mode === "newDay") {
      const c = calendar?.timeToComponents?.(worldTime + seconds);
      const days = calendar?.days;
      if (!c || !days || !Number.isFinite(c.hour) || !Number.isFinite(c.minute) || !Number.isFinite(c.second)) throw new Error("Native calendar time components are unavailable.");
      const hourSeconds = days.minutesPerHour * days.secondsPerMinute;
      const daySeconds = days.hoursPerDay * hourSeconds;
      if (!Number.isFinite(daySeconds) || daySeconds <= 0 || settings.startHour >= days.hoursPerDay) throw new Error("Start of day is incompatible with this calendar.");
      const elapsed = c.hour * hourSeconds + c.minute * days.secondsPerMinute + c.second;
      const offset = ((settings.startHour * hourSeconds - elapsed) % daySeconds + daySeconds) % daySeconds;
      seconds += offset;
    }
    return { duration, seconds, from: worldTime, to: worldTime + seconds, mode };
  }
  static async grant(type, mode, { foodProvided = false, drinksProvided = false } = {}) {
    this.#assertGM();
    CalendarIntegrationService.requireActive();
    if (this.#running) throw new Error("A global rest is already in progress.");
    this.#running = true;
    try {
      const previous = this.current();
      if (previous?.id && previous.phase !== "complete") throw new Error("The previous global rest is incomplete. Resume it before creating another event.");
      const actors = this.actors();
      if (!actors.length) throw new Error("No eligible Player Characters.");
      const clock = CalendarIntegrationService.requireActive();
      const plan = this.plan(type, mode, clock.worldTime, this.settings(), clock.calendar);
      let event = { id: foundry.utils.randomID(24), type, ...plan, calendarId: clock.id, phase: "prepared", actorIds: actors.map(a=>a.id),
        foodProvided: type === "long" && foodProvided === true, drinksProvided: type === "long" && drinksProvided === true,
        createdBy: game.user.id, createdAt: Date.now(), granted: [], skipped: [] };
      await this.#save(event);
      event = { ...event, phase: "advancing" };
      await this.#save(event);
      const beforeAdvance = CalendarIntegrationService.requireActive(event.calendarId);
      if (beforeAdvance.worldTime !== event.from) throw new Error("World Time changed while preparing the global rest. No additional advance was made.");
      if (plan.seconds) await game.time.advance(plan.seconds);
      if (Number(game.time.worldTime) !== plan.to) throw lockedError("World Time did not reach the planned value. Global rest is safety-locked for GM review.");
      event = { ...event, phase: "granting" };
      await this.#save(event);
      return await this.#finish(event);
    } finally { this.#running = false; }
  }
  static async resume() {
    this.#assertGM();
    CalendarIntegrationService.requireActive();
    if (this.#running) throw new Error("A global rest is already in progress.");
    this.#running = true;
    try {
      let event = this.current();
      if (!event?.id || event.phase === "complete") throw new Error("No incomplete global rest.");
      CalendarIntegrationService.requireActive(event.calendarId);
      if (event.phase === "prepared" && Number(game.time.worldTime) === event.from) {
        event = { ...event, phase: "advancing" }; await this.#save(event);
        const beforeAdvance = CalendarIntegrationService.requireActive(event.calendarId);
        if (beforeAdvance.worldTime !== event.from) throw new Error("World Time changed while resuming the global rest. No additional advance was made.");
        if (event.seconds) await game.time.advance(event.seconds);
      }
      // If the operation died in the clock-write window, do not retry it.
      // The active GM must confirm clock state via the planned endpoint.
      if (event.phase === "advancing" && Number(game.time.worldTime) === event.to) {
        event = { ...event, phase: "granting" }; await this.#save(event);
      }
      if (event.phase !== "granting") throw new Error(`Uncertain clock state for global rest ${event.id}; expected World Time ${event.to}. Review before proceeding. No automatic second advance was made.`);
      return await this.#finish(event);
    } finally { this.#running = false; }
  }
  static async #finish(event) {
    CalendarIntegrationService.requireActive(event.calendarId);
    const done = new Set(event.granted ?? []);
    const skipped = new Set(event.skipped ?? []);
    for (const id of event.actorIds) {
      CalendarIntegrationService.requireActive(event.calendarId);
      if (done.has(id) || skipped.has(id)) continue;
      const actor = game.actors.get(id);
      if (!RestAccessService.eligibleActor(actor)) throw new Error(`Player Character ${id} is no longer eligible. Global rest remains incomplete.`);
      const entry = RestAccessService.entry(actor, event.type);
      if (entry?.eventId !== event.id) {
        const grant = await RestAccessService.grant(actor, event.type, { eventId: event.id, scope: "global", duration: event.duration, calendarId: event.calendarId ?? null,
          worldTimeFrom: event.from, worldTimeTo: event.to, timeMode: event.mode,
          foodProvided: event.foodProvided, drinksProvided: event.drinksProvided });
        if (!grant) {
          // A protected Actor keeps its original authorization and journal.
          // Other characters and the world's time must not be held hostage.
          skipped.add(id);
          event = { ...event, skipped: [...skipped] };
          await this.#save(event);
          continue;
        }
      }
      done.add(id);
      event = { ...event, granted: [...done] };
      await this.#save(event);
      actor.sheet?.render?.(false);
    }
    event = { ...event, phase: "complete", completedAt: Date.now() };
    await this.#save(event);
    return event;
  }
  static async #save(event) { await game.settings.set(MODULE_ID, this.KEY, event); }
}
