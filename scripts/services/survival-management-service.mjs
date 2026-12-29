import { lockedError } from "../utils/errors.mjs";
import { MODULE_ID } from "../constants.mjs";
import { CalendarIntegrationService } from "./calendar-integration-service.mjs";
import { RestSessionService } from "./rest-session-service.mjs";
import { t, tn } from "../utils/i18n.mjs";

/** Day-based survival ledger. World calendar, not rest count, is authoritative. */
export class SurvivalManagementService {
  static FLAG = "survivalManagement";
  static settings() {
    const raw = game.settings.get(MODULE_ID, "settings")?.survivalManagement ?? {};
    const integer = (v, fallback, min, max) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : fallback;
    return Object.fromEntries([["nutrition",4],["hydration",0]].map(([key, grace]) => [key, {
      enabled: raw[key]?.enabled === true, grace: integer(raw[key]?.grace, grace, 0, 365), penalty: integer(raw[key]?.penalty, 1, 1, 6)
    }]));
  }
  static applies(session) {
    return session?.restType === "long" && session.grant?.scope === "global" && (session.survivalPlan != null || Object.values(this.settings()).some(s=>s.enabled));
  }
  static dayAt(calendar, time) {
    if (!Number.isFinite(time)) throw new Error(t("CB.SurvivalManagement.InvalidSurvivalEventTime"));
    const d = calendar.days;
    const c = calendar.timeToComponents(time);
    const span = d.hoursPerDay * d.minutesPerHour * d.secondsPerMinute;
    const elapsed = (c.hour * d.minutesPerHour + c.minute) * d.secondsPerMinute + c.second;
    if (!Number.isFinite(time) || !Number.isFinite(span) || span <= 0 || !Number.isFinite(elapsed)) throw new Error(t("CB.SurvivalManagement.CannotResolveTheSurvivalCalendarDay"));
    return Math.floor((time - elapsed + 0.000001) / span);
  }
  static total(actor) { return Math.max(0, Math.min(6, Number(actor.system?.attributes?.exhaustion) || 0)); }
  static state(actor, totalOverride = this.total(actor)) {
    const raw = actor.getFlag(MODULE_ID, this.FLAG) ?? {};
    const result = { calendarId: raw.calendarId ?? null, lastEventId: raw.lastEventId ?? null, ...Object.fromEntries(["nutrition","hydration"].map(k=>[k, {
      day: Number.isInteger(raw[k]?.day) ? raw[k].day : null,
      days: Math.max(0, Number(raw[k]?.days) || 0), levels: Math.max(0, Number(raw[k]?.levels) || 0), satisfied: raw[k]?.satisfied === true
    }])) };
    // An external recovery or GM correction may reduce total exhaustion. Never
    // recreate removed levels. Attribute unknown reductions to tracked causes.
    let excess = Math.max(0, result.nutrition.levels + result.hydration.levels - totalOverride);
    for (const k of ["nutrition","hydration"]) { const n = Math.min(result[k].levels, excess); result[k].levels -= n; excess -= n; }
    return result;
  }
  static status(actor) {
    const settings = this.settings(), state = this.state(actor), total = this.total(actor);
    const rows = ["nutrition", "hydration"].filter(key => settings[key].enabled).map(key => {
      const rule = settings[key], row = state[key];
      const severity = row.days > rule.grace ? "deprived" : row.days > 0 ? "risk" : "healthy";
      return {key, name:key === "nutrition" ? t("CB.Common.Nutrition") : t("CB.Common.Hydration"), days:row.days, levels:row.levels,
        text:tn(key === "nutrition" ? "CB.Survival.DaysWithoutFood" : "CB.Survival.DaysWithoutDrinks", row.days, { count: row.days }),
        severity, label:severity === "deprived" ? (key === "nutrition" ? t("CB.SurvivalManagement.Malnourished") : t("CB.SurvivalManagement.Dehydrated")) : severity === "risk" ? t("CB.SurvivalManagement.AtRisk") : t("CB.SurvivalManagement.Healthy"),
        firstPenalty:rule.grace+1};
    });
    const severity = rows.some(r=>r.severity === "deprived") ? "deprived" : rows.some(r=>r.severity === "risk") ? "risk" : "healthy";
    return { rows, severity, label:severity === "deprived" ? t("CB.SurvivalManagement.Deprived") : severity === "risk" ? t("CB.SurvivalManagement.AtRisk") : t("CB.SurvivalManagement.Healthy"), nutrition:state.nutrition, hydration:state.hydration, total, other:Math.max(0,total-state.nutrition.levels-state.hydration.levels), segments:Array.from({length:6},(_,i)=>({filled:i<total})), calendar:CalendarIntegrationService.status() };
  }
  static async correct(actor, corrections) {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) throw new Error(t("CB.SurvivalManagement.OnlyTheActiveGMMayCorrect"));
    if (actor.getFlag(MODULE_ID,"restManagementSession")) throw new Error(t("CB.SurvivalManagement.FinishOrResolveThePendingCharacter"));
    const state = this.state(actor), previousTotal = this.total(actor);
    const other = Math.max(0, previousTotal-state.nutrition.levels-state.hydration.levels);
    for (const key of ["nutrition","hydration"]) {
      const {days,levels} = corrections[key] ?? {};
      if (!Number.isSafeInteger(days) || days < 0 || !Number.isInteger(levels) || levels < 0 || levels > 6) throw new Error(t("CB.SurvivalManagement.EnterValidNonNegativeDaysAnd"));
      state[key] = {...state[key], days, levels, satisfied:days === 0};
    }
    const total = other+state.nutrition.levels+state.hydration.levels;
    if (total > 6) throw new Error(t("CB.SurvivalManagement.TotalExhaustionCannotExceed6Other"));
    await this.setTotal(actor,total);
    await actor.setFlag(MODULE_ID,this.FLAG,state);
    return this.status(actor);
  }
  static project(state, settings, day, supplied, total) {
    const next = structuredClone(state);
    total = Math.max(0, Math.min(6, Number(total) || 0));
    let remaining = Math.max(0, 6-total);
    for (const key of ["nutrition","hydration"]) {
      const rule = settings[key], row = next[key];
      if (!rule.enabled) continue;
      if (row.day != null && day < row.day) throw new Error(t("CB.SurvivalManagement.CalendarTimeMovedBackwardsAskThe"));
      const previous = row.day ?? day-1;
      const gap = day-previous;
      // Days skipped since the last recorded rest have no supply record. They
      // are counted as deprivation; the current day's supply does not erase past levels.
      const missed = Math.max(0, gap-(supplied[key] ? 1 : 0));
      const past = row.days;
      const penaltyDays = Math.max(0, past + missed - rule.grace) - Math.max(0, past - rule.grace);
      const gain = Math.min(remaining, penaltyDays*rule.penalty);
      row.levels += gain; remaining -= gain;
      if (supplied[key]) { row.days = 0; row.satisfied = true; }
      else if (gap > 0) { row.days += gap; row.satisfied = false; }
      row.day = day;
    }
    return { state: next, total: 6-remaining, gain: 6-remaining-total };
  }
  static recoveryBlocked(actor) {
    const settings = this.settings();
    const state = this.state(actor);
    return Object.keys(settings).some(key => settings[key].enabled && state[key].days > 0 && !state[key].satisfied);
  }
  static context(actor, session) {
    if (!this.applies(session)) return null;
    const state = this.state(actor), settings = session.survivalPlan?.settings ?? this.settings();
    const other = Math.max(0,this.total(actor)-state.nutrition.levels-state.hydration.levels);
    const selection = session.supplySelection?.ids ?? [];
    const kinds = selection.map(id => actor.items.get?.(id)).filter(Boolean).map(item=>new Set(item.system?.properties ?? []));
    return { settings, nutrition: state.nutrition, hydration: state.hydration, other, total:this.total(actor),
      foodProvided: session.grant.foodProvided === true, drinksProvided: session.grant.drinksProvided === true,
      nutritionSelected: session.grant.foodProvided === true || kinds.some(p=>p.has("nutritious")), hydrationSelected: session.grant.drinksProvided === true || kinds.some(p=>p.has("hydrating")) };
  }
  static async prepare(actor, session, supplied) {
    if (!this.applies(session)) return session;
    const clock = CalendarIntegrationService.requireActive(session.grant.calendarId);
    const state = this.state(actor);
    if (state.calendarId && state.calendarId !== clock.id) throw new Error(t("CB.SurvivalManagement.SurvivalHistoryBelongsToAnotherCalendar"));
    const day = this.dayAt(clock.calendar, session.grant.worldTimeTo);
    const settings = this.settings();
    const projection = this.project(state, settings, day, supplied, this.total(actor));
    const allSatisfied = Object.keys(settings).every(k=>!settings[k].enabled || supplied[k] || (state[k].day===day && state[k].satisfied));
    return RestSessionService.update(actor, { survivalPlan: { day, calendarId: clock.id, settings, supplied, allSatisfied, recoverOne: (globalThis.CONFIG?.DND5E?.restTypes?.long?.exhaustionDelta ?? 0) < 0, projectedGain:projection.gain } }, session.id);
  }
  static async setTotal(actor, target) {
    const delta = target - this.total(actor);
    if (!delta) return;
    if (typeof actor.toggleStatusEffect !== "function") throw new Error(t("CB.SurvivalManagement.TheNativeExhaustionConditionAPIIs"));
    await actor.toggleStatusEffect("exhaustion", { levels: delta });
    if (this.total(actor) !== target) throw new Error(t("CB.SurvivalManagement.NativeExhaustionUpdateCouldNotBe"));
  }
  static recoveryPlan(state, plan, total, externallyBlocked = false) {
    const next = structuredClone(state);
    if (!plan.recoverOne || externallyBlocked || total <= 0 || total >= 6) return {state:next,total};
    // Recover one existing eligible level, never a newly imposed daily penalty.
    for (const key of ["nutrition","hydration"]) {
      const row=next[key], satisfied=!plan.settings[key].enabled || plan.supplied[key] || (row.day===plan.day && row.satisfied);
      if (row.levels > 0 && satisfied) { row.levels--; return {state:next,total:total-1}; }
    }
    const other = total-next.nutrition.levels-next.hydration.levels;
    return {state:next,total:other>0 ? total-1 : total};
  }
  static async apply(actor, session) {
    if (!session.survivalPlan || session.survivalApplied) return session;
    const plan = session.survivalPlan;
    if (actor.getFlag(MODULE_ID,this.FLAG)?.lastEventId === session.grant.eventId) return RestSessionService.update(actor,{survivalApplied:true});
    let journal = session.survivalJournal;
    if (journal) {
      if (this.total(actor) !== journal.target) throw lockedError(t("CB.SurvivalManagement.SurvivalExhaustionUpdateIsSafetyLocked"));
    } else {
      const state = this.state(actor);
      if (state.calendarId && state.calendarId !== plan.calendarId) throw new Error(t("CB.SurvivalManagement.SurvivalLedgerCalendarMismatch"));
      const before = this.total(actor);
      // Respect independently applied native starvation/dehydration conditions.
      const blocked = Boolean(actor.hasConditionEffect?.("malnourished") || actor.hasConditionEffect?.("dehydrated"));
      const recovery = this.recoveryPlan(state,plan,before,blocked);
      const projection = this.project(recovery.state, plan.settings, plan.day, plan.supplied, recovery.total);
      projection.state.calendarId = plan.calendarId;
      projection.state.lastEventId = session.grant.eventId;
      journal = {before,target:projection.total,state:projection.state};
      session = await RestSessionService.update(actor,{survivalJournal:journal});
      await this.setTotal(actor,journal.target);
    }
    await actor.setFlag(MODULE_ID,this.FLAG,journal.state);
    return RestSessionService.update(actor,{survivalApplied:true});
  }
}
