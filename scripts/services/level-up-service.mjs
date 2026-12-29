import { MODULE_ID, MULTICLASS_PRIMARY_ABILITIES, defaultSettings } from "../constants.mjs";
import { t } from "../utils/i18n.mjs";

export class LevelUpService {
  static settings() {
    return foundry.utils.mergeObject(defaultSettings(), game.settings.get(MODULE_ID, "settings") ?? {}, {
      inplace: false
    });
  }

  static actorLevel(actor) {
    const prepared = Number(actor?.system?.details?.level);
    if (Number.isFinite(prepared)) return prepared;
    return actor?.items
      ?.filter(item => item.type === "class")
      .reduce((sum, item) => sum + Number(item.system?.levels ?? 0), 0) ?? 0;
  }

  static classItems(actor) {
    const originalClassId = actor?.system?.details?.originalClass?.id
      ?? actor?.system?.details?.originalClass
      ?? null;
    return actor.items
      .filter(item => item.type === "class")
      .sort((a, b) => {
        if (a.id === originalClassId) return -1;
        if (b.id === originalClassId) return 1;
        return a.sort - b.sort || a.name.localeCompare(b.name, game.i18n.lang);
      });
  }

  static originalClass(actor) {
    const original = actor?.system?.details?.originalClass;
    if (original?.type === "class") return original;
    const id = original?.id ?? original;
    return id ? actor.items.get(id) : this.classItems(actor)[0] ?? null;
  }

  static eligibility(actor) {
    const settings = this.settings();
    const level = this.actorLevel(actor);
    const draftId = actor?.getFlag?.(MODULE_ID, "levelUpDraftId");
    const hasDraft = Boolean(draftId && game.actors.get(draftId));
    const result = {
      mode: settings.levelUpMode,
      level,
      targetLevel: Math.min(20, level + 1),
      ready: false,
      hasDraft,
      reason: "",
      xpValue: Number(actor?.system?.details?.xp?.value ?? 0),
      xpRequired: Number(actor?.system?.details?.xp?.max ?? Infinity),
      grant: actor?.getFlag?.(MODULE_ID, "levelUpGrant") ?? null
    };

    if (!actor || actor.type !== "character") {
      result.reason = t("CB.LevelUp.LevelUpIsAvailableOnlyFor");
      return result;
    }
    if (actor.getFlag?.(MODULE_ID, "commitSafetyLock")) {
      result.reason = t("CB.LevelUp.CharacterBuilderIsLockedForThis");
      return result;
    }
    if (!actor.isOwner) {
      result.reason = t("CB.Common.YouDoNotOwnThisActor");
      return result;
    }
    if (!actor.items.some(item => item.type === "class")) {
      result.reason = t("CB.LevelUp.CompleteLevel1CharacterCreationBefore");
      return result;
    }
    if (level >= 20) {
      result.reason = t("CB.LevelUp.ThisCharacterIsAlreadyLevel20");
      return result;
    }
    if (hasDraft) {
      result.ready = true;
      result.reason = t("CB.LevelUp.ResumeThePendingLevelUp");
      return result;
    }

    if (settings.levelUpMode === "free") {
      result.ready = true;
      result.reason = t("CB.LevelUp.FreeLevelUpIsEnabled");
      return result;
    }

    if (settings.levelUpMode === "xp") {
      result.ready = Number.isFinite(result.xpRequired) && result.xpValue >= result.xpRequired;
      result.reason = result.ready
        ? t("CB.LevelUp.TheActorHasReachedTheLevel", { level: level + 1 })
        : t("CB.LevelUp.XP", { xpValue: result.xpValue.toLocaleString(), xpRequired: Number.isFinite(result.xpRequired) ? result.xpRequired.toLocaleString() : "—" });
      return result;
    }

    result.ready = Boolean(result.grant?.available);
    result.reason = result.ready
      ? t("CB.LevelUp.LevelUpWasGrantedByThe", { level: level + 1 })
      : t("CB.LevelUp.TheGMHasNotGrantedThis");
    return result;
  }

