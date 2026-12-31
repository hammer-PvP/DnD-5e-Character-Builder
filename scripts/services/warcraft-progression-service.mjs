import { advancementError } from "../utils/errors.mjs";
import { PreparedSpellLimitService } from "./prepared-spell-limit-service.mjs";
import { eligibleWarcraftSpell, heroSubclass } from "./warcraft-content-compatibility.mjs";
export { eligibleWarcraftSpell };
import { heroDialog } from "./warcraft-hero-dialog.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { readAdvancementRecords, writeAdvancementRecords } from "../utils/advancement-utils.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { MODULE_ID } from "../constants.mjs";
import { FeatureSpellOwnershipService } from "./feature-spell-ownership-service.mjs";
import { SpellGrantReversalService } from "./spell-grant-reversal-service.mjs";
import { t } from "../utils/i18n.mjs";

const WOW = "dnd-world-warcraft";
export function activeWarcraft() {
  const module = globalThis.game?.modules?.get?.(WOW);
  return module?.active ? module : null;
}

export function sourceOf(item) {
  return item?.flags?.dnd5e?.sourceId || item?._stats?.compendiumSource || item?.uuid || "";
}

function optionsFor(identifier, registry) {
  const options = activeWarcraft()?.config?.heroClasses?.[identifier] ?? [];
  const enabled = !registry || registry.groups?.some(group => group.packageId === WOW
    || group.packCollections?.some(pack => pack.startsWith(WOW + ".")));
  if (!enabled) return [];
  return options.filter(hero => !hero.subclass || !registry || registry.isUuidAllowed(hero.subclass));
}

async function choose(title, buttons) {
  return heroDialog({
    window: { title }, buttons: buttons.map(([action, label]) => ({ action, label, callback: () => action })),
    rejectClose: false
  });
}

async function replaceGrants(data, replacements, replaced = []) {
  const grants = Object.values(data.system.advancement ?? {});
  for (const step of grants) {
    const swaps = replacements?.[step.level];
    if (step.type !== "ItemGrant" || !swaps) continue;
    for (const entry of Object.values(step.configuration.items ?? {})) {
      const original = await SourceResolver.linkedDocument(entry.uuid, data);
      const replacement = swaps[original?.system?.identifier];
      if (!replacement) continue;
      for (const [id, uuid] of Object.entries(step.value?.added ?? {})) {
        if (uuid !== entry.uuid && uuid !== original.uuid) continue;
        replaced.push({ id, origin: data._id + "." + step._id, uuid: original.uuid,
          replacementUuid: replacement });
        delete step.value.added[id];
      }
      entry.uuid = replacement;
    }
  }
}

async function configure(data, variant, replaced = []) {
  for (const step of Object.values(data.system.advancement ?? {})) {
    if (step.type === "Subclass" && variant.subclass) step.configuration.suggested = { fixed: true, uuid: variant.subclass };
  }
  await replaceGrants(data, variant.replacedClassFeatures, replaced);
  data.name = game.i18n.localize(variant.name);
  data.img = variant.img;
  data.flags ??= {};
  data.flags[WOW] = { ...data.flags[WOW], heroClass: variant.identifier };
  return data;
}

export function warcraftChoices(identifier, baseName, registry, { level, current, selected } = {}) {
  const variants = optionsFor(identifier, registry);
  if (!variants.length || ![1, 3].includes(level)) return null;
  if (current && !variants.some(row => row.identifier === current && !row.subclass)) return null;
  const first = level === 1;
  const rows = [{ id: "standard", name: baseName }];
  const ordered = [...variants.filter(hero => !hero.subclass), ...variants.filter(hero => hero.subclass)];
  for (const hero of ordered) {
    if (!first && hero.subclass) continue;
    rows.push({ id: hero.identifier, img: hero.img, name: game.i18n.localize(hero.name) });
  }
  const choice = selected ?? current ?? "standard";
  if (rows.length < 2) return null;
  return { title: first ? t("CB.WarcraftProgression.StartingClass") : t("CB.WarcraftProgression.ClassIdentityAtLevel3"),
    rows: rows.map(row => ({ ...row, checked: row.id === choice })) };
}

/**
 * Compute the effective canonical advancement contracts for an already-built
 * character, without mutating either the source document or the Actor. The
 * Core progression checks must interpret the same WoW replacement map
 * that creation and Level Up use, without replaying retired grants.
 */
