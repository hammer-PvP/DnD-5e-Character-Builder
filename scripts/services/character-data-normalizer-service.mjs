import { MODULE_ID } from "../constants.mjs";
import { RestAccessService } from "./rest-access-service.mjs";
import { t } from "../utils/i18n.mjs";

/** GM-only, explicit report-first maintenance. Never deletes Actors or Items. */
export class CharacterDataNormalizerService {
  static #assertGM() {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) throw new Error(t("CB.CharacterDataNormalizer.OnlyTheActiveGMMayNormalize"));
  }

  static #flags(actor) { return actor?.flags?.[MODULE_ID] ?? {}; }

  static #protected(actor, actors) {
    const f = this.#flags(actor);
    return Boolean(f.commitSafetyLock || f.runtimeManagementCommitLock || f.runtimeManagementSafetyLock
      || f.creationTransaction || f.levelUpHitPointRoll || f.recoveredTransaction || f.isDraft || f.isLevelUpDraft
      || RestAccessService.globalReplacementBlocked(actor)
      || actors.some(other => other.id !== actor.id && (this.#flags(other).commitSafetyLock?.safetyBackupActorId === actor.id
        || this.#flags(other).runtimeManagementSafetyLock?.safetyBackupActorId === actor.id
        || this.#flags(other).draftActorId === actor.id || this.#flags(other).levelUpDraftId === actor.id)));
  }

  static #ordinary(actor) {
    return actor.type === "character" && !actor.pack && !actor.isToken && !actor.isPolymorphed
      && !actor.flags?.dnd5e?.isPolymorphed && !actor.flags?.dnd5e?.originalActor && !actor.flags?.dnd5e?.summon
      && !actor.flags?.["dnd5e-combat"]?.wildShape && !this.#flags(actor).managedSummon
      && actor.items?.some(item => item.type === "class");
  }

  static canFix(actor, actors = [...game.actors]) {
    this.#assertGM();
    if (!actor || !this.#ordinary(actor) || this.#protected(actor,actors)) return false;
    const f = this.#flags(actor);
    return !(f.commitSafetyBackup || f.runtimeManagementSafetyBackup || f.levelUpDraftId || f.draftActorId
      || f.restManagementSession || f.levelUpTransaction || f.isBackup || f.isTemporary || f.sourceActorId
      || actor.isToken || actor.pack || actor.temporary || actor.isTemporary);
  }

  static inspect(actors = [...game.actors]) {
    this.#assertGM();
    const rows = [];
    const byId = new Map(actors.map(actor => [actor.id, actor]));
    const add = (actor, flag, reason, repairable) => rows.push({ id: `${actor.id}:${flag}`, actorId: actor.id, name: actor.name, flag, reason, repairable, value: JSON.stringify(this.#flags(actor)[flag]) });
    for (const actor of actors) {
      if (actor.type !== "character" || actor.pack || actor.isToken) continue;
      const f = this.#flags(actor);
      const protectedActor = this.#protected(actor, actors);
      const ordinary = this.#ordinary(actor) && !protectedActor;
      if (f.commitSafetyBackup === true && f.sourceActorId === actor.id) {
        const safe = ordinary && !f.levelUpDraftId && !f.draftActorId && !f.restManagementSession;
        add(actor, "commitSafetyBackup", safe ? t("CB.CharacterDataNormalizer.SelfLinkedSafetyMarkerOnA") : t("CB.CharacterDataNormalizer.SelfLinkedSafetyMarkerButA"), safe);
      } else if (f.commitSafetyBackup && !byId.has(f.sourceActorId)) {
        add(actor, "commitSafetyBackup", t("CB.CharacterDataNormalizer.SafetyBackupSourceIsMissingKeep"), false);
      }
      for (const flag of ["draftActorId", "levelUpDraftId"]) {
        const reference = f[flag];
        if (typeof reference !== "string" || !reference || (reference !== actor.id && byId.has(reference))) continue;
        add(actor, flag, t("CB.CharacterDataNormalizer.DraftReferencePointsToAMissing"), ordinary && !f.commitSafetyBackup && !f.restManagementSession);
      }
      const session = f.restManagementSession;
      if (session?.id && session.grantId && ["short", "long"].includes(session.restType)) {
        const grant = f.restAccess?.[session.restType];
        if (grant?.grantId !== session.grantId || grant?.revokedAt) {
          const empty = session.status === "pending" && !session.activeActionId && !Object.keys(session.operations ?? {}).length
            && !session.completedActionIds?.length && !Object.keys(session.rollLocks ?? {}).length;
          add(actor, "restManagementSession", empty ? t("CB.CharacterDataNormalizer.EmptyPendingSessionReferencesAnExpired") : t("CB.CharacterDataNormalizer.SessionReferencesAnExpiredAuthorizationBut"), ordinary && !f.commitSafetyBackup && !f.levelUpDraftId && !f.draftActorId && empty);
        }
      }
      if (f.creationTransaction?.status === "complete") add(actor, "creationTransaction", t("CB.CharacterDataNormalizer.CompletedCreationJournalRemainsRetainFor"), false);
      if ((f.isDraft || f.isLevelUpDraft) && !byId.has(f.sourceActorId)) add(actor, f.isLevelUpDraft ? "isLevelUpDraft" : "isDraft", t("CB.CharacterDataNormalizer.DraftSourceIsMissingDoNot"), false);
    }
    return rows;
  }

  static async repair(selected) {
    this.#assertGM();
    const results = [];
    for (const requested of selected ?? []) {
      // Re-inspect the live world before every write; never trust the old report.
      const current = this.inspect().find(row => row.id === requested.id && row.repairable && row.value === requested.value);
      if (!current) { results.push({ id: requested.id, ok: false, reason: t("CB.CharacterDataNormalizer.StateChangedOrIsProtected") }); continue; }
      const actor = game.actors.get(current.actorId);
      try {
        await actor.unsetFlag(MODULE_ID, current.flag);
        if (this.#flags(actor)[current.flag] != null) throw new Error(t("CB.CharacterDataNormalizer.FlagRemovalWasNotPersisted"));
        actor.sheet?.render?.(false);
        results.push({ id: current.id, ok: true });
      } catch (error) { results.push({ id: current.id, ok: false, reason: error.message }); }
    }
    return results;
  }
}
