import { MODULE_ID } from "../constants.mjs";

// The native ItemChoice is indexed by class level. Only a matching transaction
// or the original single-class creation proves its character level.
export function invocationLevels(actor, item) {
  const flags = item.flags?.[MODULE_ID] ?? {};
  const instance = flags.invocationInstance ?? {};
  const [ownerId, step] = (item.flags?.dnd5e?.advancementOrigin ?? "").split(".");
  const owner = actor.items.get(ownerId);
  if (owner?.system?.identifier !== "eldritch-invocations") return null;
  const data = owner.toObject?.() ?? owner;
  const entry = data.system?.advancement?.[step];
  if (entry?.type !== "ItemChoice") return null;
  const id = item.id ?? item._id;
  const levels = Object.entries(entry.value?.added ?? {}).filter(([, records]) => Object.hasOwn(records ?? {},id));
  if (levels.length !== 1) return null;
  const classLevel = Number(levels[0][0]);
  if (!Number.isInteger(classLevel) || classLevel < 1) return null;
  const cls = actor.items.get(instance.classItemId ?? owner.flags?.dnd5e?.advancementRoot?.split(".")[0])
    ?? actor.items.find(i => i.type === "class" && i.system.identifier === "warlock");
  if (!cls || cls.type !== "class" || cls.system.identifier !== "warlock") return null;
  const f = actor.flags?.[MODULE_ID] ?? {};
  const history = f.levelUpHistory ?? [];
  const rows = history.filter(h => h.classIdentifier === "warlock" && h.classItemId === cls.id
    && Number(h.targetClassLevel) === classLevel);
  const tx = instance.transactionId ?? flags.creationTransactionId;
  const row = rows.find(h => h.transactionId === tx) ?? (rows.length === 1 && !tx ? rows[0] : null);
  if (row && Number.isInteger(row.targetCharacterLevel) && row.targetCharacterLevel >= classLevel) {
    return {classLevel,characterLevel:row.targetCharacterLevel,transactionId:row.transactionId};
  }
  if (classLevel === 1 && !rows.length && flags.creationTransactionId
      && flags.creationTransactionId === f.creationHistory?.transactionId
      && flags.creationTransactionId === cls.flags?.[MODULE_ID]?.creationTransactionId
      && (!tx || tx === flags.creationTransactionId)) {
    return {classLevel,characterLevel:1,transactionId:flags.creationTransactionId};
  }
  return {classLevel,characterLevel:null};
}

export function stampInitialInvocations(items, transactionId) {
  const cls = items.find(i => i.type === "class" && i.system?.identifier === "warlock");
  const owner = items.find(i => i.system?.identifier === "eldritch-invocations");
  if (!cls || !owner) return;
  for (const [step,entry] of Object.entries(owner.system.advancement ?? {})) {
    if (entry.type !== "ItemChoice") continue;
    for (const [id,uuid] of Object.entries(entry.value?.added?.[1] ?? {})) {
      const item = items.find(i => i._id === id);
      if (!item || item.flags?.dnd5e?.advancementOrigin !== owner._id + "." + step) continue;
      const f = item.flags[MODULE_ID];
      const current = f.invocationInstance ?? {};
      f.invocationInstance = {instanceId:foundry.utils.randomID(), transactionId, classItemId:cls._id, classIdentifier:"warlock",
        advancementId:step, sourceUuid:uuid, identifier:item.system.identifier, repeatable:!!item.system.prerequisites?.repeatable,
        selectedCantrips:[], selectedRituals:[], targetCantripItemId:null, targetCantripName:null, targetCantripIdentifier:null,
        ...current, acquiredAtCharacterLevel:1, acquiredAtWarlockLevel:1};
    }
  }
}