export async function effectiveWarcraftAdvancements(actor, owner, sourceDocument, registry) {
  if (!activeWarcraft() || !sourceDocument || !owner) return null;
  const data = sourceDocument.toObject();
  const identifier = owner.type === "class"
    ? owner.system?.identifier
    : (owner.type === "subclass" ? owner.system?.classIdentifier : null);
  if (!identifier) return null;
  let changed = false;
  const cls = owner.type === "class" ? owner : actor.items.find(item => item.type === "class"
    && item.system?.identifier === identifier);
  const selection = cls?.flags?.[WOW]?.heroClass;
  const variant = optionsFor(identifier, registry).find(row => row.identifier === selection);
  const replacements = owner.type === "class" ? variant?.replacedClassFeatures
    : (heroSubclass(variant,sourceOf(owner)) ? variant?.replacedSubclassFeatures : null);
  if (replacements) {
    await replaceGrants(data, replacements);
    changed = true;
  }
  // Roving / Pet Specialization is a source-authorized choice at Ranger 6,
  // not a mandatory missing Roving after the player has selected Pet. Mirror
  // the native local choice configuration only when the WoW eligibility and
  // the real ItemGrant ledger both prove that alternative is in effect.
  if (owner.type === "class" && eligibleBeastMaster(actor, owner, registry)
    && existingPetChoice(owner, actor)) {
    const local = readAdvancementRecords(owner);
    for (const [id, grant] of Object.entries(local)) {
      if (Number(grant.level) !== 6 || grant.type !== "ItemGrant") continue;
      if (!Object.values(grant.configuration?.items ?? {}).some(entry => entry?.uuid === PET_SPECIALIZATION)) continue;
      if (!data.system?.advancement?.[id]) continue;
      data.system.advancement[id].configuration = foundry.utils.deepClone(grant.configuration);
      changed = true;
    }
  }
  return changed ? data.system?.advancement ?? null : null;
}

export async function selectWarcraftClass(data, registry, selection = "standard") {
  if (!selection || selection === "standard" || data.flags?.[WOW]?.heroClass) return data;
  const variant = optionsFor(data.system.identifier, registry).find(row => row.identifier === selection);
  if (!variant) throw new Error(t("CB.WarcraftProgression.ThatWarcraftClassIsNoLonger"));
  return configure(data, variant);
}

function otherAcquisition(item) {
  const flags = item.flags?.[MODULE_ID] ?? {};
  return flags.classSpellAccess || flags.alwaysPreparedReconciliation?.normalAcquisition
    || (flags.levelUpSpell && !flags.levelUpSpell.featureItemId);
}

/** Removes the features and everything that they granted. Returns the class spells that stay as ordinary ones. */
export async function retireGrantTree(actor, parentIds) {
  const retired = new Set(parentIds);
  const released = [];
  for (const parentId of retired) {
    for (const item of [...actor.items]) {
      const flags = item.flags?.[MODULE_ID] ?? {};
      const native = item.flags?.dnd5e ?? {};
      const linked = [native.advancementOrigin, native.advancementRoot].some(link => link?.split(".")[0] === parentId)
        || flags.itemGrantInstance?.ownerItemId === parentId;
      const owns = row => (row.ownerItemId ?? row.featureItemId) === parentId;
      const owners = flags.featureSpellOwners ?? [];
      const receipts = flags.mergedItemGrants ?? [];
      if (!linked && !owners.some(owns) && !receipts.some(owns)
        && !(flags.alwaysPreparedReconciliation?.grants ?? []).some(owns)) continue;
      const survivingReceipts = receipts.filter(row => !owns(row));
      const history = flags.alwaysPreparedReconciliation;
      const grants = history?.grants ?? [];
      const retiringGrants = grants.filter(owns);
      const survivingGrants = grants.filter(row => !owns(row));
      const retiringReceipts = receipts.filter(owns);
      const remaining = owners.some(owns) ? await FeatureSpellOwnershipService.removeOwner(item, owns) : owners;
      if (remaining.length || survivingReceipts.length || otherAcquisition(item)) {
        const update = {};
        if (survivingReceipts.length !== receipts.length) {
          update["flags." + MODULE_ID + ".mergedItemGrants"] = survivingReceipts;
        }
        if (retiringGrants.length) {
          if (survivingGrants.length) {
            update["flags." + MODULE_ID + ".alwaysPreparedReconciliation.grants"] = survivingGrants;
          } else {
            update["flags." + MODULE_ID + ".alwaysPreparedReconciliation"] = new foundry.data.operators.ForcedDeletion();
          }
        }
        // The native ItemGrant survivor has no mergedItemGrants receipt. Its
        // reconciliation grants still own free casts, use pools, and Forward
        // Activities; remove those mechanics even though normal spell access
        // protects the underlying spell from deletion.
        Object.assign(update, SpellGrantReversalService.removalUpdate(item, {
          retiring: [...retiringReceipts, ...retiringGrants],
          surviving: [...survivingReceipts, ...survivingGrants],
          reconciliation: history,
          expectedGrantUses: retiringGrants.map(grant => {
            const owner = actor.items.get(grant.ownerItemId);
            const step = owner && readAdvancementRecords(owner)[grant.advancementId];
            return step?.configuration?.spell?.uses;
          }).filter(Boolean)
        }));
        if (linked) {
          const survivor = remaining.find(row => row.ownerItemId && row.advancementId);
          for (const key of ["advancementOrigin", "advancementRoot"]) {
            if (native[key]?.split(".")[0] !== parentId) continue;
            if (survivor) update["flags.dnd5e." + key] = survivor.ownerItemId + "." + survivor.advancementId;
            else update["flags.dnd5e." + key] = new foundry.data.operators.ForcedDeletion();
          }
          if (flags.itemGrantInstance?.ownerItemId === parentId) update["flags." + MODULE_ID + ".itemGrantInstance"] = new foundry.data.operators.ForcedDeletion();
        }
        if (item.type === "spell" && flags.classIdentifier && !remaining.length && !survivingReceipts.length && !survivingGrants.length) {
          // What stays is the spell of the class list, with nothing left that points to the feature.
          update["system.sourceItem"] = "class:" + flags.classIdentifier;
          if (native.advancementRoot) update["flags.dnd5e.advancementRoot"] = new foundry.data.operators.ForcedDeletion();
          if (flags.advancementChoiceBadges) {
            update["flags." + MODULE_ID + ".advancementChoiceBadges"] = flags.advancementChoiceBadges.filter(row => row.sourceItemId !== parentId);
          }
          released.push(item.id);
        }
        if (Object.keys(update).length) await item.update(update);
      } else retired.add(item.id);
    }
  }
  const ids = [...retired].filter(id => actor.items.has(id));
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids, { deleteContents: false });
  return released.filter(id => actor.items.has(id));
}

