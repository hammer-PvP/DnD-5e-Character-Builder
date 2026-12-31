import { ABILITIES, MODULE_ID } from "../constants.mjs";
import { AdvancementService } from "./advancement-service.mjs";
import { CreationChoiceService, CreationChoiceSession } from "./creation-choice-service.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { CustomBackgroundService } from "./custom-background-service.mjs";
import { DraftManager } from "./draft-manager.mjs";
import { EquipmentService } from "./equipment-service.mjs";
import { HitPointService } from "./hit-point-service.mjs";
import { ItemGrantIntegrityService } from "./item-grant-integrity-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { PactOfTheTomeService } from "./pact-of-the-tome-service.mjs";
import { ShopService } from "./shop-service.mjs";
import { SourceFeatChoiceService } from "./source-feat-choice-service.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { SpellAccessService } from "./spell-access-service.mjs";
import { selectWarcraftClass } from "./warcraft-progression-service.mjs";
import { interrupted } from "../utils/pending-state.mjs";
import { t } from "../utils/i18n.mjs";

const TYPES = Object.freeze({ background: "background", species: "race", class: "class" });
/** Always spread into a new object: Foundry writes into the options that it receives. */
const ROLLBACK = Object.freeze({ characterBuilderNativeAdvancementRollback: true });
const clone = value => foundry.utils.deepClone(value);
const sourceUuid = item => item?.getFlag?.("dnd5e", "sourceId") ?? item?._stats?.compendiumSource ?? null;

/** Records on the draft: before any choice, after the origin, and what waits for the class to return. */
const BASELINE = "creationBaseline";
const ORIGIN = "creationOrigin";
const PARKED = "creationParked";

const isPurchase = item => Boolean(item.getFlag(MODULE_ID, "startingEquipment") || item.getFlag(MODULE_ID, "shopPurchase"));

export async function sourceDocument(state, kind, registry) {
  const uuid = CreationPlanService.uuid(state, kind);
  if (!uuid) return null;
  if (kind === "background" && CustomBackgroundService.isCustom(uuid)) return CustomBackgroundService.document(registry);
  const document = await fromUuid(uuid);
  return document?.parent?.documentName === "Actor" ? detached(document) : document;
}

/** What the background may already count on. The Species stage itself reports a species that cannot be loaded. */
const chosenSpecies = (state, registry) => sourceDocument(state, "species", registry).catch(() => null);

/** An Item that exists only on the character: the same source without its old answers. */
function detached(document) {
  const data = document.toObject();
  delete data._id;
  for (const advancement of Object.values(data.system?.advancement ?? {})) delete advancement.value;
  delete data.flags?.[MODULE_ID];
  const item = new Item.implementation(data);
  Object.defineProperty(item, "uuid", { value: document.uuid });
  return item;
}

async function preparedClass(state, document, registry) {
  return selectWarcraftClass(document.toObject(), registry, state.selectedClassIdentity ?? "standard");
}

/** The spells of a class feature, asked like any other choice that the feature brings. */
async function featureSpellQuestions({ actor, granted }, state, registry) {
  return (await SpellAccessService.featureSpells(actor, registry)).flatMap(({ itemId, kind, title, count, groups }) => {
    const owners = granted.find(row => row.id === itemId)?.owners;
    if (!owners) return [];
    const options = groups.flatMap(group => group.items.map(item => ({ value: item.identifier, label: item.name, uuid: item.uuid, img: item.img,
      group: group.label, reason: item.disabled ? item.disabledReason || t("CB.CreationBuild.NotAvailable") : "" })));
    const open = options.filter(option => !option.reason);
    const key = CreationPlanService.featureSpellKey(state, owners.at(-1).uuid, kind);
    const selected = CreationPlanService.featureSpells(state, owners.at(-1).uuid, kind).filter(value => open.some(option => option.value === value)).slice(0, count);
    const required = Math.min(count, open.length);
    return [{ base: key, key, kind: "item", itemType: "spell", title, hint: "", count: required, optional: false, options, selected, owners,
      beside: true, error: "", complete: selected.length === required }];
  });
}

/** Reads the questions of the selected sources on an actor in memory. One reader per open window. */
export class CreationReader {
  #cache = new Map();

