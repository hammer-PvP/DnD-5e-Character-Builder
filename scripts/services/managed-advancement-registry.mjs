import { SubclassCantripReconciliationService } from "./subclass-cantrip-reconciliation-service.mjs";
import { normalizedAdvancementName } from "../utils/advancement-utils.mjs";

/**
 * Advances handled by existing Character Builder UI flows, matched to the
 * Advancement's actual owner (which can be a granted Feature, not the Class).
 * A rule is never inferred merely from the name of a book or a source UUID.
 * Everything not covered by an implemented CB handler remains native.
 */
export class ManagedAdvancementRegistry {
  static #rules = Object.freeze([
    // Legacy class-embedded ItemChoices remain supported as fallbacks.
    { classIdentifier: "warlock", ownerType: "class", type: "ItemChoice", title: "eldritch invocations", handler: "warlock-invocations", workflow: "levelUp" },
    { classIdentifier: "sorcerer", ownerType: "class", type: "ItemChoice", title: "metamagic", handler: "sorcerer-metamagic", workflow: "levelUp" },
    { classIdentifier: "sorcerer", ownerType: "class", type: "ItemChoice", title: "metamagic options", handler: "sorcerer-metamagic", workflow: "levelUp" },
    // Modern PHB sources place the choices on the granted Feature itself.
    { classIdentifier: "warlock", ownerIdentifier: "eldritch-invocations", type: "ItemChoice", choiceType: "feat", handler: "warlock-invocations", workflow: "levelUp" },
    { classIdentifier: "sorcerer", ownerIdentifier: "metamagic", type: "ItemChoice", choiceType: "feat", handler: "sorcerer-metamagic", workflow: "levelUp" },
    { classIdentifier: "bard", ownerIdentifier: "magical-discoveries", type: "ItemChoice", choiceType: "spell", handler: "feature-spells", workflow: "levelUp" },
    { classIdentifier: "warlock", ownerIdentifier: "mystic-arcanum", type: "ItemChoice", choiceType: "spell", handler: "feature-spells", workflow: "levelUp" },
    { classIdentifier: "druid", ownerIdentifier: "primal-order-magician", type: "ItemChoice", choiceType: "spell", handler: "additional-cantrips" },
    { classIdentifier: "druid", ownerIdentifier: "circle-of-the-land-spells", type: "ItemChoice", choiceType: "feat", atLevel: 3, handler: "circle-land", workflow: "levelUp" },
    // A third-caster subclass's Spellcasting Feature can carry native cantrip
    // selection that the established CB subclass spellcasting UI already owns.
    { classIdentifier: "rogue", ownerIdentifier: "spellcasting", type: "ItemChoice", choiceType: "spell", restrictionLevel: "0", handler: "subclass-cantrips", workflow: "levelUp" },
    { classIdentifier: "warlock", ownerIdentifier: "pact-of-the-tome", type: "ItemChoice", choiceType: "spell", handler: "pact-of-the-tome" }
  ]);

  /**
   * A class or subclass choice of spells, features or items that also opens an
   * optional swap on later levels. The D&D5e window needs one page per level even
   * when nothing is swapped, so CB shows it with its other choices.
   * Recognized by the shape of the data, never by a class or a book.
   */
  static #nativeItemChoice(configuration, owner, type, workflow) {
    if (workflow !== "levelUp" || !type.includes("itemchoice")
      || !(["class", "subclass"].includes(owner?.type) || owner?.type === "feat" && owner.system?.type?.value === "class")
      || !Object.values(configuration?.choices ?? {}).some(row => row?.replacement)) return null;
    const { restriction } = configuration;
    const closed = Array.from(configuration.pool ?? []).length > 0;
    let supported = false;
    if (configuration.type === "spell") {
      supported = /^\d$/.test(String(restriction?.level ?? ""))
        // More than one ability would be a second question.
        && Array.from(configuration.spell?.ability ?? []).length <= 1
        // Without a pool, only a feature that names its spell lists says what it offers.
        && (closed || owner.type === "feat" && !this.#ownedElsewhere(owner) && Array.from(restriction?.list ?? []).length > 0);
    } else if (!this.#ownedElsewhere(owner)) {
      supported = configuration.type === "feat"
        ? closed && configuration.allowDrops === false || Boolean(restriction?.type && restriction?.subtype)
        : Boolean(configuration.type) && closed && configuration.allowDrops === false;
    }
    return supported ? { type: "ItemChoice", handler: "native-item-choice", workflow: "levelUp" } : null;
  }

  /** Features with a flow of their own, also while another class of the same character advances. */
  static #ownedElsewhere(owner) {
    return this.#rules.some(rule => rule.ownerIdentifier && rule.ownerIdentifier === owner?.system?.identifier);
  }

  static descriptor(advancement, { classIdentifier = "", owner = null, workflow = "levelUp", actor = owner?.actor, grant = null } = {}) {
    const source = advancement?._source ?? advancement ?? {};
    const type = String(advancement?.constructor?.typeName
      ?? advancement?.constructor?.metadata?.type
      ?? source.type ?? "").trim().toLowerCase();
    const title = normalizedAdvancementName(advancement);
    const sourceOwner = owner ?? advancement?.item ?? null;
    const ownerType = String(sourceOwner?.type ?? "").trim().toLowerCase();
    const ownerIdentifier = String(sourceOwner?.system?.identifier ?? "").trim().toLowerCase();
    const choiceType = String(source.configuration?.type ?? advancement?.configuration?.type ?? "").trim().toLowerCase();
    const restrictionLevel = String(source.configuration?.restriction?.level
      ?? advancement?.configuration?.restriction?.level ?? "").trim();
    const requestedClass = String(classIdentifier ?? "").toLowerCase();
    const requestedWorkflow = String(workflow ?? "");

    return this.#rules.find(rule =>
      (!rule.classIdentifier || rule.classIdentifier === requestedClass)
      && (!rule.ownerType || rule.ownerType === ownerType)
      && (!rule.ownerIdentifier || rule.ownerIdentifier === ownerIdentifier)
      && (!rule.title || rule.title === title)
      && (!rule.choiceType || rule.choiceType === choiceType)
      && (!rule.restrictionLevel || rule.restrictionLevel === restrictionLevel)
      && (!rule.atLevel || Number(source.configuration?.choices?.[rule.atLevel]?.count) === 1 && source.configuration?.pool?.length > 0)
      && (!rule.workflow || rule.workflow === requestedWorkflow)
      && type.includes(String(rule.type).toLowerCase())
    ) ?? SubclassCantripReconciliationService.describe(advancement, { owner: sourceOwner, actor, grant, classIdentifier, workflow })
      ?? this.#nativeItemChoice(source.configuration ?? advancement?.configuration, sourceOwner, type, requestedWorkflow);
  }

  static isManaged(advancement, context = {}) {
    return Boolean(this.descriptor(advancement, context));
  }

  static isManagedRaw(owner, advancement, { classIdentifier = "", workflow = "levelUp" } = {}) {
    const ownerIdentifier = String(owner?.system?.identifier ?? "");
    return this.isManaged(advancement, {
      owner,
      workflow,
      classIdentifier: classIdentifier || (owner?.type === "class" ? ownerIdentifier : "")
    });
  }
}