/**
 * A spell that was prepared before the feature made it Always Prepared returns to that state. The place that it
 * left open may be in use by another spell since then, and the new places of this level belong to the player.
 */
export async function keepWithinPreparedLimit(actor, cls, spellIds) {
  const before = game.actors.get(actor.getFlag(MODULE_ID, "sourceActorId"))?.items.get(cls.id);
  const limit = PreparedSpellLimitService.maxPrepared(before ?? cls);
  if (!limit) return;
  for (const id of spellIds) {
    const prepared = PreparedSpellLimitService.normalPreparedSpells(actor, cls);
    if (prepared.length > limit && prepared.some(spell => spell.id === id)) await actor.items.get(id).update({ "system.prepared": 0 });
  }
}

// An unrestricted Warcraft identity can still return to its base class at level 3.
async function restoreBaseClass(cls, variant) {
  const snapshot = cls.getFlag(MODULE_ID, "sourceSnapshot");
  const sourceUuid = snapshot?.uuid ?? cls.getFlag(MODULE_ID, "rulesSourceUuid") ?? sourceOf(cls);
  const base = await SourceResolver.linkedDocument(sourceUuid, cls);
  if (!base || base.type !== "class" || base.system.identifier !== cls.system.identifier || base === cls || base.parent?.documentName === "Actor") {
    throw new Error(t("CB.WarcraftProgression.TheOriginalClassSourceCouldNot"));
  }
  const update = { name: base.name, img: base.img, ["flags." + WOW + ".heroClass"]: new foundry.data.operators.ForcedDeletion() };
  if (variant.replacedClassFeatures) {
    const replacements = new Map();
    for (const step of Object.values(base.toObject().system.advancement ?? {})) {
      const swaps = variant.replacedClassFeatures[step.level];
      if (!swaps || step.type !== "ItemGrant") continue;
      for (const entry of Object.values(step.configuration.items ?? {})) {
        const source = await SourceResolver.linkedDocument(entry.uuid, base);
        if (swaps[source?.system?.identifier]) replacements.set(swaps[source.system.identifier], source.uuid);
      }
    }
    for (const [path, records] of [["system.advancement", readAdvancementRecords(cls)],
      ["flags." + MODULE_ID + ".rulesOriginalAdvancement", cls.getFlag(MODULE_ID, "rulesOriginalAdvancement")]]) {
      if (!records) continue;
      const copy = foundry.utils.deepClone(records);
      for (const step of Object.values(copy)) {
        for (const entry of Object.values(step.configuration?.items ?? {})) {
          if (!Object.values(variant.replacedClassFeatures[step.level] ?? {}).includes(entry.uuid)) continue;
          if (!replacements.has(entry.uuid)) throw new Error(t("CB.WarcraftProgression.TheOriginalClassFeatureCouldNot"));
          entry.uuid = replacements.get(entry.uuid);
        }
      }
      update[path] = foundry.data.operators.ForcedReplacement.create(copy);
    }
  }
  await cls.update(update);
}

/** An Ebon Blade character from before hero tracking: its player decides once which class features it keeps. */
export function legacyKnight(actor, cls, level, registry) {
  if (!cls || cls.flags?.[WOW]?.heroClass || Number(level) <= 3 || cls.getFlag(MODULE_ID, "reviewedLegacyKnight")) return null;
  const legacy = optionsFor(cls.system.identifier, registry).find(row => row.identifier === "death-knight");
  return legacy && actor.items.some(item => item.type === "subclass" && sourceOf(item) === legacy.subclass) ? legacy : null;
}

