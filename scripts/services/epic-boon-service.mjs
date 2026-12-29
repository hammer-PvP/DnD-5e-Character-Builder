import { advancementError } from "../utils/errors.mjs";
import { MODULE_ID } from "../constants.mjs";
import { LevelUpService } from "./level-up-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { ModalStackService } from "./modal-stack-service.mjs";
import { SourceRegistry } from "./source-registry.mjs";
import { AdvancementCompletionGateService } from "./advancement-completion-gate-service.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * GM-granted Epic Boon rewards. A grant only creates a pending permission.
 * The player chooses an official Epic Boon and D&D5e applies its native
 * Advancements directly to the live Actor.
 *
 * D&D5e only lets a level 19 character take these feats, and the rules give
 * extra ones at level 20. With "Only for Eligible Characters" off, the GM may
 * grant one earlier. The grant records it, and only the level is waived.
 */
export class EpicBoonService {
  static PENDING_FLAG = "pendingEpicBoonGift";
  static HISTORY_FLAG = "epicBoonGiftHistory";
  static #activeClaims = new Set();

  static settings() {
    return LevelUpService.settings();
  }

  static onlyForEligible(settings = this.settings()) {
    return settings.epicBoonsOnlyForEligible !== false;
  }

  static pending(actor) {
    return actor?.getFlag?.(MODULE_ID, this.PENDING_FLAG) ?? null;
  }

  static grantEligibility(actor) {
    const settings = this.settings();
    if (!settings.enableEpicBoons) return { eligible: false, reason: t("CB.EpicBoon.EpicBoonsAreDisabledInCharacter") };
    if (!settings.enableGrantEpicBoons) return { eligible: false, reason: t("CB.EpicBoon.GrantEpicBoonsIsDisabledIn") };
    if (!actor || actor.type !== "character") return { eligible: false, reason: t("CB.EpicBoon.PlayerCharacterActorsOnly") };
    if (actor.getFlag(MODULE_ID, "isDraft") || actor.getFlag(MODULE_ID, "isLevelUpDraft")) {
      return { eligible: false, reason: t("CB.EpicBoon.DraftActorsAreNotEligible") };
    }
    if (!actor.items.some(item => item.type === "class")) {
      return { eligible: false, reason: t("CB.Common.CompleteCharacterCreationFirst") };
    }
    const level = LevelUpService.actorLevel(actor);
    if (level < 20 && this.onlyForEligible(settings)) {
      return { eligible: false, reason: t("CB.EpicBoon.AvailableOnlyForLevel20Characters") };
    }
    if (this.pending(actor)?.available) return { eligible: false, reason: t("CB.Common.EpicBoonAlreadyPending") };
    return { eligible: true, reason: t("CB.EpicBoon.ReadyForAnEpicBoonGrant") };
  }

  static async grant(actor, metadata = {}) {
    if (!game.user.isGM) throw new Error(t("CB.EpicBoon.OnlyAGMCanGrantAn"));
    const settings = this.settings();
    if (!settings.enableEpicBoons || !settings.enableGrantEpicBoons) {
      throw new Error(t("CB.Common.GrantEpicBoonsRequiresBothEnable"));
    }
    const eligibility = this.grantEligibility(actor);
    if (!eligibility.eligible) throw new Error(eligibility.reason);

    const grantId = foundry.utils.randomID?.(24) ?? crypto.randomUUID();
    const pending = {
      available: true,
      grantId,
      grantedAt: Date.now(),
      grantedBy: game.user.id,
      characterLevel: LevelUpService.actorLevel(actor),
      ...(LevelUpService.actorLevel(actor) < 20 ? { levelWaived: true } : {}),
      ...(metadata.batchId ? { batchId: metadata.batchId } : {}),
      ...(metadata.idempotencyToken ? { idempotencyToken: metadata.idempotencyToken } : {})
    };
    await actor.setFlag(MODULE_ID, this.PENDING_FLAG, pending);
    actor.sheet?.render?.(false);
    return pending;
  }

