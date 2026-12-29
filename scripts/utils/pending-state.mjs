import { MODULE_ID } from "../constants.mjs";

const isObject = value => Boolean(value) && value.constructor === Object;

/**
 * The state of a draft, with the choices that are on the screen but not on the server yet.
 *
 * `stage` keeps a choice in this browser and returns at once. The next `write` sends everything together, as one
 * update. If the connection drops first, the staged choices are gone and the draft is still at its last confirmed
 * point. If a write fails, its own changes are taken back and the staged choices stay on the screen.
 */
export class PendingState {
  #flag;
  #replaceKeys;
  #rows = new WeakMap();

  constructor(flag, replaceKeys = []) {
    this.#flag = flag;
    this.#replaceKeys = new Set(replaceKeys);
  }

  read(draft) {
    const saved = foundry.utils.deepClone(draft.getFlag(MODULE_ID, this.#flag) ?? {});
    return (this.#rows.get(draft) ?? []).reduce((state, row) => this.#merge(state, row.changes), saved);
  }

  /** Whether something on the screen is not on the server yet. */
  pending(draft) {
    return Boolean(this.#rows.get(draft)?.length);
  }

  stage(draft, changes) {
    this.#add(draft, changes);
    return this.read(draft);
  }

  async write(draft, changes = {}) {
    const own = this.#add(draft, changes);
    const sent = [...this.#rows.get(draft)];
    for (const row of sent) row.sent = true;
    const next = this.read(draft);
    try {
      await draft.setFlag(MODULE_ID, this.#flag, next);
      this.#remove(draft, sent);
    } catch (error) {
      this.#remove(draft, [own]);
      throw error;
    }
    return next;
  }

  /** The server already has the whole state, or the choices are given up. */
  drop(draft) {
    this.#rows.delete(draft);
  }

  #add(draft, changes) {
    const rows = this.#rows.get(draft) ?? this.#rows.set(draft, []).get(draft);
    const last = rows.at(-1);
    const row = { changes: foundry.utils.deepClone(changes ?? {}), sent: false };
    // The same field again, as in a list that is still being filled: only the last value matters.
    const covered = last && !last.sent && Object.keys(last.changes).every(key => Object.hasOwn(row.changes, key))
      && !Object.values(row.changes).some(isObject) && !Object.values(last.changes).some(isObject);
    if (covered) rows.pop();
    rows.push(row);
    return row;
  }

  #remove(draft, done) {
    const rows = (this.#rows.get(draft) ?? []).filter(row => !done.includes(row));
    if (rows.length) this.#rows.set(draft, rows);
    else this.#rows.delete(draft);
  }

  /**
   * Branches are merged, so that a focused change keeps the rest. A list, an emptied object and the branches that
   * are a complete value of their own are replaced: a key that the new value leaves out must not come back.
   */
  #merge(state, changes) {
    const next = foundry.utils.mergeObject(state, changes, { inplace: false, insertKeys: true, insertValues: true, overwrite: true });
    for (const [key, value] of Object.entries(changes)) {
      if (this.#replaceKeys.has(key) || Array.isArray(value) || isObject(value) && !Object.keys(value).length) {
        next[key] = foundry.utils.deepClone(value);
      }
    }
    return next;
  }
}

/** The mark of a save that changes a draft in several steps. It stays on the draft if the save never ends. */
export const workMark = (stage, extra = {}) => ({ stage, id: foundry.utils.randomID(), user: game.user?.id ?? null, at: Date.now(), ...extra });

/** Whether that save was cut off. Another player who is connected may simply be saving now. */
export function interrupted(mark) {
  if (!mark) return false;
  return mark.user === (game.user?.id ?? null) || !game.users?.get?.(mark.user)?.active || Date.now() - Number(mark.at ?? 0) > 60000;
}

/** False while the browser knows that the server cannot be reached. */
export const connected = () => globalThis.game?.socket?.connected !== false;

export const offline = () => "There is no connection to the server. Your choices are still on this screen: try again when the connection is back.";