  #memory(draft, record, abilities = null) {
    const data = draft.toObject();
    data.flags = { [MODULE_ID]: { isDraft: true, sourceActorId: draft.getFlag(MODULE_ID, "sourceActorId") } };
    if (record) Object.assign(data, clone(record));
    if (abilities) for (const [index, { key }] of ABILITIES.entries()) data.system.abilities[key].value = abilities[index] || 8;
    return new draft.constructor(data);
  }

  async #segment(name, key, read) {
    const text = JSON.stringify(key);
    const cached = this.#cache.get(name);
    if (cached?.text === text) return cached.result;
    const result = read();
    this.#cache.set(name, { text, result });
    result.catch(() => { if (this.#cache.get(name)?.result === result) this.#cache.delete(name); });
    return result;
  }

  clear() {
    this.#cache.clear();
  }

  async background(draft, state, registry) {
    const uuid = CreationPlanService.uuid(state, "background");
    if (!uuid) return null;
    const abilities = CreationPlanService.baseAbilities(state);
    // A feat of the background can require the chosen species, so another species is another question.
    const key = [abilities, uuid, CreationPlanService.segment(state, "background"), CreationPlanService.uuid(state, "species")];
    return this.#segment("background", key, async () => {
      const document = await sourceDocument(state, "background", registry);
      if (!document) throw new Error(t("CB.Common.TheSelectedBackgroundCouldNotBe"));
      return CreationChoiceService.read(this.#memory(draft, CreationPlanService.record(draft, BASELINE), abilities), document, "background",
        { registry, answers: CreationPlanService.answers(state), sources: CreationPlanService.sources(state), species: await chosenSpecies(state, registry) });
    });
  }

  async species(draft, state, registry) {
    const uuid = CreationPlanService.uuid(state, "species");
    if (!uuid) return null;
    const background = await this.background(draft, state, registry);
    const key = [CreationPlanService.baseAbilities(state), CreationPlanService.uuid(state, "background"),
      CreationPlanService.segment(state, "background"), uuid, CreationPlanService.segment(state, "species")];
    return this.#segment("species", key, async () => {
      const document = await sourceDocument(state, "species", registry);
      if (!document) throw new Error(t("CB.CreationBuild.TheSelectedSpeciesCouldNotBe"));
      const actor = background?.actor
        ?? this.#memory(draft, CreationPlanService.record(draft, BASELINE), CreationPlanService.baseAbilities(state));
      const options = { registry, answers: CreationPlanService.answers(state), sources: CreationPlanService.sources(state) };
      const reading = await CreationChoiceService.read(actor, document, "species", options);
      return { ...reading, firstLevel: await CreationChoiceService.readFirstLevel(reading.actor, { ...options, abilities: reading.abilities }) };
    });
  }

  async class(draft, state, registry) {
    const uuid = CreationPlanService.uuid(state, "class");
    if (!uuid) return null;
    const applied = CreationPlanService.originApplied(draft, state);
    return this.#segment("class", [CreationPlanService.classSignature(state), applied], async () => {
      const document = await sourceDocument(state, "class", registry);
      if (!document) throw new Error(t("CB.CreationBuild.TheSelectedClassCouldNotBe"));
      const actor = applied ? this.#memory(draft, CreationPlanService.record(draft, ORIGIN))
        : (await this.species(draft, state, registry))?.actor ?? (await this.background(draft, state, registry))?.actor
          ?? this.#memory(draft, CreationPlanService.record(draft, BASELINE), CreationPlanService.baseAbilities(state));
      const reading = await CreationChoiceService.read(actor, document, "class", { registry, answers: CreationPlanService.answers(state),
        sources: CreationPlanService.sources(state), preparedClass: await preparedClass(state, document, registry) });
      reading.questions.push(...await featureSpellQuestions(reading, state, registry));
      return reading;
    });
  }
}

export const incomplete = reading => [...reading?.questions ?? [], ...reading?.firstLevel?.questions ?? []].filter(question => !question.complete);

/**
 * Writes the plan to the draft. The draft always goes back to a clean record and
 * D&D5e applies the sources again, so a changed choice never leaves a remainder.
 */
export class CreationBuildService {
  /* -------------------------------------------- */
  /*  Drafts from before this flow, and characters */
  /*  that already have a species or a background  */
  /* -------------------------------------------- */