  static async revoke(actor) {
    if (!game.user.isGM) throw new Error(t("CB.EpicBoon.OnlyAGMCanRevokeA"));
    if (!this.pending(actor)?.available) throw new Error(t("CB.Common.ThisActorHasNoPendingEpic"));
    await actor.unsetFlag(MODULE_ID, this.PENDING_FLAG);
    actor.sheet?.render?.(false);
  }

  static async claim(actor) {
    if (!this.settings().enableEpicBoons) throw new Error(t("CB.Common.EpicBoonsAreDisabledByThe"));
    if (!actor || actor.type !== "character") throw new Error(t("CB.EpicBoon.EpicBoonsCanBeClaimedOnly"));
    if (!actor.isOwner) throw new Error(t("CB.Common.YouDoNotOwnThisActor"));
    const pending = this.pending(actor);
    if (!pending?.available) throw new Error(t("CB.Common.ThisActorHasNoPendingEpic"));
    if (LevelUpService.actorLevel(actor) < 20 && !pending.levelWaived) {
      throw new Error(t("CB.EpicBoon.EpicBoonGiftsCanBeClaimed"));
    }
    // The open Level Up works on a copy of these Items. A Boon added now would make its commit fail.
    if (LevelUpService.eligibility(actor).hasDraft) {
      throw new Error(t("CB.EpicBoon.FinishOrResetThePendingLevel"));
    }
    if (this.#activeClaims.has(actor.id)) throw new Error(t("CB.EpicBoon.AnEpicBoonChoiceIsAlready"));

    this.#activeClaims.add(actor.id);
    let snapshot = null;
    let transactionId = null;
    try {
      const sourceUuid = await this.#selectEpicBoon(actor);
      if (!sourceUuid) return { completed: false, cancelled: true };

      const source = await fromUuid(sourceUuid);
      const invalid = await this.#invalidSelectionReason(source, actor, sourceUuid);
      if (invalid) throw new Error(invalid);

      transactionId = foundry.utils.randomID?.(24) ?? crypto.randomUUID();
      snapshot = this.#claimSnapshot(actor);
      const itemData = game.items?.fromCompendium
        ? game.items.fromCompendium(source, { keepId: true })
        : source.toObject();
      delete itemData._id;
      itemData.flags ??= {};
      itemData.flags.dnd5e ??= {};
      itemData.flags.dnd5e.sourceId = sourceUuid;
      itemData.flags[MODULE_ID] = {
        ...(itemData.flags[MODULE_ID] ?? {}),
        epicBoonGift: {
          transactionId,
          grantId: pending.grantId,
          sourceUuid,
          grantedAt: pending.grantedAt,
          grantedBy: pending.grantedBy,
          claimedAt: null,
          claimedBy: game.user.id
        }
      };

      const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
      if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
      const manager = Manager.forNewItem(actor, itemData, {
        window: { title: t("CB.Common.ClaimEpicBoon") },
        characterBuilderEpicBoonGift: true
      });
      if (!manager.steps.length) {
        throw advancementError(t("CB.EpicBoon.TheSelectedEpicBoonHasNo"));
      }

      return await NativeAdvancementModalGuard.run(manager, {
        onComplete: async () => {
          AdvancementCompletionGateService.assertItemPrerequisites(actor, snapshot.items);
          return this.#finalizeClaim(actor, { transactionId, sourceUuid, pending });
        }
      });
    } catch (error) {
      if (snapshot && transactionId && this.#claimChanged(actor, snapshot, transactionId)) {
        try {
          await this.#rollbackClaim(actor, snapshot, transactionId);
          const restored = new Error(t("CB.EpicBoon.TheEpicBoonChangesWereRolled", { message: error.message }));
          restored.cause = error;
          restored.epicBoonRolledBack = true;
          throw restored;
        } catch (rollbackError) {
          if (rollbackError?.epicBoonRolledBack) throw rollbackError;
          console.error(`${MODULE_ID} | Epic Boon rollback failed.`, rollbackError);
          const critical = new Error(t("CB.EpicBoon.CriticalEpicBoonRollbackFailureThe"));
          critical.cause = error;
          critical.rollbackCause = rollbackError;
          throw critical;
        }
      }
      throw error;
    } finally {
      this.#activeClaims.delete(actor.id);
    }
  }

  static async #selectEpicBoon(actor) {
    const Browser = globalThis.dnd5e?.applications?.CompendiumBrowser;
    if (!Browser?.selectOne) throw new Error(t("CB.EpicBoon.DD5eCompendiumBrowserIsUnavailable"));

    while (true) {
      const result = await ModalStackService.runDetachedSelection(() => Browser.selectOne({
        tab: "feats",
        hint: t("CB.EpicBoon.ChooseOneEpicBoon"),
        filters: {
          locked: {
            types: new Set(["feat"]),
            additional: {
              category: { feat: 1 },
              subtype: { epicBoon: 1 }
            }
          }
        }
      }), {
        ownerElement: ModalStackService.findForegroundOwnerElement(),
        label: t("CB.EpicBoon.EpicBoonSelection"),
        message: t("CB.EpicBoon.ChooseOrCancelTheEpicBoon")
      });
      if (!result) return null;

      const candidate = await fromUuid(result);
      const invalid = await this.#invalidSelectionReason(candidate, actor, result);
      if (!invalid) return result;
      await this.#showInvalidChoice(candidate, invalid);
    }
  }

