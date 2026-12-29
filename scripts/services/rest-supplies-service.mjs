import { lockedError } from "../utils/errors.mjs";
import { DASCompatibilityService } from "./das-compatibility-service.mjs";
import { MODULE_ID } from "../constants.mjs";
import { RestSessionService } from "./rest-session-service.mjs";
import { SurvivalManagementService } from "./survival-management-service.mjs";
import { t } from "../utils/i18n.mjs";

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
      return t("CB.RestSupplies.ThisActivityRequiresASpellSlot");
    if (activity.getLinkedActivity?.()) return t("CB.RestSupplies.ThisActivityHasALinkedResource");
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
          if (!roll.isDeterministic) return t("CB.RestSupplies.ConsumptionCostRequiresARollUse");
          cost = Number(roll.evaluateSync().total);
        } else {
          // Only a literal finite cost is safe without the native resolver.
          const value = String(target.value ?? "").trim();
          if (!/^[+-]?\d+(?:\.\d+)?$/.test(value)) return t("CB.RestSupplies.NativeConsumptionCostIsUnavailable");
          cost = Number(value);
        }
      } catch {
        return t("CB.RestSupplies.NativeConsumptionCostCouldNotBe");
      }
      if (!Number.isFinite(cost)) return t("CB.RestSupplies.NativeConsumptionCostIsUnavailable");
      if (cost === 0) continue;
      if (target.type !== "itemUses" || (target.target && target.target !== item.id))
        return t("CB.RestSupplies.ThisActivityConsumesAResourceOther");
      if (cost < 0) return t("CB.RestSupplies.ThisActivityRestoresItemUsesInstead");
      servingCost += cost;
      servingTargets++;
    }
    return servingCost === 1 && servingTargets === 1 ? "" : t("CB.RestSupplies.ThisActivityMustConsumeExactlyOne");
  }
  static activityReason(item, activity) {
    if (!["utility", "heal"].includes(activity.type)) return t("CB.RestSupplies.ThisActivityTypeRequiresManualUse");
    if (activity.canUse === false || typeof activity.use !== "function") return t("CB.RestSupplies.NativeActivityIsCurrentlyUnavailable");
    if (activity.target?.template?.type || (activity.target?.affects?.type && activity.target.affects.type !== "self"))
      return t("CB.RestSupplies.ThisActivityRequiresATargetOther");
    if (activity.requiresConcentration ?? activity.duration?.concentration) return t("CB.RestSupplies.ThisActivityRequiresConcentration");
    const reason = this.consumptionReason(item, activity);
    if (reason) return reason;
    if (activity.type === "heal" && (typeof activity.rollDamage !== "function" || !activity.healing?.formula))
      return t("CB.RestSupplies.NativeHealingRollIsUnavailable");
    if (activity.type === "utility" && activity.roll?.formula && typeof activity.rollFormula !== "function")
      return t("CB.RestSupplies.NativeUtilityRollIsUnavailable");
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
    if(!capacity) reason=t("CB.RestSupplies.NoRemainingNativeServings");
    else if(activities.length>1) reason=t("CB.RestSupplies.MultipleUsableActivitiesChooseTheAppropriate");
    else if(!activities.length && !this.plainServing(item)) {
      const candidates=Array.from(item.system?.activities ?? []);
      const details=[...new Set(candidates.map(a=>this.activityReason(item,a)).filter(Boolean))];
      reason=details.join("; ") || t("CB.RestSupplies.NoNativeConsumptionActivityOrSupported");
    }
    else if(activities.length===1) {
      const activity=activities[0], referenced=Array.from(activity.applicableEffects ?? []);
      for(const effect of Array.from(item.effects ?? [])) {
        if(effect.transfer) continue;
        if(this.blueprint(effect)) {
          if(!this.runtimeOwns(item,activity,effect)) reason=t("CB.RestSupplies.ThisFoodBenefitRequiresItsActive");
        } else if(!referenced.some(p=>p._id===effect.id || p.uuid===effect.uuid)) reason=t("CB.RestSupplies.AnEffectIsNotLinkedTo");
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
      const benefit=[activity?.type==="heal"?t("CB.RestSupplies.HealingBenefit",{formula:activity.healing?.formula ?? t("CB.RestSupplies.NativeRoll")}):"",...Array.from(item.effects??[]).map(e=>e.name),runtime?.config?.durationValue?`${runtime.config.durationValue} ${runtime.config.durationMode}`:""].filter(Boolean).join(" · ");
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
      if(!info?.selectable || count>info.capacity) throw new Error(t("CB.RestSupplies.ReviewFoodDrinks", { itemName: item?.name??t("CB.RestSupplies.ASelectedSupply"), reason: info?.reason||t("CB.RestSupplies.InsufficientServingsOrNoLongerAvailable") }));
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
    if(effects.some(e=>!e)) throw new Error(t("CB.RestSupplies.FoodBuffSourceIsUnavailable"));
    // Item Creator owns its blueprint effects. Never copy them manually.
    const native=effects.filter(e=>!this.runtimeOwns(item,activity,e));
    if(native.length && typeof document.createElement("effect-application")._applyEffectToActor!=="function") throw new Error(t("CB.RestSupplies.NativeFoodEffectApplicationIsUnavailable"));
    return native;
  }
  static async prepare(actor,session) {
    const {supplied,rows}=this.validate(actor,session);
    for(const row of rows) if(row.activityId) { const item=actor.items.get(row.id); await this.effects(item,item.system.activities.get(row.activityId)); }
    session=await RestSessionService.update(actor,{supplyPlan:rows},session.id);
    return SurvivalManagementService.prepare(actor,session,supplied);
  }
  static async apply(actor,session) {
    if(!session.survivalPlan || session.suppliesApplied) return session;
    for(const row of session.supplyPlan??[]) {
      const key=row.journalKey??row.id;
      const existing=session.supplyJournal?.[key];
      if(existing?.phase==="complete") continue;
      if(existing) throw lockedError(t("CB.RestSupplies.FoodConsumptionIsSafetyLockedAfter"));
      const item=actor.items.get(row.id), info=this.inspect(item), activity=row.activityId?item?.system.activities.get(row.activityId):null;
      if(!info?.selectable || (row.activityId?activity!==info.activity:!this.plainServing(item))) throw new Error(t("CB.RestSupplies.AConfirmedSupplyIsNoLonger"));
      const before=info.capacity, quantity=Number(item.system.quantity), effects=await this.effects(item,activity);
      session=await RestSessionService.update(actor,{supplyJournal:{[key]:{phase:"using",before}}});
      if(!activity) {
        await actor.performBulkUpdate(quantity===1?{delete:[item.id]}:{item:[{_id:item.id,"system.quantity":quantity-1,"system.uses.spent":0}]});
        const after=this.capacity(actor.items.get(row.id));
        if(after!==before-1) throw lockedError(t("CB.RestSupplies.PlainFoodConsumptionWasNotConfirmed"));
        session=await RestSessionService.update(actor,{supplyJournal:{[key]:{phase:"complete",before,after}}}); continue;
      }
      // Preserve native postUseActivity hooks (including Item Creator). DAS's
      // supported native-only flag prevents duplicate healing/effect application.
      const nativeOnly = DASCompatibilityService.nativeOnlyUseOptions();
      const useMessage = {system:{targets:[]}};
      if (Object.keys(nativeOnly).length) useMessage.flags = nativeOnly;
      const used=await activity.use({subsequentActions:false,scaling:0,...nativeOnly},{configure:false}, {data:useMessage});
      const after=this.capacity(actor.items.get(row.id));
      if(!used || after!==before-1) throw lockedError(t("CB.RestSupplies.FoodUseWasNotConfirmedExactly"));
      const rollActivity=used.message?.getAssociatedActivity?.({scaled:true})??activity;
      const rollMessage={data:{system:{targets:[],origin:used.message?.id}}};
      if (Object.keys(nativeOnly).length) rollMessage.data.flags = nativeOnly;
      if(activity.type==="heal") {
        const rolls=await rollActivity.rollDamage({}, {configure:false},rollMessage);
        if(!rolls?.length) throw new Error(t("CB.RestSupplies.NativeFoodHealingRollWasNot"));
        const damages=rolls.map(r=>({value:-Math.max(0,Number(r.total)),type:r.options?.type??"healing",properties:new Set(r.options?.properties??[])}));
        if(damages.some(d=>!Number.isFinite(d.value)||!(d.type in CONFIG.DND5E.healingTypes))) throw new Error(t("CB.RestSupplies.UnexpectedFoodHealingResultGMReview"));
        await actor.applyDamage(damages,{isDelta:true,only:"healing",originatingMessage:used.message});
      } else if(activity.roll?.formula) {
        if(!await rollActivity.rollFormula({}, {configure:false},rollMessage)) throw new Error(t("CB.RestSupplies.FoodUtilityRollWasNotConfirmed"));
      }
      if(effects.length) {
        if(!used.message) throw new Error(t("CB.RestSupplies.NativeFoodUseDidNotProduce"));
        const tray=document.createElement("effect-application"); tray.chatMessage=used.message;
        for(const effect of effects) {
          const already=Array.from(actor.effects).some(e=>e.system?.origin?.message===used.message.uuid && (e._stats?.duplicateSource===effect.uuid || e._stats?.compendiumSource===effect.uuid));
          if(!already && !await tray._applyEffectToActor(effect,actor)) throw new Error(t("CB.RestSupplies.NativeFoodBuffApplicationWasNot"));
        }
      }
      session=await RestSessionService.update(actor,{supplyJournal:{[key]:{phase:"complete",before,after}}});
    }
    return RestSessionService.update(actor,{suppliesApplied:true});
  }
}
