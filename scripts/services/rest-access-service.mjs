import { MODULE_ID, defaultSettings } from "../constants.mjs";

/**
 * Optional GM-managed rest availability.
 *
 * When enabled, the GM grants a one-use Short Rest or Long Rest permission to
 * individual character Actors. The player still initiates the normal D&D5e
 * rest from the sheet; this service only gates availability and records the
 * grant. A grant is consumed only after the native rest actually completes.
 */
export class RestAccessService {
  static FLAG = "restAccess";

  static settings() {
    return foundry.utils.mergeObject(defaultSettings(), game.settings.get(MODULE_ID, "settings") ?? {}, {
      inplace: false
    });
  }

  static enabled() {
    return this.settings().gmManagedRestAccess === true;
  }

  static state(actor) {
    const stored = actor?.getFlag?.(MODULE_ID, this.FLAG) ?? {};
    return foundry.utils.deepClone({
      short: stored.short ?? null,
      long: stored.long ?? null
    });
  }

  static grant(actor, restType, metadata = {}) {
    return this.#grant(actor, this.#normalizeType(restType), metadata);
  }

  static async grantMany(actors, restType) {
    this.#assertGM();
    if (!this.enabled()) throw new Error("GM-managed rests are disabled in Character Builder settings.");
    const type = this.#normalizeType(restType);
    const unique = new Map();
    for (const actor of actors ?? []) {
      if (this.eligibleActor(actor)) unique.set(actor.id, actor);
    }
    if (!unique.size) throw new Error("Select at least one completed Player Character.");

    const results = [];
    for (const actor of unique.values()) {
      try {
        const current = this.entry(actor, type);
        if (current?.available) {
          results.push({ actorId: actor.id, name: actor.name, ok: true, skipped: true, message: `${this.label(type)} already available.` });
          continue;
        }
        await this.#grant(actor, type);
        results.push({ actorId: actor.id, name: actor.name, ok: true, message: `${this.label(type)} available.` });
        actor.sheet?.render?.(false);
      } catch (error) {
        results.push({ actorId: actor.id, name: actor.name, ok: false, message: error.message });
      }
    }
    return { restType: type, action: "grant", results };
  }


  static revoke(actor, restType) {
    return this.#revoke(actor, this.#normalizeType(restType));
  }

  static async revokeMany(actors, restType) {
    this.#assertGM();
    if (!this.enabled()) throw new Error("GM-managed rests are disabled in Character Builder settings.");
    const type = this.#normalizeType(restType);
    const unique = new Map();
    for (const actor of actors ?? []) {
      if (this.eligibleActor(actor)) unique.set(actor.id, actor);
    }
    if (!unique.size) throw new Error("Select at least one completed Player Character.");

    const results = [];
    for (const actor of unique.values()) {
      try {
        const current = this.entry(actor, type);
        if (!current?.available) {
          results.push({ actorId: actor.id, name: actor.name, ok: true, skipped: true, message: `${this.label(type)} already revoked.` });
          continue;
        }
        await this.#revoke(actor, type);
        results.push({ actorId: actor.id, name: actor.name, ok: true, message: `${this.label(type)} revoked.` });
        actor.sheet?.render?.(false);
      } catch (error) {
        results.push({ actorId: actor.id, name: actor.name, ok: false, message: error.message });
      }
    }
    return { restType: type, action: "revoke", results };
  }

  static entry(actor, restType) {
    const type = this.#normalizeType(restType);
    return this.state(actor)[type] ?? null;
  }

  static available(actor, restType) {
    if (!this.enabled()) return true;
    const type = this.#normalizeType(restType);
    const grant = this.entry(actor, type);
    if (grant?.available === true) return true;
    // A crash after consuming the grant but before clearing its Keeper session
    // must allow finalization, not another native rest.
    const session = actor?.getFlag?.(MODULE_ID, "restManagementSession");
    return Boolean(grant?.consumedAt && !grant.revokedAt && session?.nativeRestCompleted
      && session.status !== "complete" && session.restType === type
      && session.grantId === grant.grantId && session.id === grant.restSessionId);
  }

