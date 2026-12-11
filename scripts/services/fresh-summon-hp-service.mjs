import { MODULE_ID } from "../constants.mjs";

/** Only reconcile actors in the native placement transaction that just ran.
 * Never scan the world, heal existing linked actors or touch ownership. */
export class FreshSummonHPService {
  static #snapshots = new WeakMap();
  static #done = new WeakSet();
  static capture(activity, options) {
    if (!options || typeof options !== "object" || !activity?.item?.uuid) return;
    this.#snapshots.set(options, { actorIds: new Set(Array.from(game.actors ?? [], a => a.id)), source: activity.item.uuid, activityId: activity.id });
  }
  static async reconcile(activity, tokens, options) {
    const snapshot = options && this.#snapshots.get(options);
    if (!snapshot || snapshot.source !== activity?.item?.uuid || snapshot.activityId !== activity.id) return 0;
    this.#snapshots.delete(options);
    let count = 0;
    for (const token of tokens ?? []) {
      const actor = token?.actor;
      if (!actor?.isOwner || !token.id || this.#done.has(actor)) continue;
      // A new synthetic Actor belongs only to this new token. Linked actors
      // are eligible only if created during the same native summon operation.
      if (token.actorLink !== false && snapshot.actorIds.has(actor.id)) continue;
      const summon = actor.getFlag?.("dnd5e", "summon");
      if (summon?.origin !== snapshot.source || summon?.activity !== snapshot.activityId) continue;
      this.#done.add(actor);
      const { value, max } = actor.system?.attributes?.hp ?? {};
      if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || value >= max) continue;
      await actor.update({ "system.attributes.hp.value": max }, { [`${MODULE_ID}.freshSummonHP`]: true });
      count++;
    }
    return count;
  }
}
