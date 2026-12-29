import { MODULE_ID } from "../constants.mjs";
import { RulesAssistanceSettingsService } from "./rules-assistance-settings-service.mjs";

const BINDING_FLAG = "nativeEnchantmentBinding";
import { bindings, targetRules } from "./invocation-targets.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * Reconciles the Character Builder's managed Invocation target with the native
 * D&D5e Enchant Activity supplied by the PHB. The resulting cantrip remains a
 * single native Item with a native enchantment; no duplicate cantrip, Activity,
 * or roll command is created.
 */
export class AgonizingBlastBindingService {
  static #initialized = false;
  static #timers = new Map();
  static #locks = new Map();

  static initialize() {
    if (this.#initialized) return;
    this.#initialized = true;

    const scheduleItem = (item, options, userId) => {
      const actor = item?.actor ?? item?.parent?.actor ?? item?.parent;
      if (!actor || this.#locks.has(actor.id) || this.#isExplicitlyReconciledMutation(options)) return;
      if (!this.#canReact(actor, userId)) return;
      this.schedule(actor);
    };
    const scheduleEffect = (effect, options, userId) => {
      const item = effect?.parent;
      const actor = item?.actor ?? item?.parent;
      if (!actor || this.#locks.has(actor.id) || this.#isExplicitlyReconciledMutation(options)) return;
      if (!this.#canReact(actor, userId)) return;
      this.schedule(actor);
    };

    Hooks.on("createItem", scheduleItem);
    Hooks.on("updateItem", scheduleItem);
    Hooks.on("deleteItem", scheduleItem);
    Hooks.on("createActiveEffect", scheduleEffect);
    Hooks.on("updateActiveEffect", scheduleEffect);
    Hooks.on("deleteActiveEffect", scheduleEffect);
  }

  static enabled() {
    return RulesAssistanceSettingsService.ruleEnabled("agonizing-blast-native-binding");
  }

  static async ready() {
    // Historical sheets are repaired only through the GM scan.
  }

  static schedule(actor, delay = 80) {
    if (!this.enabled() || !actor?.id) return;
    // Drafts are explicitly reconciled by their transaction services after
    // native advancement has settled. Hook timers can run against transient
    // clones sharing the same actor ID and update a no-longer-live Effect.
    if (actor.getFlag?.(MODULE_ID, "isDraft") || actor.getFlag?.(MODULE_ID, "isLevelUpDraft")
      || actor.getFlag?.(MODULE_ID,"commitSafetyBackup") || actor.getFlag?.(MODULE_ID,"commitSafetyLock")) return;
    const previous = this.#timers.get(actor.id);
    if (previous) clearTimeout(previous);
    const timer = setTimeout(() => {
      this.#timers.delete(actor.id);
      void this.reconcileActor(actor, { reason: "document-change" }).catch(error => {
        console.warn(`${MODULE_ID} | Warlock cantrip binding reconciliation failed for ${actor.name}.`, error);
      });
    }, Math.max(0, Number(delay) || 0));
    this.#timers.set(actor.id, timer);
  }

  static async reconcileActor(actor, { reason = "manual", render = true, only = null } = {}) {
    if (actor?.getFlag?.(MODULE_ID,"commitSafetyLock") || !this.enabled()) return { checked: 0, applied: 0, adopted: 0, removed: 0, missing: 0, disabled: true };
    if (!actor || actor.type !== "character") return { checked: 0, applied: 0, adopted: 0, removed: 0, missing: 0 };
    const key = actor.id ?? actor.uuid;
    if (this.#locks.has(key)) {
      if (only) throw new Error(t("CB.AgonizingBlastBinding.InvocationUpdateInProgressScanAgain"));
      return this.#locks.get(key);
    }
    clearTimeout(this.#timers.get(key));
    this.#timers.delete(key);

    const operation = this.#reconcile(actor, { reason, render, only }).finally(() => {
      if (this.#locks.get(key) === operation) this.#locks.delete(key);
    });
    this.#locks.set(key, operation);
    return operation;
  }

  static async #reconcile(actor, { reason, render, only }) {
    const summary = { checked: 0, applied: 0, adopted: 0, removed: 0, missing: 0, reason };
    const invocations = this.#items(actor).filter(item => bindings.has(this.#identifier(item)) && (!only || only.has(item.id)));
    const desiredKeys = new Set();

    for (const invocation of invocations) {
      const instance = invocation.getFlag?.(MODULE_ID, "invocationInstance")
        ?? invocation.flags?.[MODULE_ID]?.invocationInstance
        ?? {};
      if (!instance.targetCantripItemId && !instance.targetCantripIdentifier) continue;
      summary.checked += 1;

      const target = this.#targetCantrip(actor, instance);
      if (!target || !targetRules(target).includes(this.#identifier(invocation))) {
        summary.missing += 1;
        continue;
      }

      const activity = this.#enchantActivity(invocation);
      const profileId = activity?.availableEnchantments?.[0]?._id
        ?? this.#activityEffectRefs(activity)[0]?._id
        ?? this.#effects(invocation).find(effect => effect.type === "enchantment")?.id
        ?? this.#effects(invocation).find(effect => effect.type === "enchantment")?._id
        ?? null;
      if (!activity?.applyEnchantment || !profileId) {
        summary.missing += 1;
        continue;
      }

      const binding = {
        type: this.#identifier(invocation),
        invocationItemId: invocation.id,
        invocationInstanceId: instance.instanceId ?? null,
        targetItemId: target.id,
        activityId: activity.id,
        profileId
      };
      desiredKeys.add(this.#bindingKey(binding));

      let effect = this.#findOwnedEffect(target, binding, activity);
      if (effect && !this.#effectBinding(effect)) {
        // A manual native binding must survive reconciliation and Undo.
        summary.adopted += 1;
        continue;
      }

      if (!effect) {
        if (this.#effects(target).some(e=>e.system?.origin?.profile===profileId)) {
          summary.missing += 1;
          continue;
        }
        effect = await activity.applyEnchantment(profileId, target, { strict: false });
        if (!effect) {
          summary.missing += 1;
          continue;
        }
        summary.applied += 1;
      }

      const current = this.#effectBinding(effect);
      if (this.#bindingKey(current) !== this.#bindingKey(binding)) {
        // Enchantment APIs may return a detached intermediate Effect during a
        // native AdvancementManager transaction. Only send updates to the
        // server for an Effect confirmed in the live EmbeddedCollection.
        const live = target.effects?.get?.(effect.id);
        const persistent = actor.id && game.actors?.get?.(actor.id) === actor;
        if (!persistent) {
          const local = live ?? effect;
          local.updateSource({ [`flags.${MODULE_ID}.${BINDING_FLAG}`]: binding });
        } else if (live) {
          await live.update({ [`flags.${MODULE_ID}.${BINDING_FLAG}`]: binding }, {
            render, characterBuilderRulesAssistance: true
          });
        } else {
          summary.missing += 1;
          console.warn(`${MODULE_ID} | Invocation binding was deferred: Effect ${effect.id} is not in the live collection of ${target.name}.`);
        }
      }
    }

    if (only) return summary;
    for (const item of this.#items(actor)) {
      for (const effect of this.#effects(item)) {
        const binding = this.#effectBinding(effect);
        if (!bindings.has(binding?.type) || binding.targetItemId!==item.id) continue;
        const owner = actor.items.get(binding.invocationItemId);
        if (owner && owner.flags?.[MODULE_ID]?.invocationInstance?.targetCantripItemId===item.id) continue;
        if (desiredKeys.has(this.#bindingKey(binding))) continue;
        await effect.delete({ render, characterBuilderRulesAssistance: true });
        summary.removed += 1;
      }
    }

    return summary;
  }

  static #targetCantrip(actor, instance) {
    const byId = instance.targetCantripItemId ? actor.items?.get?.(instance.targetCantripItemId) : null;
    if (instance.targetCantripItemId) return byId?.type==="spell" && Number(byId.system?.level)===0 &&
      (!instance.targetCantripIdentifier || byId.system.identifier===instance.targetCantripIdentifier) &&
      (this.#classIdentifier(byId)==="warlock" || byId.flags?.[MODULE_ID]?.eldritchInvocationAugments?.some(a=>a.instanceId===instance.instanceId)) ? byId : null;
    return this.#items(actor).find(item => item.type === "spell"
      && Number(item.system?.level ?? 0) === 0
      && String(item.system?.identifier ?? "") === String(instance.targetCantripIdentifier ?? "")
      && this.#classIdentifier(item) === "warlock") ?? null;
  }

  static #enchantActivity(invocation) {
    return this.#activities(invocation).find(activity => activity?.type === "enchant"
      && this.#activityEffectRefs(activity).length) ?? null;
  }

  static #findOwnedEffect(target, binding, activity) {
    return this.#effects(target).find(effect => {
      const current = this.#effectBinding(effect);
      if (current && this.#bindingKey(current) === this.#bindingKey(binding)) return true;
      if (current) return false;
      const origin = effect.system?.origin;
      const profile = origin?.profile ?? effect.flags?.dnd5e?.enchantmentProfile;
      return effect.type==="enchantment" && profile===binding.profileId &&
        ((origin?.activity ?? effect.origin ?? effect.flags?.core?.originText)===activity.uuid
          || effect.matchesOrigin?.(activity.uuid)===true);
    }) ?? null;
  }

  static missingBinding(actor,invocation) {
    const type=this.#identifier(invocation);
    const instance=invocation.flags?.[MODULE_ID]?.invocationInstance;
    if (!bindings.has(type) || !instance?.targetCantripItemId || !this.enabled()) return null;
    const target=this.#targetCantrip(actor,instance);
    const activity=this.#enchantActivity(invocation);
    const profileId=activity?.availableEnchantments?.[0]?._id ?? this.#activityEffectRefs(activity)[0]?._id;
    if (!target || !targetRules(target).includes(type) || !activity?.applyEnchantment || !profileId) return null;
    const binding={type,invocationItemId:invocation.id,invocationInstanceId:instance.instanceId,targetItemId:target.id,
      activityId:activity.id,profileId};
    if (this.#findOwnedEffect(target,binding,activity)) return null;
    // Stale draft origins belong to reference repair, not another enchantment.
    if (this.#effects(target).some(e=>e.system?.origin?.profile===profileId)) return null;
    return target;
  }

  static #effectBinding(effect) {
    return effect?.getFlag?.(MODULE_ID, BINDING_FLAG)
      ?? effect?.flags?.[MODULE_ID]?.[BINDING_FLAG]
      ?? null;
  }

  static #bindingKey(binding) {
    if (!binding) return "";
    return [binding.type, binding.invocationItemId, binding.invocationInstanceId, binding.targetItemId,
      binding.activityId, binding.profileId].map(value => String(value ?? "")).join("|");
  }

  static #identifier(item) {
    return String(item?.system?.identifier ?? "").trim().toLowerCase();
  }

  static #classIdentifier(item) {
    return String(item?.flags?.[MODULE_ID]?.classSpellAccess?.classIdentifier
      ?? item?.flags?.[MODULE_ID]?.levelUpSpell?.classIdentifier
      ?? item?.getFlag?.(MODULE_ID, "classIdentifier")
      ?? item?.flags?.[MODULE_ID]?.classIdentifier
      ?? String(item?.system?.sourceItem ?? "").replace(/^class:/, "")
      ?? "").toLowerCase();
  }

  static #items(actor) {
    if (!actor?.items) return [];
    if (Array.isArray(actor.items)) return actor.items;
    if (Array.isArray(actor.items.contents)) return actor.items.contents;
    return [...actor.items];
  }

  static #activities(item) {
    const activities = item?.system?.activities;
    if (!activities) return [];
    if (Array.isArray(activities)) return activities;
    if (Array.isArray(activities.contents)) return activities.contents;
    if (typeof activities.values === "function") return [...activities.values()];
    return Object.values(activities);
  }

  static #activityEffectRefs(activity) {
    const effects = activity?.effects;
    if (!effects) return [];
    if (Array.isArray(effects)) return effects;
    if (Array.isArray(effects.contents)) return effects.contents;
    if (typeof effects.values === "function") return [...effects.values()];
    return Object.values(effects);
  }

  static #effects(item) {
    const effects = item?.effects;
    if (!effects) return [];
    if (Array.isArray(effects)) return effects;
    if (Array.isArray(effects.contents)) return effects.contents;
    return [...effects];
  }

  static #isExplicitlyReconciledMutation(options) {
    return Boolean(
      options?.characterBuilderFix
      || options?.characterBuilderRulesAssistance
      || options?.characterBuilderLevelUp
      || options?.characterBuilderLevelUpRollback
      || options?.characterBuilder
      || options?.characterBuilderActorReferenceRebinding
      || options?.characterBuilderNativeFeatureCompatibility
    );
  }

  static #canReact(actor, userId) {
    if (userId && userId !== game.user?.id) return false;
    if (actor.getFlag?.(MODULE_ID, "isDraft") || actor.getFlag?.(MODULE_ID, "isLevelUpDraft")) {
      return Boolean(actor.isOwner);
    }
    const activeGM = game.users?.activeGM;
    if (activeGM) return activeGM.id === game.user?.id;
    return Boolean(game.user?.isGM || actor.isOwner);
  }
}