  static async consume(actor, restType, metadata = {}) {
    const type = this.#normalizeType(restType);
    if (!this.enabled()) return { consumed: false, unrestricted: true };
    if (!this.eligibleActor(actor)) return { consumed: false, unavailable: true };

    const state = this.state(actor);
    const current = state[type];
    if (!current?.available) return { consumed: false, unavailable: true };
    if (metadata.grantId !== current.grantId) throw new Error("The rest authorization changed during this session; a different grant cannot be consumed.");
    state[type] = {
      ...current,
      available: false,
      consumedAt: Date.now(),
      consumedBy: game.user?.id ?? null,
      ...foundry.utils.deepClone(metadata ?? {})
    };
    await actor.setFlag(MODULE_ID, this.FLAG, state);
    actor.sheet?.render?.(false);
    return { consumed: true, entry: foundry.utils.deepClone(state[type]) };
  }

  static async clearAllGrants() {
    if (!game.user?.isGM) return;
    for (const actor of game.actors?.filter?.(candidate => this.eligibleActor(candidate)) ?? []) {
      if (actor.getFlag(MODULE_ID, this.FLAG) == null) continue;
      await actor.unsetFlag(MODULE_ID, this.FLAG);
      actor.sheet?.render?.(false);
    }
  }

  static label(restType) {
    return this.#normalizeType(restType) === "short" ? "Short Rest" : "Long Rest";
  }

  static #normalizeType(restType) {
    return restType === "short" ? "short" : "long";
  }

  static async #grant(actor, type, metadata = {}) {
    this.#assertGM();
    if (!this.enabled()) throw new Error("GM-managed rests are disabled in Character Builder settings.");
    if (!this.eligibleActor(actor)) throw new Error("Rest access can be granted only to completed Player Characters.");
    const state = this.state(actor);
    if (state.short?.available || state.long?.available) throw new Error("A rest is already granted. Complete or revoke it first.");
    if (actor.getFlag(MODULE_ID, "restManagementSession")) throw new Error("Resolve the pending Character Keeper session first.");
    const event = game.settings.get(MODULE_ID, "globalRestEvent");
    if (event?.id && event.phase !== "complete" && metadata.eventId !== event.id) throw new Error("A global rest event is incomplete.");
    state[type] = {
      eventId: null, calendarId: null, duration: null, worldTimeFrom: null, worldTimeTo: null, timeMode: null,
      foodProvided: false, drinksProvided: false, consumedAt: null, consumedBy: null,
      restSessionId: null, revokedAt: null, revokedBy: null,
      ...foundry.utils.deepClone(metadata),
      scope: metadata.scope === "global" ? "global" : "individual",
      available: true,
      grantedAt: Date.now(),
      grantedBy: game.user.id,
      grantId: foundry.utils.randomID?.(20) ?? crypto.randomUUID()
    };
    await actor.setFlag(MODULE_ID, this.FLAG, state);
    return foundry.utils.deepClone(state[type]);
  }

  static async #revoke(actor, type) {
    this.#assertGM();
    if (!this.enabled()) throw new Error("GM-managed rests are disabled in Character Builder settings.");
    if (!this.eligibleActor(actor)) throw new Error("Rest access can be revoked only from completed Player Characters.");
    const state = this.state(actor);
    const current = state[type];
    if (!current?.available) return foundry.utils.deepClone(current ?? null);
    const event = game.settings.get(MODULE_ID, "globalRestEvent");
    if (event?.id && event.phase !== "complete") throw new Error("Resume the incomplete global rest before revoking grants.");
    if (actor.getFlag(MODULE_ID, "restManagementSession")) throw new Error("Cancel or complete the pending Character Keeper session before revoking this grant.");
    state[type] = {
      ...current,
      available: false,
      revokedAt: Date.now(),
      revokedBy: game.user.id
    };
    await actor.setFlag(MODULE_ID, this.FLAG, state);
    return foundry.utils.deepClone(state[type]);
  }

  static eligibleActor(actor) {
    return Boolean(actor
      && actor.type === "character"
      && !actor.pack && !actor.isToken && !actor.isPolymorphed
      && !actor.getFlag?.("dnd5e", "isPolymorphed")
      && !actor.getFlag?.("dnd5e", "originalActor")
      && !actor.getFlag?.("dnd5e-combat", "wildShape")
      && !actor.getFlag?.("dnd5e", "summon")
      && !actor.getFlag?.(MODULE_ID, "managedSummon")
      && !actor.getFlag?.(MODULE_ID, "commitSafetyBackup")
      && !actor.getFlag?.(MODULE_ID, "recoveredTransaction")
      && !actor.getFlag?.(MODULE_ID, "isDraft")
      && !actor.getFlag?.(MODULE_ID, "isLevelUpDraft")
      && actor.items?.some?.(item => item.type === "class"));
  }

  static #assertGM() {
    if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) throw new Error("Only the active GM can change rest availability.");
  }
}
