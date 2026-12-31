import { MODULE_ID } from "../constants.mjs";
import { DASCompatibilityService } from "./das-compatibility-service.mjs";
import { t } from "../utils/i18n.mjs";
const DAS_ID = "dnd5e-combat";

/** One-way projection of committed CB Wild Shape selections onto the DAS Actor. */
export class DASKnownFormsSyncService {
  static eligible(actor) {
    return Boolean(actor?.type === "character" && !actor.pack && !actor.isToken && !actor.isPolymorphed
      && !actor.getFlag?.("dnd5e", "isPolymorphed") && !actor.getFlag?.("dnd5e", "summon")
      && !actor.getFlag?.(MODULE_ID, "isDraft") && !actor.getFlag?.(MODULE_ID, "isLevelUpDraft")
      && !actor.getFlag?.(MODULE_ID, "commitSafetyBackup") && !actor.getFlag?.(MODULE_ID, "recoveredTransaction")
      && actor.items?.some?.(item => item.type === "class"));
  }
  static async sync(actor) {
    if (!DASCompatibilityService.atLeast("full") || !this.eligible(actor) || !actor.isOwner) return false;
    const feature = Array.from(actor.items ?? []).find(item => item.system?.identifier === "wild-shape"
      && Array.isArray(item.getFlag?.(MODULE_ID, "knownWildShapeForms")));
    if (!feature) return false; // Unmanaged forms are never touched.
    const rows = feature.getFlag(MODULE_ID, "knownWildShapeForms");
    // An incomplete/malformed ledger must never erase a working DAS list.
    if (!rows.length || rows.some(row => typeof row?.uuid !== "string" || !row.uuid.trim())) return false;
    const forms = [...new Set(rows.map(row => row.uuid))];
    const current = actor.getFlag(DAS_ID, "forms");
    if (Array.isArray(current) && current.length === forms.length && current.every((v, i) => v === forms[i])) return false;
    await actor.setFlag(DAS_ID, "forms", forms);
    return true;
  }
  static async safelySync(actor) {
    try { return await this.sync(actor); }
    catch (error) {
      console.warn(`${MODULE_ID} | Could not synchronize committed Wild Shape forms for ${actor?.name}.`, error);
      globalThis.ui?.notifications?.warn?.(t("CB.DasKnownFormsSync.DASWildShapeSynchronizationFailedFor", { actorName: actor?.name ?? "character" }));
      return false;
    }
  }
  static async ready() {
    if (!globalThis.game?.user?.isGM || game.users?.activeGM?.id && game.users.activeGM.id !== game.user.id) return;
    for (const actor of game.actors ?? []) {
      if (actor.getFlag?.(MODULE_ID, "creationTransaction") || actor.getFlag?.(MODULE_ID, "commitSafetyLock")
        || actor.getFlag?.(MODULE_ID, "runtimeManagementCommitLock") || actor.getFlag?.(MODULE_ID, "runtimeManagementSafetyLock")) continue;
      await this.safelySync(actor);
    }
  }
}