  static async grant(actor, metadata = {}) {
    if (!game.user.isGM) throw new Error(t("CB.LevelUp.OnlyTheGMCanGrantA"));
    const level = this.actorLevel(actor);
    if (level >= 20) throw new Error(t("CB.LevelUp.ThisCharacterIsAlreadyLevel20"));

    const targetCharacterLevel = level + 1;
    const grant = {
      available: true,
      grantedAt: Date.now(),
      grantedBy: game.user.id,
      sourceCharacterLevel: level,
      targetCharacterLevel,
      ...(metadata.batchId ? { batchId: metadata.batchId } : {}),
      ...(metadata.idempotencyToken ? { idempotencyToken: metadata.idempotencyToken } : {})
    };

    const update = { [`flags.${MODULE_ID}.levelUpGrant`]: grant };
    if (this.settings().levelUpMode === "milestone") {
      const currentXp = Math.max(0, Math.trunc(Number(actor.system?.details?.xp?.value ?? 0)));
      const table = CONFIG.DND5E?.CHARACTER_EXP_LEVELS ?? [];
      // D&D5e indexes this table by the current level: index 1 is the 300 XP
      // threshold that reaches character level 2. Therefore target N uses N-1.
      const systemThreshold = Number(table[targetCharacterLevel - 1]);
      const preparedThreshold = Number(actor.system?.details?.xp?.max);
      const minimumXp = Number.isFinite(systemThreshold) ? systemThreshold
        : (Number.isFinite(preparedThreshold) ? preparedThreshold : currentXp);
      update["system.details.xp.value"] = Math.max(currentXp, minimumXp);
    }

    await actor.update(update, { characterBuilderMilestoneGrant: true });
    return actor.getFlag(MODULE_ID, "levelUpGrant");
  }

  static async revoke(actor) {
    if (!game.user.isGM) throw new Error(t("CB.LevelUp.OnlyTheGMCanRevokeA"));
    await actor.unsetFlag(MODULE_ID, "levelUpGrant");
  }

  static classSourceUuid(item) {
    return item?.getFlag?.("dnd5e", "sourceId")
      ?? item?._stats?.compendiumSource
      ?? item?.getFlag?.(MODULE_ID, "sourceSnapshot")?.uuid
      ?? null;
  }

  /**
   * The abilities that a class asks for, as alternatives. The class itself tells them (D&D5e
   * `primaryAbility`); the table covers a class without that field, such as one of the 2014 SRD.
   */
  static #primaryAbilities(cls) {
    const { value, all } = cls?.system?.primaryAbility ?? {};
    const abilities = [...value ?? []];
    if (abilities.length) return all ? [abilities] : abilities.map(ability => [ability]);
    return MULTICLASS_PRIMARY_ABILITIES[cls?.system?.identifier ?? cls?.identifier] ?? [];
  }

  /** `newClass` is a class option of the source registry or a class Item. */
  static multiclassPrerequisite(actor, newClass) {
    const settings = this.settings();
    if (!settings.enforceMulticlassRequirements) {
      return {
        qualified: true,
        checks: [],
        enforced: false,
        message: t("CB.LevelUp.MulticlassPrerequisitesAreDisabledByThe")
      };
    }
    const checks = [];
    const originalClass = this.originalClass(actor);
    const classes = new Map([originalClass, newClass].filter(Boolean).map(cls => [cls.system?.identifier ?? cls.identifier, cls]));
    for (const [identifier, cls] of classes) {
      const alternatives = this.#primaryAbilities(cls);
      if (!alternatives.length) continue;
      const qualified = alternatives.some(group => group.every(ability =>
        Number(actor.system?.abilities?.[ability]?.value ?? 0) >= 13
      ));
      checks.push({
        identifier,
        qualified,
        requirements: alternatives.map(group => group.map(ability => ability.toUpperCase()).join(t("CB.Common.ListAnd"))).join(t("CB.Common.ListOr"))
      });
    }
    const failed = checks.filter(check => !check.qualified);
    return {
      qualified: failed.length === 0,
      checks,
      enforced: true,
      message: failed.length
        ? t("CB.LevelUp.MulticlassPrerequisitesAreNotMet", { failed: failed.map(check => t("CB.LevelUp.Requires13", { identifier: check.identifier, requirements: check.requirements })).join("; ") })
        : t("CB.LevelUp.MulticlassPrerequisitesAreMet")
    };
  }
}
