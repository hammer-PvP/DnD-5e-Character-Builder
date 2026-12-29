import { MODULE_ID } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * LIMITATION (Phantyr Mecânicas 1.4.0): the Archcaster feat asks which class gets
 * its prepared-spell bonus in a separate window, opened whenever the feat is
 * created on an Actor without the resulting effect. A CB commit creates the feat
 * before it updates the class, so that window would open again on the live Actor.
 *
 * CB asks in its own screen and writes the same effect that Phantyr writes. An
 * inactive marker effect on the feat itself carries Phantyr's own record from the
 * first moment, which keeps the window closed on the draft and on the live Actor.
 */
const SOURCE_MODULE = "phantyr-mecanicas";
const FEAT = "arquiconjurador";
const FLAG = "archcasterPreparation";
const FIELD = "sourceFeat.archcaster.class";

const record = effect => effect?.flags?.[SOURCE_MODULE]?.[FLAG];

export class ArchcasterPreparationService {
  static #targets = null;

  static get active() {
    return game.modules.get(SOURCE_MODULE)?.active === true;
  }

  static async ready(load = file => import(foundry.utils.getRoute(`modules/${SOURCE_MODULE}/scripts/${file}`))) {
    this.#targets = null;
    if (!this.active) return;
    try {
      const { preparationTargets } = await load("feats/archcaster-preparation.mjs");
      if (typeof preparationTargets !== "function") throw new Error(t("CB.ArchcasterPreparation.MissingPreparationTargets"));
      this.#targets = preparationTargets;
    } catch (error) {
      console.error(`${MODULE_ID} | The installed Phantyr Archcaster data could not be read.`, error);
    }
  }

  static #isFeat(item) {
    return this.active && item?.type === "feat" && item.system?.identifier === FEAT;
  }

  static prepareCreate(item, options = {}) {
    // Without keepId the server replaces the ID that the marker has to name.
    if (!this.#targets || !options.keepId || !item.id || !this.#isFeat(item)) return;
    const effects = item.toObject().effects ?? [];
    if (effects.some(effect => record(effect)?.featId === item.id)) return;
    item.updateSource({ effects: [...effects, {
      _id: foundry.utils.randomID(), name: "Character Builder: class chosen on the draft", type: "base", img: item.img,
      transfer: false, disabled: true, flags: { [SOURCE_MODULE]: { [FLAG]: { featId: item.id } }, [MODULE_ID]: { sourceFeatMarker: true } }
    }] });
  }

  /** A marked feat whose bonus is not on a class yet. Older characters have no marker and are left alone. */
  static #pending(draft) {
    if (!this.#targets) return null;
    const feat = [...draft.items].find(item => this.#isFeat(item)
      && [...(item.effects ?? [])].some(effect => effect.flags?.[MODULE_ID]?.sourceFeatMarker)
      && ![...draft.items].some(owner => ["class", "subclass"].includes(owner.type)
        && [...(owner.effects ?? [])].some(effect => record(effect)?.featId === item.id)));
    if (!feat) return null;
    const targets = this.#targets(draft);
    return targets.length ? { feat, targets } : null;
  }

  /** Prepared spells that recorded bonuses add to one class or subclass. The effect adds the proficiency bonus. */
  static bonus(owner, actor) {
    const count = [...(owner?.effects ?? [])].filter(effect => record(effect) && !effect.disabled).length;
    return count * Number(actor?.system?.attributes?.prof ?? 0);
  }

  /**
   * How many more spells the bonus lets one class prepare after this Level Up.
   * `conditional` counts them only if the class still being chosen is this one.
   */
  static preparedIncrease(sourceOwner, sourceActor, owner, draft) {
    const pending = this.#pending(draft);
    const pendingHere = pending?.targets.some(row => row.id === owner?.id) ? Number(draft.system?.attributes?.prof ?? 0) : 0;
    const certain = pending?.targets.length === 1;
    return {
      count: Math.max(0, this.bonus(owner, draft) - this.bonus(sourceOwner, sourceActor)) + (certain ? pendingHere : 0),
      conditional: certain ? 0 : pendingHere
    };
  }

  /** The bonus that a class certainly gets when this Level Up is applied, and does not have yet. */
  static pendingBonus(owner, draft) {
    const pending = this.#pending(draft);
    return pending?.targets.length === 1 && pending.targets[0].id === owner?.id ? Number(draft.system?.attributes?.prof ?? 0) : 0;
  }

  static issue(draft) {
    const pending = this.#pending(draft);
    return pending ? { ownerId: pending.feat.id, title: t("CB.ArchcasterPreparation.ClassForThePreparedSpellBonus", { featName: pending.feat.name }) } : null;
  }

  static buildContext(draft) {
    const pending = this.#pending(draft);
    if (!pending) return { active: false };
    return { active: true, name: pending.feat.name, img: pending.feat.img, field: FIELD,
      options: pending.targets.map(row => ({ value: row.id, label: row.label, selected: pending.targets.length === 1 })) };
  }

  /** The caller owns the draft snapshot and restores it if this throws. */
  static async apply(draft, formData) {
    const pending = this.#pending(draft);
    if (!pending) return;
    const { feat, targets } = pending;
    const target = targets.find(row => row.id === String(formData.get(FIELD) ?? ""));
    if (!target) throw new Error(t("CB.ArchcasterPreparation.ChooseTheClassThatReceivesThe", { featName: feat.name }));
    // Same effect as Phantyr's chooser, so its sheet button and its cleanup keep working.
    const [created] = await draft.items.get(target.id).createEmbeddedDocuments("ActiveEffect", [{
      name: `${feat.name} — Magias preparadas`, type: "enchantment", transfer: true, disabled: false, img: feat.img,
      flags: { [SOURCE_MODULE]: { [FLAG]: { featId: feat.id } } },
      system: { magical: false, changes: [{ _id: foundry.utils.randomID(), key: "system.spellcasting.preparation.formula",
        value: "@prof", type: "add", phase: "initial", priority: null }] }
    }]);
    if (!created || this.#pending(draft)) throw new Error(t("CB.ArchcasterPreparation.TheBonusCouldNotBeSaved", { featName: feat.name }));
  }
}