/** `legacyChoice` is "standard" or "death-knight". `runManager` runs the native choices of a replaced feature. */
export async function resolveHeroProgression(actor, cls, level, registry, selection, { legacyChoice = null, runManager } = {}) {
  const current = cls.flags?.[WOW]?.heroClass;
  const variants = optionsFor(cls.system.identifier, registry);
  if (!variants.length) return { changed: false };
  if (Number(level) === 3 && selection && selection !== (current ?? "standard")) {
    const previous = variants.find(row => row.identifier === current);
    if (current && (!previous || previous.subclass)) return { changed: false };
    if (selection === "standard" && previous) await restoreBaseClass(cls, previous);
    else {
      const hero = variants.find(row => !row.subclass && row.identifier === selection);
      if (!hero) throw new Error(t("CB.WarcraftProgression.ThatWarcraftClassIdentityIsUnavailable"));
      await applyHero(actor, cls, hero, runManager);
    }
    return { changed: true };
  }
  const legacy = legacyKnight(actor, cls, level, registry);
  if (!legacy) return { changed: false };
  if (!["standard", legacy.identifier].includes(legacyChoice)) throw new Error(t("CB.WarcraftProgression.ChooseTheOathOfTheEbon"));
  if (legacyChoice === "standard") await cls.setFlag(MODULE_ID, "reviewedLegacyKnight", true);
  else await applyHero(actor, cls, legacy, runManager);
  return { changed: true };
}

/**
 * The Warcraft identity that comes with a subclass at class level 3. A subclass
 * that another class identity also uses, such as Draconic Sorcery, leaves the
 * decision to the player; one that belongs to the identity brings it along.
 */
export function nativeHeroChoice(manager, cls, level, registry) {
  if (Number(level) !== 3) return null;
  const variants = optionsFor(cls.system.identifier, registry).filter(row => row.subclass);
  if (!variants.length || variants.some(row => row.identifier === cls.flags?.[WOW]?.heroClass)) return null;
  const step = manager.steps.find(step => step.type === "forward" && step.flow?.advancement?.type === "Subclass"
    && step.flow.advancement.item.id === cls.id && Number(step.flow.level) === 3);
  if (!step) return null;
  const advancementId = step.flow.advancement.id;
  let accepted = null;
  let hook = null;

  function dispose() {
    if (hook !== null) Hooks.off("dnd5e.advancementCreateItemData", hook);
    hook = null;
  }

  return {
    /** The identity that shares this subclass with the base class, or nothing when there is nothing to decide. */
    shared(uuid) {
      return variants.find(row => heroSubclass(row, uuid) && row.replacedSubclassFeatures) ?? null;
    },
    /** Called with the chosen subclass, right before D&D5e creates it on the manager clone. */
    async answer(uuid, identity) {
      dispose();
      const variant = variants.find(row => heroSubclass(row, uuid));
      const shared = Boolean(variant?.replacedSubclassFeatures);
      const apply = Boolean(variant) && (!shared || identity === variant.identifier);
      accepted = { uuid, variant: apply ? variant : null };
      if (!apply || !shared) return;
      const document = await fromUuid(uuid);
      if (!document) throw new Error(t("CB.WarcraftProgression.TheSelectedSubclassCouldNotBe"));
      const data = document.toObject();
      await replaceGrants(data, variant.replacedSubclassFeatures);
      const records = data.system.advancement ?? {};
      const replaced = Object.values(records).some(row => Object.values(row.configuration?.items ?? {})
        .some(item => Object.values(variant.replacedSubclassFeatures[row.level] ?? {}).includes(item.uuid)));
      if (!replaced) throw new Error(t("CB.WarcraftProgression.UnableToIdentifyTheGrantsCheck", { variantName: game.i18n.localize(variant.name), documentName: document.name }));
      hook = Hooks.on("dnd5e.advancementCreateItemData", (advancement, item) => {
        if (advancement?.item?.actor !== manager.clone || advancement.id !== advancementId || item?.type !== "subclass") return;
        dispose();
        item.updateSource({ "system.advancement": foundry.data.operators.ForcedReplacement.create(records) });
      });
    },
    dispose,
    async finish(actor, runManager) {
      dispose();
      const owner = actor.items.get(cls.id);
      const receipt = readAdvancementRecords(owner)[advancementId]?.value;
      if (!variants.some(row => heroSubclass(row, receipt?.uuid))) return;
      if (receipt.uuid !== accepted?.uuid) {
        throw new Error(t("CB.WarcraftProgression.TheSubclassChangedDuringProgressionChoose"));
      }
      if (accepted.variant) await applyHero(actor, owner, accepted.variant, runManager);
    }
  };
}

