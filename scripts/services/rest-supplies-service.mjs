import { DASCompatibilityService } from "./das-compatibility-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { RestSessionService } from "./rest-session-service.mjs";
import { SurvivalManagementService } from "./survival-management-service.mjs";

/** Inventory recognition, satisfaction and native use are independent. */
export class RestSuppliesService {
  static classify(item) {
    if (item?.type !== "consumable" || item.system?.type?.value !== "food") return null;
    const props = new Set(item.system.properties ?? []);
    const nutrition = props.has("nutritious"), hydration = props.has("hydrating");
    if (nutrition || hydration) return {nutrition, hydration};
    const id = item.system.identifier;
    if (id === "rations") return {nutrition:true,hydration:false};
    if (["water-pint","water-fresh-pint"].includes(id)) return {nutrition:false,hydration:true};
    return {nutrition:false,hydration:false};
  }
  static confirmationFingerprint(session) {
    const plan=session.survivalPlan;
    return JSON.stringify({session:session.id,day:plan.day,settings:plan.settings,supplied:plan.supplied,rows:session.supplyPlan,gain:plan.projectedGain});
  }
  static needsConfirmation(session,accepted) { return !session.survivalPlan.allSatisfied && accepted!==this.confirmationFingerprint(session); }
  static separate() { return game.settings.get(MODULE_ID,"settings")?.requireSeparateSurvivalServings === true; }
  static counts(ids = []) {
    const counts = new Map();
    for (const id of ids) counts.set(id,(counts.get(id) ?? 0)+1);
    return counts;
  }
  static satisfaction(grant, servings, separate = false, settings = SurvivalManagementService.settings()) {
    const supplied = {nutrition:grant?.foodProvided===true, hydration:grant?.drinksProvided===true};
    // Single-purpose servings first; dual servings cover any remaining need.
    for (const row of servings) {
      if (row.nutrition && !row.hydration) supplied.nutrition = true;
      if (row.hydration && !row.nutrition) supplied.hydration = true;
    }
    for (const row of servings) {
      if (!(row.nutrition && row.hydration)) continue;
      if (!separate) { supplied.nutrition = supplied.hydration = true; continue; }
      if (settings.nutrition.enabled && !supplied.nutrition) supplied.nutrition = true;
      else if (settings.hydration.enabled && !supplied.hydration) supplied.hydration = true;
    }
    return supplied;
  }
  static capacity(item) {
    if (!item) return 0;
    const q=Number(item.system?.quantity), max=Number(item.system?.uses?.max), spent=Number(item.system?.uses?.spent ?? 0);
    if (![q,max,spent].every(Number.isSafeInteger) || q<1 || max<1 || spent<0 || spent>max) return 0;
    const n=(item.system.uses.autoDestroy ? q*max : max)-spent;
    return Number.isSafeInteger(n) ? Math.max(0,n):0;
  }
  /** Match the native activity's effective cost, not raw serialized defaults.
   * Keeper performs one unambiguous, non-interactive self-use per serving.
   * Other resource costs or effects that require a target choice must not be
   * silently redirected or skipped in this automatic post-rest pipeline.
   */
  static consumptionReason(item, activity) {
    if (activity.requiresSpellSlot && activity.consumption?.spellSlot !== false)
      return "This activity requires a Spell Slot";
    if (activity.getLinkedActivity?.()) return "This activity has a linked resource or action; use it manually";
    const targets = Array.from(activity.consumption?.targets ?? []);
    let servingCost = 0, servingTargets = 0;
    for (const target of targets) {
      if (target.combatOnly && !item.actor?.inCombat) continue;
      let cost;
      try {
        // D&D5e resolves formulas and scaling using the activity's roll data.
        // Do not roll random resource costs while browsing an inventory.
        const roll = target.resolveCost?.({config:{scaling:0}, evaluate:false});
        if (roll) {
          if (!roll.isDeterministic) return "Consumption cost requires a roll; use this item manually";
          cost = Number(roll.evaluateSync().total);
        } else {
          // Only a literal finite cost is safe without the native resolver.
          const value = String(target.value ?? "").trim();
          if (!/^[+-]?\d+(?:\.\d+)?$/.test(value)) return "Native consumption cost is unavailable";
          cost = Number(value);
        }
      } catch {
        return "Native consumption cost could not be resolved";
      }
      if (!Number.isFinite(cost)) return "Native consumption cost is unavailable";
      if (cost === 0) continue;
      if (target.type !== "itemUses" || (target.target && target.target !== item.id))
        return "This activity consumes a resource other than its own item uses";
      if (cost < 0) return "This activity restores item uses instead of consuming a serving";
      servingCost += cost;
      servingTargets++;
    }
    return servingCost === 1 && servingTargets === 1 ? "" : "This activity must consume exactly one serving";
  }
  static activityReason(item, activity) {
    if (!["utility", "heal"].includes(activity.type)) return "This activity type requires manual use";
    if (activity.canUse === false || typeof activity.use !== "function") return "Native activity is currently unavailable";
    if (activity.target?.template?.type || (activity.target?.affects?.type && activity.target.affects.type !== "self"))
      return "This activity requires a target other than self";
    if (activity.requiresConcentration ?? activity.duration?.concentration) return "This activity requires concentration";
    const reason = this.consumptionReason(item, activity);
    if (reason) return reason;
    if (activity.type === "heal" && (typeof activity.rollDamage !== "function" || !activity.healing?.formula))
      return "Native healing roll is unavailable";
    if (activity.type === "utility" && activity.roll?.formula && typeof activity.rollFormula !== "function")
      return "Native utility roll is unavailable";
    return "";
  }
  static activities(item) {
    return Array.from(item.system?.activities ?? []).filter(a => !this.activityReason(item, a));
  }
  static plainServing(item) {
    return this.classify(item) != null && Array.from(item.system?.activities ?? []).length === 0
      && Array.from(item.effects ?? []).length === 0 && item.system?.uses?.autoDestroy === true
      && Number(item.system.uses.max) === 1 && Number(item.system.uses.spent ?? 0) === 0;
  }
  static blueprint(effect) {
    return effect.getFlag?.("dnd5e-item-creator","consumableBlueprint") === true
      || effect.flags?.["dnd5e-item-creator"]?.consumableBlueprint === true;
  }
  static runtimeOwns(item,activity,effect) {
    return this.blueprint(effect) && game.modules.get("dnd5e-item-creator")?.active === true
      && (activity.getFlag?.("dnd5e-item-creator","consumableUse") === true || activity.flags?.["dnd5e-item-creator"]?.consumableUse === true)
      && Boolean(item.getFlag?.("dnd5e-item-creator","runtime")?.consumable?.key ?? item.flags?.["dnd5e-item-creator"]?.runtime?.consumable?.key);
  }
  static inspect(item) {
    const kind=this.classify(item);
    if(!kind || item.isHidden || item.system?.identified===false || Number(item.system.quantity)<1) return null;
    const activities=this.activities(item), capacity=this.capacity(item);
    let reason="";
    if(!capacity) reason="No remaining native servings";
    else if(activities.length>1) reason="Multiple usable activities; choose the appropriate activity manually";
    else if(!activities.length && !this.plainServing(item)) {
      const candidates=Array.from(item.system?.activities ?? []);
      const details=[...new Set(candidates.map(a=>this.activityReason(item,a)).filter(Boolean))];
      reason=details.join("; ") || "No native consumption activity or supported plain serving";
    }
    else if(activities.length===1) {
      const activity=activities[0], referenced=Array.from(activity.applicableEffects ?? []);
      for(const effect of Array.from(item.effects ?? [])) {
        if(effect.transfer) continue;
        if(this.blueprint(effect)) {
          if(!this.runtimeOwns(item,activity,effect)) reason="This food benefit requires its active Item Creator runtime";
        } else if(!referenced.some(p=>p._id===effect.id || p.uuid===effect.uuid)) reason="An effect is not linked to the native activity";
      }
    }
    return {kind,capacity,activity:activities[0]??null,selectable:!reason,reason};
  }
  static inventory(actor,session) {
    const counts=this.counts(session?.supplySelection?.ids ?? []);
    return Array.from(actor.items ?? []).flatMap(item=>{
      const info=this.inspect(item); if(!info) return [];
      const {kind,capacity,activity,selectable,reason}=info;
      const selectedCount=counts.get(item.id)??0;
      const runtime=item.getFlag?.("dnd5e-item-creator","runtime")?.consumable ?? item.flags?.["dnd5e-item-creator"]?.runtime?.consumable;
      const benefit=[activity?.type==="heal"?`Healing: ${activity.healing?.formula ?? "native roll"}`:"",...Array.from(item.effects??[]).map(e=>e.name),runtime?.config?.durationValue?`${runtime.config.durationValue} ${runtime.config.durationMode}`:""].filter(Boolean).join(" · ");
      return [{id:item.id,name:item.name,img:item.img,quantity:item.system.quantity,capacity,...kind,unclassified:!kind.nutrition&&!kind.hydration,selectable,selected:selectedCount>0,selectedCount,reason,benefit}];
    }).sort((a,b)=>a.name.localeCompare(b.name));
  }
  static preview(actor,session,ids=session?.supplySelection?.ids??[]) {
    const rows=this.inventory(actor,{supplySelection:{ids}});
    const servings=rows.flatMap(r=>r.selectable?Array.from({length:Math.min(r.capacity,r.selectedCount)},()=>r):[]);
    return this.satisfaction(session?.grant,servings,this.separate());
  }
  static validate(actor,session) {
    const ids=session.supplySelection?.ids ?? [], counts=this.counts(ids), rows=[], servings=[];
    for(const [id,count] of counts) {
      const item=actor.items.get(id), info=this.inspect(item);
      if(!info?.selectable || count>info.capacity) throw new Error(`${item?.name??"A selected supply"}: ${info?.reason||"insufficient servings or no longer available"}. Review Food & Drinks.`);
    }
    // Preserve selection order (important for the item's own stacking rules).
    const seen=new Map();
    for(const id of ids) {
      const info=this.inspect(actor.items.get(id)), index=seen.get(id)??0; seen.set(id,index+1);
      rows.push({id,activityId:info.activity?.id??null,journalKey:index===0?id:`${id}:${index}`}); servings.push(info.kind);
    }
    return {supplied:this.satisfaction(session.grant,servings,this.separate()),rows};
  }
  static async effects(item,activity) {
    const profiles=Array.from(activity?.applicableEffects ?? []);
    const effects=await Promise.all(profiles.map(p=>p.getEffect()));
    if(effects.some(e=>!e)) throw new Error("Food buff source is unavailable.");
    // Item Creator owns its blueprint effects. Never copy them manually.
    const native=effects.filter(e=>!this.runtimeOwns(item,activity,e));
    if(native.length && typeof document.createElement("effect-application")._applyEffectToActor!=="function") throw new Error("Native food effect application is unavailable.");
    return native;
  }
  static async prepare(actor,session) {
    const {supplied,rows}=this.validate(actor,session);
    for(const row of rows) if(row.activityId) { const item=actor.items.get(row.id); await this.effects(item,item.system.activities.get(row.activityId)); }
    session=await RestSessionService.update(actor,{supplyPlan:rows},session.id);
    return SurvivalManagementService.prepare(actor,session,supplied);
  }
  static #raisesMaximum(effect) {
    const changes = effect.system?.changes ?? effect.changes ?? [];
    const rows = typeof changes.values === "function" ? Array.from(changes.values()) : Object.values(changes);
    return rows.some(change =>
      change.key === "system.attributes.hp.bonuses.overall" && Number(change.value) > 0);
  }

  static #mealSnapshot(actor, item, activity, session) {
    if (session.restType !== "long" || activity.type !== "utility") return null;
    const hp = actor.system.attributes?.hp;
    const max = Number(hp?.effectiveMax ?? hp?.max);
    if (!(max > 0) || hp?.value !== max) return null;
    const managed = Array.from(item.effects ?? []).some(effect =>
      this.runtimeOwns(item, activity, effect) && this.#raisesMaximum(effect));
    if (!managed) return null;
    return { max, uuid: item.uuid, existing: new Set(Array.from(actor.effects, effect => effect.id)) };
  }

  static async #syncMealHP(actor, snapshot) {
    if (!snapshot) return;
    // Item Creator creates its own effect asynchronously in postUseActivity.
    // Match the actual new effect, even when the last serving is gone. Never
    // replay the activity or recreate the effect on timeout or recovery.
    const deadline = Date.now() + 3000;
    do {
      const applied = Array.from(actor.effects).some(effect => {
        const flags = effect.flags?.["dnd5e-item-creator"];
        return !snapshot.existing.has(effect.id) && !effect.disabled && !effect.isSuppressed
          && flags?.consumableApplied && flags.consumableSourceItemUuid === snapshot.uuid
          && this.#raisesMaximum(effect);
      });
      if (applied) {
        const hp = actor.system.attributes.hp;
        const max = Number(hp.effectiveMax ?? hp.max);
        // The native rest already filled HP. Only close the new gap if
        // current HP is unchanged. Respect damage and other HP updates.
        if (Number.isFinite(max) && max > snapshot.max && hp.value === snapshot.max) {
          await actor.update({ "system.attributes.hp.value": max }, { characterBuilderRuntimeManagement: true });
        }
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 50));
    } while (Date.now() < deadline);
    console.warn(MODULE_ID, "Could not confirm the meal HP effect. Check current HP.", snapshot.uuid);
    globalThis.ui?.notifications?.warn("Meal consumed. Check current HP because the maximum HP effect could not be confirmed in time.");
  }

  static async apply(actor,session) {
    if(!session.survivalPlan || session.suppliesApplied) return session;
    for(const row of session.supplyPlan??[]) {
      const key=row.journalKey??row.id;
      const existing=session.supplyJournal?.[key];
      if(existing?.phase==="complete") continue;
      if(existing) throw new Error("Food consumption is safety-locked after an interrupted native use. The GM must inspect the inventory and effects before resolving this session.");
      const item=actor.items.get(row.id), info=this.inspect(item), activity=row.activityId?item?.system.activities.get(row.activityId):null;
      if(!info?.selectable || (row.activityId?activity!==info.activity:!this.plainServing(item))) throw new Error("A confirmed supply is no longer available after the rest. Ask the GM to resolve the session.");
      const before=info.capacity, quantity=Number(item.system.quantity), effects=await this.effects(item,activity);
      session=await RestSessionService.update(actor,{supplyJournal:{[key]:{phase:"using",before}}});
      if(!activity) {
        await actor.performBulkUpdate(quantity===1?{delete:[item.id]}:{item:[{_id:item.id,"system.quantity":quantity-1,"system.uses.spent":0}]});
        const after=this.capacity(actor.items.get(row.id));
        if(after!==before-1) throw new Error("Plain food consumption was not confirmed. Session safety-locked.");
        session=await RestSessionService.update(actor,{supplyJournal:{[key]:{phase:"complete",before,after}}}); continue;
      }
      // Preserve native postUseActivity hooks (including Item Creator). DAS's
      // supported native-only flag prevents duplicate healing/effect application.
      const nativeOnly = DASCompatibilityService.nativeOnlyUseOptions();
      const useMessage = {system:{targets:[]}};
      if (Object.keys(nativeOnly).length) useMessage.flags = nativeOnly;
      const mealHP = this.#mealSnapshot(actor, item, activity, session);
      const used=await activity.use({subsequentActions:false,scaling:0,...nativeOnly},{configure:false}, {data:useMessage});
      const after=this.capacity(actor.items.get(row.id));
      if(!used || after!==before-1) throw new Error("Food use was not confirmed exactly once. Session safety-locked for GM review.");
      await this.#syncMealHP(actor, mealHP);
      const rollActivity=used.message?.getAssociatedActivity?.({scaled:true})??activity;
      const rollMessage={data:{system:{targets:[],origin:used.message?.id}}};
      if (Object.keys(nativeOnly).length) rollMessage.data.flags = nativeOnly;
      if(activity.type==="heal") {
        const rolls=await rollActivity.rollDamage({}, {configure:false},rollMessage);
        if(!rolls?.length) throw new Error("Native food healing roll was not confirmed.");
        const damages=rolls.map(r=>({value:-Math.max(0,Number(r.total)),type:r.options?.type??"healing",properties:new Set(r.options?.properties??[])}));
        if(damages.some(d=>!Number.isFinite(d.value)||!(d.type in CONFIG.DND5E.healingTypes))) throw new Error("Unexpected food healing result; GM review required.");
        await actor.applyDamage(damages,{isDelta:true,only:"healing",originatingMessage:used.message});
      } else if(activity.roll?.formula) {
        if(!await rollActivity.rollFormula({}, {configure:false},rollMessage)) throw new Error("Food utility roll was not confirmed.");
      }
      if(effects.length) {
        if(!used.message) throw new Error("Native food use did not produce its effect application message.");
        const tray=document.createElement("effect-application"); tray.chatMessage=used.message;
        for(const effect of effects) {
          const already=Array.from(actor.effects).some(e=>e.system?.origin?.message===used.message.uuid && (e._stats?.duplicateSource===effect.uuid || e._stats?.compendiumSource===effect.uuid));
          if(!already && !await tray._applyEffectToActor(effect,actor)) throw new Error("Native food buff application was not confirmed.");
        }
      }
      session=await RestSessionService.update(actor,{supplyJournal:{[key]:{phase:"complete",before,after}}});
    }
    return RestSessionService.update(actor,{suppliesApplied:true});
  }
}