  static async prepare(actor, draft, registry) {
    const state = DraftManager.getBuildState(draft);
    if (state.planVersion === 1) {
      if (registry && !state.featureSpells && CreationPlanService.classApplied(draft, state)) await this.#moveFeatureSpells(draft, state, registry);
      return draft;
    }
    const owned = type => draft.items.find(item => item.type === type) ?? null;
    const carried = {};
    const known = item => item?.getFlag(MODULE_ID, "sourceSnapshot")?.uuid ?? sourceUuid(item);
    if (Object.values(TYPES).some(type => owned(type)?.getFlag(MODULE_ID, "sourceSnapshot"))) {
      // Its choices are only inside the documents. Keep every selection and ask for the choices again.
      Object.assign(carried, Object.fromEntries(["characterName", "abilityMethod", "baseAbilities", "abilityMethodValues",
        "abilityArraySlots", "abilitySlotAssignments", "selectedRollSet"].filter(key => state[key] !== undefined).map(key => [key, state[key]])));
      carried.selectedBackgroundUuid = known(owned("background")) ?? state.selectedBackgroundUuid ?? null;
      carried.selectedSpeciesUuid = known(owned("race"));
      carried.selectedClassUuid = known(owned("class"));
      carried.selectedClassIdentity = owned("class")?.flags?.["dnd-world-warcraft"]?.heroClass ?? "standard";
      draft = await DraftManager.restart(actor, draft);
      ui.notifications.info(t("CB.CreationBuild.ThisDraftIsFromAnEarlier"));
    }
    const [originals, reservation] = [["class", "species", "background"], NativeAdvancementModalGuard.reserve(t("CB.CreationBuild.PrepareCharacterDraft"))];
    try {
      for (const kind of originals) {
        const item = draft.items.find(row => row.type === TYPES[kind]);
        if (!item) continue;
        const field = { background: "selectedBackgroundUuid", species: "selectedSpeciesUuid", class: "selectedClassUuid" }[kind];
        const uuid = known(item);
        carried[field] ??= uuid && await fromUuid(uuid) ? uuid : `${actor.uuid}.Item.${item.id}`;
        if (!await AdvancementService.removeItem(draft, item, { reservationToken: reservation })) {
          throw new Error(t("CB.CreationBuild.CouldNotBeOpenedForEditing", { itemName: item.name }));
        }
      }
    } finally {
      NativeAdvancementModalGuard.releaseReservation(reservation);
    }
    await CreationPlanService.setRecord(draft, BASELINE, this.#capture(draft));
    await DraftManager.setBuildState(draft, { ...carried, planVersion: 1, abilitiesSaved: false, speciesSaved: false, classSaved: false,
      choiceAnswers: state.choiceAnswers ?? [], sourceFeatAnswers: [], appliedOrigin: null, appliedClass: null,
      spellAccessSaved: false, equipmentSaved: false });
    return draft;
  }

  /**
   * A save that the connection or a reload interrupted left its mark. What it was doing is undone, and the player
   * confirms that stage again: the choices themselves were already saved, with the mark.
   */
  static async recover(draft) {
    const { working: mark, shop } = DraftManager.getBuildState(draft);
    if (mark && !interrupted(mark)) return false;
    const working = mark?.stage;
    const changes = { working: null };
    const orphans = ShopService.orphanRootIds(draft, shop?.checkout?.transactionId);
    if (!working && !orphans.length) return false;
    if (orphans.length) {
      await draft.deleteEmbeddedDocuments("Item", orphans, { deleteContents: true });
      changes.equipmentSaved = false;
    }
    if (["origin", "class"].includes(working)) {
      // The spells and the equipment wait apart while the class is rebuilt. If they already do, that copy is the whole one.
      if (!CreationPlanService.record(draft, PARKED)) await this.#park(draft);
      const originSaved = working === "class" && CreationPlanService.record(draft, ORIGIN);
      await this.#replace(draft, originSaved || CreationPlanService.record(draft, BASELINE));
      Object.assign(changes, { appliedClass: null }, originSaved ? {} : { appliedOrigin: null });
    } else if (working === "spells") changes.spellAccessSaved = false;
    else if (working === "equipment") changes.equipmentSaved = false;
    await DraftManager.setBuildState(draft, changes);
    ui.notifications.info(t("CB.CreationBuild.TheLastSaveWasInterruptedThis"));
    return true;
  }

  /** Up to 0.12.3-rc.12 the Spells stage asked for the spells of a class feature. Class Features asks for them now. */
  static async #moveFeatureSpells(draft, state, registry) {
    const saved = state.spellAccess ?? {};
    let next = state;
    let complete = true;
    for (const { itemId, kind, count } of await SpellAccessService.featureSpells(draft, registry)) {
      const item = draft.items.get(itemId);
      const tome = item.id === PactOfTheTomeService.findInvocation(draft)?.id;
      const picks = tome ? saved[kind === "cantrips" ? "pactOfTheTomeCantrips" : "pactOfTheTomeRituals"] : saved.additionalCantrips?.[itemId];
      next = { ...next, choiceAnswers: CreationPlanService.withAnswer(next, CreationPlanService.featureSpellKey(state, sourceUuid(item), kind), picks ?? []) };
      complete &&= picks?.length === count;
    }
    await DraftManager.setBuildState(draft, { featureSpells: true, choiceAnswers: next.choiceAnswers ?? [],
      appliedClass: complete ? CreationPlanService.classSignature(next) : null });
  }

