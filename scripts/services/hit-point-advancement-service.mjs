import { advancementError } from "../utils/errors.mjs";
import { MODULE_ID } from "../constants.mjs";
import { LevelUpService } from "./level-up-service.mjs";
import { LevelUpDraftManager } from "./level-up-draft-manager.mjs";
import { t } from "../utils/i18n.mjs";

export class HitPointAdvancementService {
  static LOCK_FLAG = "levelUpHitPointRoll";
  static RESET_HISTORY_FLAG = "hitPointRollResetHistory";

  static sourceActor(draft) {
    const actorId = draft?.getFlag?.(MODULE_ID, "sourceActorId");
    return actorId ? game.actors.get(actorId) : null;
  }

  static lockedRoll(actor) {
    return foundry.utils.deepClone(actor?.getFlag?.(MODULE_ID, this.LOCK_FLAG) ?? null);
  }

  static #scopeKey(actor, state) {
    return [
      actor?.id ?? "unknown",
      Number(state?.sourceCharacterLevel ?? 0),
      Number(state?.targetCharacterLevel ?? 0)
    ].join(":");
  }

  static #legacyLockKey(actor, state) {
    return [
      this.#scopeKey(actor, state),
      String(state?.selectedClassIdentifier ?? ""),
      Number(state?.targetClassLevel ?? 0)
    ].join(":");
  }

  static #scopeMatches(lock, actor, state) {
    if (!lock || !actor || !state) return false;
    const scopeKey = lock.scopeKey ?? [
      actor.id,
      Number(lock.sourceCharacterLevel ?? 0),
      Number(lock.targetCharacterLevel ?? 0)
    ].join(":");
    return scopeKey === this.#scopeKey(actor, state)
      && Number(lock.sourceCharacterLevel) === Number(state.sourceCharacterLevel)
      && Number(lock.targetCharacterLevel) === Number(state.targetCharacterLevel);
  }

  static #selectionMatches(selection, state) {
    if (!selection || !state) return false;
    return String(selection.selectedClassIdentifier ?? "") === String(state.selectedClassIdentifier ?? "")
      && Number(selection.targetClassLevel ?? 0) === Number(state.targetClassLevel ?? 0);
  }

  static #originalSelection(lock) {
    return {
      selectedClassId: lock.selectedClassId ?? null,
      selectedClassSourceUuid: lock.selectedClassSourceUuid ?? null,
      selectedClassIdentifier: lock.selectedClassIdentifier ?? null,
      selectedClassName: lock.selectedClassName ?? null,
      multiclass: Boolean(lock.multiclass),
      sourceClassLevel: Number(lock.sourceClassLevel ?? 0),
      targetClassLevel: Number(lock.targetClassLevel ?? 0)
    };
  }

  static #stateSelection(state) {
    return {
      selectedClassId: state.selectedClassId ?? null,
      selectedClassSourceUuid: state.selectedClassSourceUuid ?? null,
      selectedClassIdentifier: state.selectedClassIdentifier ?? null,
      selectedClassName: state.selectedClassName ?? null,
      multiclass: Boolean(state.multiclass),
      sourceClassLevel: Number(state.sourceClassLevel ?? 0),
      targetClassLevel: Number(state.targetClassLevel ?? 0)
    };
  }

  static async hydrateLockedRoll(actor, draft) {
    const state = LevelUpDraftManager.getState(draft);
    let lock = this.lockedRoll(actor);

    // Migrate a roll stored only on an older Draft into the live Actor lock.
    if (!lock && state.hpResult?.method === "roll"
      && state.selectedClassIdentifier && Number(state.targetClassLevel) > 0) {
      const result = foundry.utils.deepClone(state.hpResult);
      result.lockKey ??= this.#legacyLockKey(actor, state);
      lock = {
        transactionId: state.transactionId,
        scopeKey: this.#scopeKey(actor, state),
        lockKey: result.lockKey,
        sourceCharacterLevel: state.sourceCharacterLevel,
        targetCharacterLevel: state.targetCharacterLevel,
        ...this.#stateSelection(state),
        denomination: result.sourceRollDenomination ?? result.denomination,
        lockedAt: result.rolledAt ?? Date.now(),
        lockedBy: game.user?.id ?? null,
        migratedFromDraft: true,
        result
      };
      await actor.setFlag(MODULE_ID, this.LOCK_FLAG, lock);
    }

    if (!lock) return null;
    lock.scopeKey ??= this.#scopeKey(actor, lock);
    const currentLevel = LevelUpService.actorLevel(actor);
    if (Number(lock.sourceCharacterLevel) !== Number(currentLevel)
      || Number(lock.targetCharacterLevel) !== Number(currentLevel) + 1) {
      await this.#archiveReset(actor, lock, "stale-transaction");
      await actor.unsetFlag(MODULE_ID, this.LOCK_FLAG);
      return null;
    }

    // An explicit player restart intentionally returns to Class selection while
    // preserving the Actor-level roll. Do not force the original Class back in.
    if (state.restartClassSelection && state.step === "class" && !state.selectedClassIdentifier) {
      if (state.transactionId !== lock.transactionId) {
        await LevelUpDraftManager.setState(draft, { transactionId: lock.transactionId });
      }
      return lock;
    }

    let selection = null;
    let result = null;
    if (state.selectedClassIdentifier && this.#selectionMatches(lock.activeSelection, state)) {
      selection = lock.activeSelection;
      result = lock.activeResult;
    } else if (state.selectedClassIdentifier && this.#selectionMatches(this.#originalSelection(lock), state)) {
      selection = this.#originalSelection(lock);
      result = lock.result;
    } else if (state.restartClassSelection && state.selectedClassIdentifier) {
      return lock;
    } else {
      selection = this.#originalSelection(lock);
      result = lock.result;
    }

    const selectedClassId = selection.multiclass
      ? null
      : (draft.items.get(selection.selectedClassId)?.id
        ?? draft.items.find(item => item.type === "class"
          && item.system?.identifier === selection.selectedClassIdentifier)?.id
        ?? selection.selectedClassId
        ?? null);
    const stepOrder = ["class", "hp", "advancements", "choices", "review"];
    const currentStepIndex = Math.max(0, stepOrder.indexOf(state.step ?? "class"));
    const patch = {
      transactionId: lock.transactionId ?? state.transactionId,
      step: currentStepIndex < 1 ? "hp" : state.step,
      selectedClassId,
      selectedClassSourceUuid: selection.selectedClassSourceUuid ?? null,
      selectedClassIdentifier: selection.selectedClassIdentifier,
      selectedClassName: selection.selectedClassName,
      multiclass: Boolean(selection.multiclass),
      sourceClassLevel: Number(selection.sourceClassLevel),
      targetClassLevel: Number(selection.targetClassLevel),
      hpMethod: result?.method ?? "roll",
      hpResult: foundry.utils.deepClone(result)
    };
    // The screen calls this on every draw: write only what differs.
    if (Object.entries(patch).some(([key, value]) => JSON.stringify(value ?? null) !== JSON.stringify(state[key] ?? null))) {
      await LevelUpDraftManager.setState(draft, patch);
    }
    return lock;
  }

  static assertClassSelectionAllowed(actor, selection, { allowRetarget = false } = {}) {
    const lock = this.lockedRoll(actor);
    if (!lock) return null;
    const proposed = {
      sourceCharacterLevel: LevelUpService.actorLevel(actor),
      targetCharacterLevel: LevelUpService.actorLevel(actor) + 1,
      ...selection
    };
    if (!this.#scopeMatches(lock, actor, proposed)) {
      throw new Error(t("CB.HitPointAdvancement.TheLockedHitDieBelongsTo"));
    }
    if (this.#selectionMatches(this.#originalSelection(lock), proposed)) {
      return foundry.utils.deepClone(lock.result);
    }
    if (allowRetarget) return null;
    throw new Error(t("CB.HitPointAdvancement.TheLockedResultBelongsToClass", { denomination: lock.denomination ?? t("CB.Common.HitDie"), selectedClassName: lock.selectedClassName, targetClassLevel: lock.targetClassLevel }));
  }

  static async methodAvailability(draft, registry) {
    const state = LevelUpDraftManager.getState(draft);
    const lock = this.lockedRoll(this.sourceActor(draft));
    const methods = this.methods();
    if (!lock) return methods.map(method => ({ ...method, disabled: false }));

    const hitDie = state.selectedClassIdentifier ? await this.classHitDie(draft, state, registry) : null;
    const retained = Boolean(state.restartClassSelection);
    const raw = Number(lock.result?.raw ?? 0);
    const canUseLocked = Boolean(hitDie && raw >= 1 && raw <= hitDie.maximum);
    return methods.map(method => {
      if (!retained) {
        return {
          ...method,
          label: method.id === "roll" ? t("CB.HitPointAdvancement.UseLockedRoll") : method.label,
          disabled: method.id !== "roll",
          description: method.id === "roll"
            ? t("CB.HitPointAdvancement.WasRolledOn", { raw, denomination: lock.result?.denomination ?? lock.denomination })
            : t("CB.HitPointAdvancement.ARollIsAlreadyLockedFor")
        };
      }
      if (method.id === "roll") {
        return {
          ...method,
          label: t("CB.HitPointAdvancement.UseLockedRoll"),
          disabled: !canUseLocked,
          description: canUseLocked
            ? t("CB.HitPointAdvancement.ReuseFromTheLockedRollFor", { raw, denomination: lock.result?.denomination ?? lock.denomination, denomination2: hitDie.denomination })
            : t("CB.HitPointAdvancement.CannotFitOnChooseAverage", { raw, denomination: hitDie?.denomination ?? t("CB.HitPointAdvancement.TheSelectedClassHitDie") })
        };
      }
      if (method.id === "average") {
        return { ...method, disabled: false, description: t("CB.HitPointAdvancement.UseTheSelectedClassFixedAverage") };
      }
      return { ...method, disabled: true, description: t("CB.HitPointAdvancement.MaximumIsUnavailableAfterAHit") };
    });
  }

  static validateLockedResult(actor, state) {
    const lock = this.lockedRoll(actor);
    if (!lock) {
      if (state?.hpResult?.method === "roll") {
        throw new Error(t("CB.HitPointAdvancement.TheRolledHitPointResultIs"));
      }
      return true;
    }
    if (!this.#scopeMatches(lock, actor, state)) {
      throw new Error(t("CB.HitPointAdvancement.ThePersistentHitDieLockBelongs"));
    }
    if (state?.hpResult?.method !== "roll") return true;

    const expected = this.#selectionMatches(lock.activeSelection, state)
      ? lock.activeResult
      : this.#selectionMatches(this.#originalSelection(lock), state)
        ? lock.result
        : null;
    if (!expected) throw new Error(t("CB.HitPointAdvancement.TheSelectedClassDoesNotMatch"));
    const fields = [
      "method", "lockKey", "raw", "applied", "denomination", "sourceRollDenomination",
      "rollFormula", "rolledAt", "maximum", "average", "minimumAverage",
      "selectedClassIdentifier", "targetClassLevel"
    ];
    for (const field of fields) {
      if (String(expected?.[field] ?? "") !== String(state.hpResult?.[field] ?? "")) {
        throw new Error(t("CB.HitPointAdvancement.TheLockedHitPointChangedUnexpectedly", { field }));
      }
    }
    return true;
  }

  static async clearLockedRoll(actor, { reason = "committed", archive = false, render = true } = {}) {
    const lock = this.lockedRoll(actor);
    if (!lock) return;
    if (archive) await this.#archiveReset(actor, lock, reason);
    if (render === false) {
      await actor.update({ [`flags.${MODULE_ID}.${this.LOCK_FLAG}`]: new foundry.data.operators.ForcedDeletion() }, {
        render: false,
        characterBuilderHitPointLockCleanup: true
      });
    } else await actor.unsetFlag(MODULE_ID, this.LOCK_FLAG);
  }

  static async #archiveReset(actor, lock, reason) {
    const history = actor.getFlag(MODULE_ID, this.RESET_HISTORY_FLAG) ?? [];
    history.push({
      transactionId: lock.transactionId ?? null,
      resetAt: Date.now(),
      resetBy: game.user?.id ?? null,
      reason,
      selectedClassIdentifier: lock.selectedClassIdentifier ?? null,
      selectedClassName: lock.selectedClassName ?? null,
      targetCharacterLevel: lock.targetCharacterLevel ?? null,
      targetClassLevel: lock.targetClassLevel ?? null,
      result: foundry.utils.deepClone(lock.result ?? null)
    });
    await actor.setFlag(MODULE_ID, this.RESET_HISTORY_FLAG, history.slice(-20));
  }

  static methods() {
    const settings = LevelUpService.settings();
    const methods = settings.hitPointAdvancement?.methods ?? {};
    return [
      { id: "roll", label: t("CB.Common.Roll"), enabled: Boolean(methods.roll), icon: "fa-solid fa-dice-d20", description: settings.hitPointAdvancement?.minimumAverageOnRoll
        ? t("CB.HitPointAdvancement.OneRollLockedAtOnceBelow") : t("CB.HitPointAdvancement.OneRollLockedAtOnceThere") },
      { id: "average", label: t("CB.Common.Average"), enabled: Boolean(methods.average), icon: "fa-solid fa-scale-balanced", description: t("CB.HitPointAdvancement.UseTheFixedClassAverage") },
      { id: "maximum", label: t("CB.Common.Maximum"), enabled: Boolean(methods.maximum), icon: "fa-solid fa-heart", description: t("CB.HitPointAdvancement.UseTheFullHitDieValue") }
    ].filter(method => method.enabled);
  }

  static async classHitDie(draft, state, registry) {
    let cls = state.selectedClassId ? draft.items.get(state.selectedClassId) : null;
    if (!cls && state.selectedClassSourceUuid) cls = await fromUuid(state.selectedClassSourceUuid);
    if (!cls && state.selectedClassIdentifier) {
      const option = registry.preferredOption("class", state.selectedClassIdentifier);
      if (option) cls = await fromUuid(option.uuid);
    }
    if (!cls) throw new Error(t("CB.HitPointAdvancement.ChooseAClassBeforeResolvingHit"));
    const denomination = String(cls.system?.hd?.denomination ?? "");
    const maximum = Number(denomination.replace(/^d/i, ""));
    if (!/^d\d+$/i.test(denomination) || !Number.isFinite(maximum) || maximum <= 0) {
      throw new Error(t("CB.HitPointAdvancement.UnableToDetermineTheHitDie", { clsName: cls.name }));
    }
    return { cls, denomination, maximum, average: (maximum / 2) + 1 };
  }

  static async resolve(draft, registry, method) {
    const state = LevelUpDraftManager.getState(draft);
    const settings = LevelUpService.settings();
    const allowed = this.methods().map(entry => entry.id);
    const selected = allowed.includes(method)
      ? method
      : allowed.includes(settings.hitPointAdvancement?.defaultMethod)
        ? settings.hitPointAdvancement.defaultMethod
        : allowed[0];
    if (!selected) throw advancementError(t("CB.HitPointAdvancement.NoHitPointAdvancementMethodIs"));

    const hitDie = await this.classHitDie(draft, state, registry);
    const actor = this.sourceActor(draft);
    if (!actor) throw new Error(t("CB.HitPointAdvancement.TheSourceActorForThisLevel"));
    const lockKey = this.#legacyLockKey(actor, state);
    let persistentLock = this.lockedRoll(actor);
    if (persistentLock && !this.#scopeMatches(persistentLock, actor, state)) {
      throw new Error(t("CB.HitPointAdvancement.AHitDieResultIsAlready"));
    }
    if (persistentLock && selected === "maximum") {
      throw new Error(t("CB.HitPointAdvancement.MaximumIsUnavailableAfterAHitDie"));
    }
    if (persistentLock && selected === "average" && !state.restartClassSelection) {
      throw new Error(t("CB.HitPointAdvancement.TheHitDieRollIsLocked"));
    }

    let result;
    if (persistentLock && selected === "roll") {
      const raw = Number(persistentLock.result?.raw ?? 0);
      if (raw < 1 || raw > hitDie.maximum) {
        throw new Error(t("CB.HitPointAdvancement.WasRolledPreviouslyAndCannotFit", { raw, denomination: hitDie.denomination }));
      }
      const minimumAverage = Boolean(settings.hitPointAdvancement?.minimumAverageOnRoll);
      const applied = minimumAverage ? Math.max(raw, hitDie.average) : raw;
      result = {
        method: "roll",
        lockKey: persistentLock.lockKey ?? persistentLock.result?.lockKey,
        sourceRollDenomination: persistentLock.result?.sourceRollDenomination
          ?? persistentLock.result?.denomination
          ?? persistentLock.denomination,
        denomination: hitDie.denomination,
        maximum: hitDie.maximum,
        average: hitDie.average,
        raw,
        applied,
        minimumAverage,
        rolledAt: persistentLock.result?.rolledAt,
        rollFormula: persistentLock.result?.rollFormula ?? persistentLock.result?.denomination,
        selectedClassIdentifier: state.selectedClassIdentifier,
        targetClassLevel: Number(state.targetClassLevel),
        reusedForDifferentHitDie: hitDie.denomination !== (persistentLock.result?.denomination ?? persistentLock.denomination)
      };
      persistentLock.activeSelection = this.#stateSelection(state);
      persistentLock.activeResult = foundry.utils.deepClone(result);
      await actor.setFlag(MODULE_ID, this.LOCK_FLAG, persistentLock);
    } else if (!persistentLock && selected === "roll") {
      const roll = await new Roll(hitDie.denomination).evaluate();
      const raw = Number(roll.total);
      const minimumAverage = Boolean(settings.hitPointAdvancement?.minimumAverageOnRoll);
      const applied = minimumAverage ? Math.max(raw, hitDie.average) : raw;
      await roll.toMessage({
        flavor: t("CB.HitPointAdvancement.CharacterBuilderLevelUpHitPoints", { selectedClassName: state.selectedClassName, targetCharacterLevel: state.targetCharacterLevel }),
        speaker: ChatMessage.getSpeaker({ actor: draft })
      });
      result = {
        method: "roll",
        lockKey,
        sourceRollDenomination: hitDie.denomination,
        denomination: hitDie.denomination,
        maximum: hitDie.maximum,
        average: hitDie.average,
        raw,
        applied,
        minimumAverage,
        rolledAt: Date.now(),
        rollFormula: hitDie.denomination,
        selectedClassIdentifier: state.selectedClassIdentifier,
        targetClassLevel: Number(state.targetClassLevel),
        reusedForDifferentHitDie: false
      };
      persistentLock = {
        transactionId: state.transactionId,
        scopeKey: this.#scopeKey(actor, state),
        lockKey,
        sourceCharacterLevel: state.sourceCharacterLevel,
        targetCharacterLevel: state.targetCharacterLevel,
        ...this.#stateSelection(state),
        denomination: hitDie.denomination,
        lockedAt: Date.now(),
        lockedBy: game.user?.id ?? null,
        result: foundry.utils.deepClone(result),
        activeSelection: this.#stateSelection(state),
        activeResult: foundry.utils.deepClone(result)
      };
      await actor.setFlag(MODULE_ID, this.LOCK_FLAG, persistentLock);
    } else if (selected === "maximum") {
      result = {
        method: "maximum", lockKey, denomination: hitDie.denomination,
        maximum: hitDie.maximum, average: hitDie.average,
        raw: hitDie.maximum, applied: hitDie.maximum, minimumAverage: false,
        selectedClassIdentifier: state.selectedClassIdentifier,
        targetClassLevel: Number(state.targetClassLevel), resolvedAt: Date.now()
      };
    } else {
      result = {
        method: "average", lockKey, denomination: hitDie.denomination,
        maximum: hitDie.maximum, average: hitDie.average,
        raw: hitDie.average, applied: hitDie.average, minimumAverage: false,
        selectedClassIdentifier: state.selectedClassIdentifier,
        targetClassLevel: Number(state.targetClassLevel), resolvedAt: Date.now()
      };
      if (persistentLock) {
        persistentLock.activeSelection = this.#stateSelection(state);
        persistentLock.activeResult = foundry.utils.deepClone(result);
        await actor.setFlag(MODULE_ID, this.LOCK_FLAG, persistentLock);
      }
    }

    await LevelUpDraftManager.setState(draft, {
      hpMethod: selected,
      hpResult: result,
      step: "advancements"
    });
    return result;
  }

  static advancementValue(result) {
    if (!result) throw new Error(t("CB.HitPointAdvancement.ResolveHitPointsBeforeApplyingThe"));
    if (result.method === "average") return "avg";
    if (result.method === "maximum") return "max";
    return Math.trunc(Number(result.applied));
  }

  static summary(result) {
    if (!result) return t("CB.HitPointAdvancement.NotResolved");
    if (result.method === "roll") {
      const reused = result.reusedForDifferentHitDie
        ? t("CB.HitPointAdvancement.ReusedFor", { denomination: result.denomination })
        : "";
      if (result.minimumAverage && result.applied !== result.raw) {
        return t("CB.HitPointAdvancement.LockedRollAppliedByMinimumAverage", { raw: result.raw, reused, average: result.average });
      }
      return t("CB.HitPointAdvancement.LockedRoll", { applied: result.applied, reused });
    }
    if (result.method === "maximum") return t("CB.HitPointAdvancement.Maximum", { maximum: result.maximum, denomination: result.denomination });
    return t("CB.HitPointAdvancement.Average", { average: result.average, denomination: result.denomination });
  }
}
