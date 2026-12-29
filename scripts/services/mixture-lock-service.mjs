import { MODULE_ID } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * LIMITATION (Phantyr Mecânicas 1.4.0): the class level that a superior mixture
 * requires exists only in Phantyr's code, because D&D5e has no level prerequisite
 * for consumable Items. CB asks that same code, so the rule stays in one place.
 * Without it every mixture is offered and Phantyr still rejects a locked one.
 */
const SOURCE_MODULE = "phantyr-mecanicas";

export class MixtureLockService {
  static #locked = null;

  static async ready(load = file => import(foundry.utils.getRoute(`modules/${SOURCE_MODULE}/scripts/${file}`))) {
    this.#locked = null;
    if (game.modules.get(SOURCE_MODULE)?.active !== true) return;
    try {
      const { mixtureLocked } = await load("alquimista/mixture-choices.mjs");
      if (typeof mixtureLocked !== "function") throw new Error(t("CB.MixtureLock.MissingMixtureLocked"));
      this.#locked = mixtureLocked;
    } catch (error) {
      console.error(`${MODULE_ID} | The installed Phantyr mixture data could not be read.`, error);
    }
  }

  static locked(owner, id, record, level, uuid) {
    return this.#locked?.({ id, item: owner, actor: owner.actor, configuration: record.configuration }, level, uuid) === true;
  }
}