  static #capture(draft) {
    const { system, items } = AdvancementService.snapshotDraft(draft);
    return { system, items };
  }

  /**
   * Replace, not merge: a merge would keep fields that a removed choice had added.
   * The Active Effects of the draft itself stay as they are. No creation choice adds one;
   * they are conditions from outside, such as Unconscious from DAS while the draft has 0 HP.
   */
  static async #replace(draft, record, extra = {}) {
    await draft.update({ system: clone(record.system), ...extra }, { ...ROLLBACK, diff: false, recursive: false });
    const itemIds = draft.items.map(item => item.id);
    if (itemIds.length) await draft.deleteEmbeddedDocuments("Item", itemIds, { ...ROLLBACK, deleteContents: true });
    if (record.items.length) await draft.createEmbeddedDocuments("Item", clone(record.items), { ...ROLLBACK, keepId: true });
  }

  /** One protected change: it is complete, or the draft is exactly what it was. */
  static async #protected(draft, label, change) {
    const reservation = NativeAdvancementModalGuard.reserve(label);
    const snapshot = AdvancementService.snapshotDraft(draft);
    try {
      return await change(reservation);
    } catch (error) {
      await this.#replace(draft, snapshot, { flags: clone(snapshot.flags) });
      throw error;
    } finally {
      NativeAdvancementModalGuard.releaseReservation(reservation);
    }
  }

  /* -------------------------------------------- */
  /*  Stages                                      */
  /* -------------------------------------------- */

  /** A different background or species: the draft returns to the start, and the rest waits. */
  static async clearOrigin(draft) {
    if (!DraftManager.getBuildState(draft).appliedOrigin) return;
    await this.#protected(draft, t("CB.CreationBuild.ChangeOrigin"), async () => {
      await this.#park(draft);
      await this.#replace(draft, CreationPlanService.record(draft, BASELINE));
      await DraftManager.setBuildState(draft, { appliedOrigin: null, appliedClass: null });
    });
  }

  static async clearClass(draft) {
    if (!DraftManager.getBuildState(draft).appliedClass) return;
    await this.#protected(draft, t("CB.CreationBuild.ChangeClass"), async () => {
      await this.#park(draft);
      await this.#replace(draft, CreationPlanService.record(draft, ORIGIN));
      await DraftManager.setBuildState(draft, { appliedClass: null });
    });
  }

  /**
   * Apply ability scores, background, species and their choices. A class that was
   * already applied returns with its spells and equipment.
   */
  static async applyOrigin(draft, registry, reader, { onStep = () => {} } = {}) {
    const state = DraftManager.getBuildState(draft);
    const readings = [await reader.background(draft, state, registry), await reader.species(draft, state, registry)];
    this.#assertComplete(readings);
    return this.#protected(draft, t("CB.CreationBuild.ApplyOriginFeatures"), async reservationToken => {
      await this.#park(draft);
      await this.#replace(draft, CreationPlanService.record(draft, BASELINE));
      const abilities = CreationPlanService.baseAbilities(state);
      await draft.update(Object.fromEntries(ABILITIES.map(({ key }, index) => [`system.abilities.${key}.value`, abilities[index]])));
      onStep(25, t("CB.CreationBuild.ApplyingTheBackground"));
      await this.#add(draft, state, registry, "background", reservationToken);
      onStep(40, t("CB.CreationBuild.ApplyingTheSpecies"));
      await this.#add(draft, state, registry, "species", reservationToken);
      if (CustomBackgroundService.isCustom(state.selectedBackgroundUuid)) await this.#ensureCommon(draft);
      const feats = await SourceFeatChoiceService.buildContext(draft, registry);
      if (feats.active) {
        const answers = new Map(state.sourceFeatAnswers ?? []);
        await SourceFeatChoiceService.apply(draft, registry, { get: name => answers.get(name) ?? null }, { reservationToken });
        await SourceResolver.enforceAllowedSources(draft, registry);
        await ItemGrantIntegrityService.reconcile(draft, registry, { context: "creation" });
      }
      const [issue] = SourceFeatChoiceService.issues(draft);
      if (issue) throw new Error(t("CB.CreationBuild.CompleteThisChoice", { title: issue.title }));
      await CreationPlanService.setRecord(draft, ORIGIN, this.#capture(draft));
      await DraftManager.setBuildState(draft, { appliedOrigin: CreationPlanService.originSignature(state), appliedClass: null });
      const parked = CreationPlanService.record(draft, PARKED);
      if (!parked || !state.classSaved || parked.classUuid !== state.selectedClassUuid) return {};
      const next = DraftManager.getBuildState(draft);
      if (incomplete(await reader.class(draft, next, registry)).length) return { review: "classFeatures" };
      return this.#applyClass(draft, registry, next, reservationToken, onStep);
    });
  }

  static async applyClass(draft, registry, reader, { onStep = () => {} } = {}) {
    const state = DraftManager.getBuildState(draft);
    if (!CreationPlanService.originApplied(draft, state)) throw new Error(t("CB.CreationBuild.ConfirmOriginFeaturesFirst"));
    this.#assertComplete([await reader.class(draft, state, registry)]);
    return this.#protected(draft, t("CB.CreationBuild.ApplyClassFeatures"), async reservationToken => {
      await this.#park(draft);
      if (draft.items.some(item => item.type === "class")) await this.#replace(draft, CreationPlanService.record(draft, ORIGIN));
      return this.#applyClass(draft, registry, state, reservationToken, onStep);
    });
  }

  static async #applyClass(draft, registry, state, reservationToken, onStep) {
    onStep(55, t("CB.CreationBuild.ApplyingTheClass"));
    await this.#add(draft, state, registry, "class", reservationToken);
    await DraftManager.setBuildState(draft, { featureSpells: true, appliedClass: CreationPlanService.classSignature(state) });
    onStep(68, t("CB.CreationBuild.CheckingSpellsAndEquipment"));
    const result = await this.#unpark(draft, registry);
    // Nothing to pick: the Spells stage does not ask for a confirmation.
    if ((await SpellAccessService.buildContext(draft, registry)).noSpellcasting) {
      await SpellAccessService.save(draft, registry, { getAll: () => [] });
    }
    return result;
  }

  static #assertComplete(readings) {
    const [open] = readings.flatMap(incomplete);
    if (readings.includes(null)) throw new Error(t("CB.CreationBuild.ConfirmThePreviousStagesFirst"));
    if (open) throw new Error(open.error || t("CB.Common.CompleteThisChoice", { name: open.owners.at(-1).name, title: open.title }));
  }

  static async #add(draft, state, registry, kind, reservationToken) {
    const document = await sourceDocument(state, kind, registry);
    if (!document) throw new Error(t("CB.CreationBuild.ASelectedSourceDocumentCouldNot"));
    const species = kind === "background" ? await chosenSpecies(state, registry) : null;
    const added = await AdvancementService.addItem(draft, document, TYPES[kind], null, {
      registry, reservationToken,
      preparedClass: kind === "class" ? await preparedClass(state, document, registry) : null,
      prepareManager: manager => {
        const session = new CreationChoiceSession(manager, { kind, registry, species,
          sources: CreationPlanService.sources(state), answers: CreationPlanService.answers(state) }).attach();
        return () => session.detach();
      }
    });
    if (!added) throw new Error(t("CB.CreationBuild.WasNotApplied", { documentName: document.name }));
    if (kind === "species") {
      await CreationChoiceService.recordLaterAbilities(draft, { registry, sources: CreationPlanService.sources(state), answers: CreationPlanService.answers(state) });
    }
    await CreationChoiceService.alignSpellAbilities(draft);
  }

  static async #ensureCommon(draft) {
    const languages = [...foundry.utils.getProperty(draft.toObject(), "system.traits.languages.value") ?? []];
    if (!languages.includes("common")) await draft.update({ "system.traits.languages.value": ["common", ...languages] });
  }

  /* -------------------------------------------- */
  /*  Spells and equipment across a rebuild       */
  /* -------------------------------------------- */

  static async #park(draft) {
    const cls = draft.items.find(item => item.type === "class");
    if (!cls) return;
    const background = draft.items.find(item => item.type === "background");
    const { equipment } = DraftManager.getBuildState(draft);
    await CreationPlanService.setRecord(draft, PARKED, {
      classId: cls.id, classUuid: cls.getFlag(MODULE_ID, "sourceSnapshot")?.uuid ?? null,
      backgroundId: background?.id ?? null, backgroundUuid: background?.getFlag(MODULE_ID, "sourceSnapshot")?.uuid ?? null,
      equipment: clone(equipment ?? {}), currency: clone(draft._source?.system?.currency ?? {}),
      // Contents of a container carry the flag as well; "container" keeps them inside it.
      items: draft.items.filter(isPurchase).map(item => clone(item._source ?? item.toObject()))
    });
  }

  /** Returns what the player should review, or nothing when everything is still valid. */
  static async #unpark(draft, registry) {
    const parked = CreationPlanService.record(draft, PARKED);
    if (!parked) return {};
    const state = DraftManager.getBuildState(draft);
    const cls = draft.items.find(item => item.type === "class");
    const background = draft.items.find(item => item.type === "background");
    const sameClass = parked.classUuid === state.selectedClassUuid;
    const sameBackground = parked.backgroundUuid === state.selectedBackgroundUuid;
    const equipment = {
      ...(sameClass && parked.equipment[parked.classId] ? { [cls.id]: parked.equipment[parked.classId] } : {}),
      ...(sameBackground && parked.equipment[parked.backgroundId] ? { [background.id]: parked.equipment[parked.backgroundId] } : {})
    };
    const result = {};
    if (sameClass && sameBackground) {
      const owners = { [parked.classId]: cls.id, [parked.backgroundId]: background.id };
      for (const item of parked.items) {
        const flags = item.flags?.[MODULE_ID];
        if (flags?.sourceItemId) flags.sourceItemId = owners[flags.sourceItemId] ?? flags.sourceItemId;
      }
      if (parked.items.length) await draft.createEmbeddedDocuments("Item", parked.items, { ...ROLLBACK, keepId: true });
      await draft.update({ "system.currency": parked.currency });
      await DraftManager.setBuildState(draft, { equipment,
        shop: { ...state.shop, equipmentFingerprint: EquipmentService.selectionFingerprint(equipment) } });
    } else {
      if (state.equipmentSaved) result.review = "equipment";
      await EquipmentService.invalidate(draft);
      await DraftManager.setBuildState(draft, { equipment });
    }

    if (!sameClass) await SpellAccessService.invalidate(draft);
    else if (state.spellAccess?.classIdentifier) {
      if (state.spellAccessSaved && !await this.#restoreSpells(draft, registry, state.spellAccess)) {
        await DraftManager.setBuildState(draft, { spellAccess: state.spellAccess, spellAccessSaved: false });
        result.review = "spells";
      }
    }
    await CreationPlanService.setRecord(draft, PARKED, null);
    return result;
  }

  static async #restoreSpells(draft, registry, spellAccess) {
    const fields = {
      "spellAccess.cantrips": spellAccess.cantrips, "spellAccess.spells": spellAccess.spells,
      "spellAccess.preparedSpells": spellAccess.preparedSpells
    };
    const before = AdvancementService.snapshotDraft(draft);
    try {
      await SpellAccessService.save(draft, registry, { getAll: name => fields[name] ?? [] });
      return true;
    } catch (error) {
      // Another choice changed what this class can pick. The selections stay marked for the player to review.
      console.info(`${MODULE_ID} | The spells need another look: ${error.message}`);
      await this.#replace(draft, before, { flags: clone(before.flags) });
      return false;
    }
  }
}