  static async #invalidSelectionReason(candidate, actor, sourceUuid) {
    if (!this.settings().enableEpicBoons) return t("CB.Common.EpicBoonsAreDisabledByThe");
    if (!NativeFeatChoiceGuard.isEpicBoon(candidate)) {
      return t("CB.EpicBoon.TheSelectedDocumentIsNotAn");
    }

    const registry = new SourceRegistry();
    await registry.load();
    if (!String(sourceUuid ?? "").startsWith("Compendium.") || !registry.isUuidAllowed(sourceUuid)) {
      return t("CB.EpicBoon.TheSelectedEpicBoonIsNot");
    }

    if (!NativeFeatChoiceGuard.isRepeatable(candidate)
      && NativeFeatChoiceGuard.findOwnedEquivalent(candidate, actor)) {
      return t("CB.EpicBoon.IsAlreadyOwnedAndCannotBe", { candidateName: candidate.name });
    }
    const prerequisites = await candidate.system?.assertPrerequisites?.(actor, {
      level: this.pending(actor)?.levelWaived
        ? Math.max(LevelUpService.actorLevel(actor), Number(candidate.system?.prerequisites?.level ?? 0))
        : LevelUpService.actorLevel(actor)
    });
    if (Array.isArray(prerequisites) && prerequisites.length) return prerequisites.join(" ");
    return null;
  }

  static async #finalizeClaim(actor, { transactionId, sourceUuid, pending }) {
    const item = actor.items.find(candidate =>
      candidate.getFlag(MODULE_ID, "epicBoonGift")?.transactionId === transactionId
    );
    if (!item) throw advancementError(t("CB.EpicBoon.TheEpicBoonItemWasNot"));

    const history = foundry.utils.deepClone(actor.getFlag(MODULE_ID, this.HISTORY_FLAG) ?? []);
    const claimedAt = Date.now();
    const entry = {
      transactionId,
      grantId: pending.grantId,
      sourceUuid,
      boonItemId: item.id,
      boonName: item.name,
      boonIdentifier: item.system?.identifier ?? "",
      grantedAt: pending.grantedAt,
      grantedBy: pending.grantedBy,
      claimedAt,
      claimedBy: game.user.id,
      characterLevel: LevelUpService.actorLevel(actor),
      advancement: foundry.utils.deepClone(item.system?.advancement ?? {})
    };

    await item.setFlag(MODULE_ID, "epicBoonGift", {
      ...item.getFlag(MODULE_ID, "epicBoonGift"),
      claimedAt,
      claimedBy: game.user.id
    });
    await actor.update({
      [`flags.${MODULE_ID}.${this.HISTORY_FLAG}`]: [...history, entry].slice(-50),
      [`flags.${MODULE_ID}.${this.PENDING_FLAG}`]: new foundry.data.operators.ForcedDeletion()
    }, { characterBuilderEpicBoonGift: true });
    ui.notifications.info(t("CB.EpicBoon.WasAddedTo", { itemName: item.name, actorName: actor.name }));
    actor.sheet?.render?.(false);
  }

  static #claimSnapshot(actor) {
    return {
      itemIds: new Set(actor.items.map(item => item.id)),
      items: actor.items.map(item => item.toObject()),
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"]
        .map(key => [key, Number(actor.system?.abilities?.[key]?.value ?? 0)])),
      pending: foundry.utils.deepClone(this.pending(actor)),
      historyExists: actor.getFlag(MODULE_ID, this.HISTORY_FLAG) !== undefined,
      history: foundry.utils.deepClone(actor.getFlag(MODULE_ID, this.HISTORY_FLAG) ?? [])
    };
  }

  static #claimChanged(actor, snapshot, transactionId) {
    if (actor.items.some(item => item.getFlag?.(MODULE_ID, "epicBoonGift")?.transactionId === transactionId)) return true;
    if (!this.pending(actor)?.available) return true;
    const currentHistory = actor.getFlag(MODULE_ID, this.HISTORY_FLAG) ?? [];
    if (currentHistory.length !== snapshot.history.length) return true;
    return Object.entries(snapshot.abilities)
      .some(([key, value]) => Number(actor.system?.abilities?.[key]?.value ?? 0) !== value);
  }

  static async #rollbackClaim(actor, snapshot, transactionId) {
    const boon = actor.items.find(item => item.getFlag?.(MODULE_ID, "epicBoonGift")?.transactionId === transactionId);
    const createdIds = new Set();
    if (boon) createdIds.add(boon.id);
    if (boon) {
      for (const item of actor.items) {
        if (snapshot.itemIds.has(item.id)) continue;
        const origin = String(item.getFlag?.("dnd5e", "advancementOrigin") ?? item.flags?.dnd5e?.advancementOrigin ?? "");
        const root = String(item.getFlag?.("dnd5e", "advancementRoot") ?? item.flags?.dnd5e?.advancementRoot ?? "");
        if (origin.startsWith(`${boon.id}.`) || root.startsWith(`${boon.id}.`)) createdIds.add(item.id);
      }
    }
    if (createdIds.size) {
      await actor.deleteEmbeddedDocuments("Item", [...createdIds], { characterBuilderEpicBoonRollback: true });
    }

    const update = Object.fromEntries(Object.entries(snapshot.abilities)
      .map(([key, value]) => [`system.abilities.${key}.value`, value]));
    update[`flags.${MODULE_ID}.${this.PENDING_FLAG}`] = snapshot.pending;
    if (snapshot.historyExists) update[`flags.${MODULE_ID}.${this.HISTORY_FLAG}`] = snapshot.history;
    else update[`flags.${MODULE_ID}.${this.HISTORY_FLAG}`] = new foundry.data.operators.ForcedDeletion();
    await actor.update(update, { characterBuilderEpicBoonRollback: true });
    actor.sheet?.render?.(false);
  }

  static async #showInvalidChoice(candidate, reason) {
    const name = foundry.utils.escapeHTML(candidate?.name ?? t("CB.EpicBoon.TheSelectedDocument"));
    const content = `<div class="cb-structural-error">
      <p><strong>${t("CB.EpicBoon.CannotBeSelected", { name })}</strong></p>
      <p>${foundry.utils.escapeHTML(reason)}</p>
      <p>${t("CB.EpicBoon.TheChoiceWasNotAppliedChoose")}</p>
    </div>`;
    const DialogV2 = foundry.applications?.api?.DialogV2;
    if (DialogV2?.wait) {
      await DialogV2.wait({
        window: { title: t("CB.EpicBoon.InvalidEpicBoonChoice"), modal: true },
        content,
        buttons: [{ action: "choose", label: t("CB.EpicBoon.ChooseAnotherEpicBoon"), icon: "fa-solid fa-rotate-left", default: true }],
        close: () => "choose"
      });
    } else ui.notifications.warn(`${candidate?.name ?? t("CB.Common.EpicBoon")}: ${reason}`, { permanent: true });
  }
}