/**
 * A source variant can replace an already-acquired feature at class level 3.
 * Where the native Advancements have the same structural IDs and the existing
 * selections are still eligible, keep the original embedded Item ID and its
 * dependent choices. Otherwise retire that source tree and run the replacement
 * feat through D&D5e's native AdvancementManager, including past-level grants.
 */
export function canTransplantHeroFeature(previous, replacement) {
  if (!previous || !replacement || previous.type !== replacement.type) return false;
  if (previous.type !== "feat") return false;
  // An Active Effect belongs to its source feature, not to a compatible
  // Advancement record. Recreate the target natively so source-specific
  // effects (including creature type changes) are never lost or inherited.
  const previousEffects = previous.toObject?.().effects ?? previous.effects ?? [];
  const replacementEffects = replacement.toObject?.().effects ?? replacement.effects ?? [];
  if (Object.values(previousEffects).length || Object.values(replacementEffects).length) return false;
  const oldAdvancements = readAdvancementRecords(previous);
  const newAdvancements = replacement.toObject().system?.advancement ?? {};
  if (Object.keys(oldAdvancements).length !== Object.keys(newAdvancements).length) return false;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const values = rows => Array.isArray(rows) ? rows : Object.values(rows ?? {});
  const matching = (token, pattern) => {
    if (token === pattern) return true;
    if (!String(pattern).includes("*")) return false;
    const re = new RegExp(`^${String(pattern).split("*").map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
    return re.test(token);
  };
  for (const [id, next] of Object.entries(newAdvancements)) {
    const old = oldAdvancements[id];
    if (!old || old.type !== next.type) return false;
    if (old.type === "Trait") {
      const chosen = values(old.value?.chosen).map(String);
      const pools = values(next.configuration?.choices).flatMap(choice => values(choice?.pool)).map(String);
      const count = values(next.configuration?.choices).reduce((n, row) => n + Math.max(0, Number(row?.count ?? 0)), 0);
      if (chosen.length !== count || chosen.some(token => !pools.some(pool => matching(token, pool)))) return false;
    } else if (old.type === "ItemChoice") {
      const before = old.configuration?.restriction ?? {};
      const after = next.configuration?.restriction ?? {};
      if (!same(before, after)) return false;
      const selected = Object.keys(old.value?.added ?? {});
      const count = Object.values(next.configuration?.choices ?? {}).reduce((n, row) => n + Math.max(0, Number(row?.count ?? 0)), 0);
      if (selected.length !== count || !selected.every(itemId => previous.parent?.items?.has(itemId))) return false;
      // Retain specific pool entries only when the new source still offers them.
      const oldPool = values(old.configuration?.pool).map(row => typeof row === "string" ? row : row?.uuid).filter(Boolean);
      const newPool = values(next.configuration?.pool).map(row => typeof row === "string" ? row : row?.uuid).filter(Boolean);
      if (oldPool.some(uuid => !newPool.some(candidate => candidate === uuid
        || candidate.split(".").at(-1) === uuid.split(".").at(-1)))) return false;
    } else if (old.type === "ItemGrant") {
      // Nested grants can be different even with the same advancement ID.
      // Run their native flow rather than copying a stale linked subtree.
      if (!same(old.configuration?.items ?? [], next.configuration?.items ?? [])) return false;
    } else if (!same(old.configuration ?? {}, next.configuration ?? {})) return false;
  }
  return true;
}

async function transplantHeroFeature(previous, replacement, replacementUuid) {
  const source = replacement.toObject();
  const previousAdvancements = readAdvancementRecords(previous);
  const advancements = source.system?.advancement ?? {};
  for (const [id, record] of Object.entries(advancements)) {
    if (previousAdvancements[id]) record.value = foundry.utils.deepClone(previousAdvancements[id].value);
  }
  // Preserve the embedded ID and native child ownership. Replace only fields
  // actually authored by this source; do not discard independent CB flags.
  const newEffects = source.effects ?? [];
  const oldEffects = previous.toObject().effects ?? [];
  if (newEffects.length || oldEffects.length) {
    throw new Error(t("CB.WarcraftProgression.CannotSafelyTransplantTheEffectsOf", { previousName: previous.name }));
  }
  const update = {
    name: source.name,
    img: source.img,
    // The embedded provenance flag is the writable D&D5e contract. _stats is
    // core-managed metadata and must not be mutated directly.
    "flags.dnd5e.sourceId": replacementUuid,
    // ForcedReplacement must be the direct value of a dotted update path;
    // nesting it inside a broad system update can silently merge old keyed
    // Advancements and Activities back into the resulting feature.
    "system.advancement": foundry.data.operators.ForcedReplacement.create(advancements),
    "system.activities": foundry.data.operators.ForcedReplacement.create(source.system?.activities ?? {})
  };
  for (const [key, value] of Object.entries(source.system ?? {})) {
    if (key === "advancement" || key === "activities") continue;
    update[`system.${key}`] = foundry.utils.deepClone(value);
  }
  await previous.update(update, { characterBuilderHeroConversion: true });
}

async function createHeroReplacement(actor, cls, row, source, runManager = manager => NativeAdvancementModalGuard.run(manager)) {
  const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
  if (!Manager) throw advancementError(t("CB.WarcraftProgression.DD5eNativeAdvancementManagerIsRequired"));
  const data = source.toObject();
  delete data._id;
  data.flags ??= {};
  data.flags.dnd5e = {
    ...(data.flags.dnd5e ?? {}),
    sourceId: row.replacementUuid,
    advancementOrigin: row.origin,
    advancementRoot: row.origin
  };
  const before = new Set(actor.items.map(item => item.id));
  const manager = Manager.forNewItem(actor, data, {
    automaticApplication: true,
    showVisualizer: false
  });
  const result = await runManager(manager);
  if (!result.completed) throw new Error(t("CB.WarcraftProgression.TheNativeChoicesForWereCancelled", { sourceName: source.name }));
  const created = actor.items.filter(item => !before.has(item.id)
    && sourceOf(item) === row.replacementUuid
    && item.flags?.dnd5e?.advancementOrigin === row.origin);
  if (created.length !== 1) {
    throw advancementError(t("CB.WarcraftProgression.CannotVerifyTheNewFeatureAnd", { sourceName: source.name }));
  }
  return created[0];
}

async function applyHero(actor, cls, variant, runManager) {
  const removed = [];
  const data = await configure(cls.toObject(), variant, removed);
  const replacements = [];
  for (const row of removed) {
    const item = actor.items.get(row.id);
    if (item && !(sourceOf(item) === row.uuid && [item.flags?.dnd5e?.advancementOrigin,
      item.flags?.dnd5e?.advancementRoot].includes(row.origin))) throw new Error(t("CB.WarcraftProgression.CannotVerifyTheClassGrant", { itemName: item.name }));
    if (!item) continue;
    const source = await fromUuid(row.replacementUuid);
    if (!source || source.type !== item.type) throw new Error(t("CB.WarcraftProgression.TheReplacementForWasNotFound", { itemName: item.name }));
    replacements.push({ row, item, source, transplant: canTransplantHeroFeature(item, source) });
  }
  const original = cls.getFlag(MODULE_ID, "rulesOriginalAdvancement");
  const updates = { name: data.name, img: data.img, ["flags." + WOW + ".heroClass"]: variant.identifier,
    ["flags." + MODULE_ID + ".deferredDeathKnight"]: new foundry.data.operators.ForcedDeletion(),
    "system.advancement": foundry.data.operators.ForcedReplacement.create(data.system.advancement) };
  if (original) {
    const base = { ...data, system: { advancement: foundry.utils.deepClone(original) } };
    await configure(base, variant);
    updates["flags." + MODULE_ID + ".rulesOriginalAdvancement"] = foundry.data.operators.ForcedReplacement.create(base.system.advancement);
  }
  await cls.update(updates);

  const retiredIds = [];
  const acquired = [];
  for (const replacement of replacements) {
    if (replacement.transplant) {
      await transplantHeroFeature(replacement.item, replacement.source, replacement.row.replacementUuid);
      acquired.push({ row: replacement.row, id: replacement.item.id });
    } else retiredIds.push(replacement.item.id);
  }
  if (retiredIds.length) await keepWithinPreparedLimit(actor, cls, await retireGrantTree(actor, retiredIds));
  for (const replacement of replacements.filter(row => !row.transplant)) {
    const created = await createHeroReplacement(actor, cls, replacement.row, replacement.source, runManager);
    acquired.push({ row: replacement.row, id: created.id });
  }
  if (acquired.length) {
    // Reconnect each replacement to its *original class ItemGrant*, otherwise
    // future native advances and Validate see a missing choice or old grant.
    const records = readAdvancementRecords(cls);
    for (const { row, id } of acquired) {
      const stepId = row.origin.split(".")[1];
      const step = records[stepId];
      if (!step) throw new Error(t("CB.WarcraftProgression.TheConvertedClassItemGrantNoLonger"));
      step.value ??= {};
      step.value.added ??= {};
      step.value.added[id] = row.replacementUuid;
    }
    await writeAdvancementRecords(cls, records, { characterBuilderHeroConversion: true });
  }
  return "changed";
}

export function restrictedOrdinarySpell(actor, item) {
  if (item?.type !== "spell" || eligibleWarcraftSpell(actor, item)) return false;
  const flags = item.flags?.[MODULE_ID] ?? {};
  const native = item.flags?.dnd5e ?? {};
  return !flags.featureGrantedSpell && !flags.featureSpellOwners?.length && !flags.featureAcquisition
    && !flags.mergedItemGrants?.length && !flags.alwaysPreparedReconciliation?.grants?.length
    && !flags.levelUpSpell?.featureItemId && !flags.levelUpSpell?.subclassItemId
    && !native.advancementOrigin && !native.advancementRoot && !flags.itemGrantInstance;
}

export function invalidListGrant(actor, item) {
  const flags = item.flags?.[MODULE_ID] ?? {};
  const levelUp = flags.levelUpSpell;
  const listOnly = (flags.accessModel === "fullList" && flags.classSpellAccess)
    || (levelUp?.category === "full-list" && levelUp.accessModel === "fullList");
  return Boolean(listOnly && flags.warcraftRetainedSpell !== sourceOf(item) && restrictedOrdinarySpell(actor, item));
}

export async function reviewRestrictedSpell(actor, spell) {
  if (!restrictedOrdinarySpell(actor, spell)) return "unchanged";
  const choice = await choose(t("CB.WarcraftProgression.WarcraftPrerequisite", { spellName: spell.name }),
    [["keep", t("CB.WarcraftProgression.KeepAsAGMGrant")], ["remove", t("CB.WarcraftProgression.RemoveFromRevisedCopy")]]);
  if (!choice) return "cancelled";
  if (!restrictedOrdinarySpell(actor, spell)) return "unchanged";
  if (choice === "keep") await spell.setFlag(MODULE_ID, "warcraftRetainedSpell", sourceOf(spell));
  else await actor.deleteEmbeddedDocuments("Item", [spell.id], { characterBuilderWarcraftSpellCleanup: true });
  return "changed";
}

const PET_SPECIALIZATION = "Compendium.dnd-world-warcraft.classes.Item.wowrngPetSpecial";

function eligibleBeastMaster(actor, cls, registry) {
  if (!activeWarcraft() || cls?.type !== "class" || cls.system.identifier !== "ranger"
    || !registry?.isUuidAllowed(PET_SPECIALIZATION) || !optionsFor("ranger", registry).some(row => row.identifier === "hunter")) return false;
  const hero = cls.flags?.[WOW]?.heroClass;
  return (!hero || hero === "hunter") && actor.items.some(item => item.type === "subclass"
    && item.system.classIdentifier === "ranger" && ["beast", "beast-master"].includes(item.system.identifier));
}

function existingPetChoice(cls, actor) {
  return Object.values(readAdvancementRecords(cls)).some(grant => Number(grant.level) === 6
    && Object.values(grant.configuration?.items ?? {}).some(entry => entry.uuid === PET_SPECIALIZATION)
    && Object.keys(grant.value?.added ?? {}).some(id => ["pet-specialization", "roving"].includes(actor.items.get(id)?.system?.identifier)));
}

export function hunterReview(actor, cls, registry) {
  return eligibleBeastMaster(actor, cls, registry) && Number(cls.system.levels) >= 6
    && !existingPetChoice(cls, actor)
    && !actor.items.some(item => sourceOf(item) === PET_SPECIALIZATION);
}

async function levelSixGrant(cls, records) {
  for (const [id, grant] of Object.entries(records)) {
    if (grant.type !== "ItemGrant" || Number(grant.level) !== 6) continue;
    for (const entry of Object.values(grant.configuration?.items ?? {})) {
      const uuid = typeof entry === "string" ? entry : entry.uuid;
      const source = await SourceResolver.linkedDocument(uuid, cls);
      if (source?.system?.identifier === "roving") return { id, grant, rovingUuid: uuid, source };
    }
  }
  return null;
}

/** The Ranger 6 decision between Roving and Pet Specialization, or nothing when it does not apply or is already made. */
export function hunterDecision(actor, cls, nextLevel, registry) {
  if (nextLevel < 6 || !eligibleBeastMaster(actor, cls, registry) || (nextLevel > 6 && existingPetChoice(cls, actor))) return null;
  const owned = nextLevel > 6 && actor.items.some(item => item.type === "feat" && item.system?.identifier === "roving");
  return { petUuid: PET_SPECIALIZATION, owned };
}

/** What the level 6 grant gives after that decision, or nothing for any other grant. */
export async function hunterGrant(uuids, choice) {
  if (!uuids.includes(PET_SPECIALIZATION)) return null;
  if (!["keep", "pet"].includes(choice)) throw new Error(t("CB.WarcraftProgression.ChooseEitherRovingOrPetSpecialization"));
  const documents = await Promise.all(uuids.map(uuid => fromUuid(uuid)));
  return uuids.filter((uuid, index) => choice === "pet" ? documents[index]?.system?.identifier !== "roving" : uuid !== PET_SPECIALIZATION);
}

export async function prepareHunterChoice(actor, cls, nextLevel, registry, choice) {
  if (!hunterDecision(actor, cls, nextLevel, registry)) return "unchanged";
  if (!["keep", "pet"].includes(choice)) throw new Error(t("CB.WarcraftProgression.ChooseEitherRovingOrPetSpecialization"));
  const records = readAdvancementRecords(cls);
  const slot = await levelSixGrant(cls, records);
  if (!slot) throw advancementError(t("CB.WarcraftProgression.CannotLocateTheLevel6Roving"));
  const { id, grant, rovingUuid, source } = slot;
  const origin = cls.id + "." + id;
  const cfg = grant.configuration;
  cfg.items = Object.values(cfg.items).map(row => typeof row === "string" ? { uuid: row } : row);
  cfg.items.find(entry => entry.uuid === rovingUuid).optional = true;
  cfg.optional = true;
  if (!cfg.items.some(entry => entry.uuid === PET_SPECIALIZATION)) cfg.items.push({
    uuid: PET_SPECIALIZATION, optional: true, sort: (cfg.items.at(-1)?.sort ?? 0) + CONST.SORT_INTEGER_DENSITY
  });

  if (nextLevel === 6) {
    await writeAdvancementRecords(cls, records);
    return "changed";
  }

  grant.value ??= {};
  const added = grant.value.added ??= {};
  const candidates = actor.items.filter(item => item.type === "feat" && item.system?.identifier === "roving");
  const owned = candidates.filter(item => item.flags?.dnd5e?.advancementOrigin === origin
    || item.flags?.[MODULE_ID]?.itemGrantInstance?.advancementOrigin === origin
    || ([rovingUuid, source.uuid].includes(added[item.id]) && !item.flags?.dnd5e?.advancementOrigin));
  if (owned.length > 1) throw advancementError(t("CB.WarcraftProgression.SeveralRovingItemsBelongToThis"));
  const old = owned[0];
  if (!old && candidates.length) {
    // A receipt can be absent on an imported Actor. Only adopt an unclaimed canonical copy.
    const adoptable = candidates.filter(item => sourceOf(item) === source.uuid && !item.flags?.dnd5e?.advancementOrigin
      && !item.flags?.[MODULE_ID]?.itemGrantInstance && !item.flags?.dnd5e?.advancementRoot);
    if (adoptable.length !== 1 || candidates.length !== 1) throw new Error(t("CB.WarcraftProgression.CannotIdentifyTheClassOwnedRoving"));
    owned.push(adoptable[0]);
  }
  const current = owned[0];
  const previous = readAdvancementRecords(cls);
  const selected = choice === "pet" ? await fromUuid(PET_SPECIALIZATION) : source;
  if (!selected) throw new Error(t("CB.WarcraftProgression.TheSelectedFeatureIsUnavailableIn"));
  let created;
  try {
    if (choice === "pet" || !current) {
      const data = selected.toObject();
      delete data._id;
      data.flags ??= {};
      data.flags.dnd5e = { ...data.flags.dnd5e, sourceId: selected.uuid, advancementOrigin: origin, advancementRoot: origin };
      [created] = await actor.createEmbeddedDocuments("Item", [data]);
      if (!created) throw new Error(t("CB.WarcraftProgression.TheSelectedRangerFeatureCouldNot"));
    }
    for (const [key, uuid] of Object.entries(added)) {
      if ([rovingUuid, source.uuid, PET_SPECIALIZATION].includes(uuid) && (!actor.items.has(key) || key === current?.id)) delete added[key];
    }
    added[(created ?? current).id] = choice === "pet" ? PET_SPECIALIZATION : rovingUuid;
    await writeAdvancementRecords(cls, records);
    if (choice === "pet" && current) {
      await actor.deleteEmbeddedDocuments("Item", [current.id], { deleteContents: false });
      if (actor.items.has(current.id)) throw new Error(t("CB.WarcraftProgression.ThePreviousRovingItemCouldNot"));
    }
    return "changed";
  } catch (error) {
    await writeAdvancementRecords(cls, previous);
    if (created && actor.items.has(created.id)) await actor.deleteEmbeddedDocuments("Item", [created.id]);
    throw error;
  }
}

export function validateHunterChoice(actor, cls, level) {
  if (!activeWarcraft() || Number(level) !== 6 || cls?.system.identifier !== "ranger") return;
  for (const grant of Object.values(readAdvancementRecords(cls))) {
    if (grant.type !== "ItemGrant" || Number(grant.level) !== 6
      || !grant.configuration?.items?.some(entry => entry.uuid === PET_SPECIALIZATION)) continue;
    const choices = Object.entries(grant.value?.added ?? {}).filter(([id, uuid]) =>
      actor.items.has(id) && (uuid === PET_SPECIALIZATION || actor.items.get(id).system.identifier === "roving"));
    if (choices.length !== 1) throw advancementError(t("CB.WarcraftProgression.ChooseEitherRovingOrPetSpecializationIn"));
  }
}
