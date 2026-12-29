import { advancementError } from "../utils/errors.mjs";
import { byLevelThenName, levelInChoice } from "../utils/option-order.mjs";
import { MODULE_ID } from "../constants.mjs";
import { advancementName, readAdvancementRecords, writeAdvancementRecords } from "../utils/advancement-utils.mjs";
import { cantripSwapClass, statedSpellAbility, swapsChosenSpell } from "../utils/feature-text.mjs";
import { knownSpellNotes } from "../utils/spell-source.mjs";
import { CreationPlanService } from "./creation-plan-service.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { ManagedAdvancementRegistry } from "./managed-advancement-registry.mjs";
import { MixtureLockService } from "./mixture-lock-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { acceptsClassSpell } from "./warcraft-content-compatibility.mjs";
import { isWarcraftRune, retireReplacedRunes } from "./warcraft-runeforging-service.mjs";
import { t, tn } from "../utils/i18n.mjs";

const HANDLER = "native-item-choice";
const FIELD = "levelUp.nativeChoice";

/**
 * LIMITATION (Phantyr Mecânicas 1.4.0): the rules allow one Legacy spell swap per
 * class level, but the data opens one on every Legacy feature that the character
 * has. CB therefore shows a single swap for the group. It changes nothing once
 * the data opens only one.
 */
const SHARED_SWAP = /^legado-ancestral-/;

/**
 * LIMITATION (Player's Handbook 3.0.0 and SRD 2024): the text of these styles allows one
 * cantrip swap per class level, and their data has none. The text is read for any feature;
 * the identifiers only cover a translated text. It changes nothing once the data has the swap.
 */
const WRITTEN_SWAPS = Object.freeze(["blessed-warrior", "druidic-warrior"]);

/**
 * LIMITATION (Player's Handbook 3.0.0 and SRD 2024): the text of Magic Initiate allows one swap per
 * character level among all of its spells, and the data has the swap only at level 0. The text is
 * read for any feat; the identifier only covers a translated text.
 */
const WRITTEN_FEAT_SWAPS = Object.freeze(["magic-initiate"]);
const sharesSwap = owner => swapsChosenSpell(owner) || WRITTEN_FEAT_SWAPS.includes(owner.system?.identifier);

const values = value => Array.from(value ?? []);

/**
 * Choices of spells, features or items with an optional swap on later levels, whatever
 * grants them: a class, a subclass, a feature or a feat. CB shows them in Class Features and Spells, and D&D5e's own Advancement applies
 * the answer to the draft, so the Items and the history are the native ones.
 */
export class NativeItemChoiceService {
  static #records(draft, cls, level) {
    const classIdentifier = String(cls?.system?.identifier ?? "");
    const characterLevel = [...draft.items].reduce((sum, item) => sum + (item.type === "class" ? Number(item.system.levels) || 0 : 0), 0);
    const rows = [];
    for (const owner of draft.items) {
      if (!["class", "subclass", "feat"].includes(owner.type)) continue;
      // D&D5e advances a feat with the character, and everything else with its class.
      const feat = this.#isFeat(owner);
      if (!feat && owner.id !== cls.id && CantripAcquisitionService.classFor(draft, owner) !== classIdentifier) continue;
      const ownLevel = feat ? characterLevel : level;
      for (const [id, record] of Object.entries(readAdvancementRecords(owner))) {
        if (record.type !== "ItemChoice") continue;
        const descriptor = ManagedAdvancementRegistry.descriptor(record, { owner, classIdentifier });
        if (descriptor && descriptor.handler !== HANDLER) continue;
        const written = !descriptor && !record.configuration?.choices?.[ownLevel] && this.#writtenSwap(draft, owner, record, ownLevel);
        const choice = written ? { replacement: true } : record.configuration?.choices?.[ownLevel];
        // The choice reader asks for new options that have no handler here, but it has no place for a swap.
        if (!choice || !descriptor && !choice.replacement) continue;
        // D&D5e prepares no step for a choice restricted to the original class or to a multiclass.
        if (owner.advancement?.byId?.[id]?.appliesToClass === false) continue;
        rows.push({ owner, id, key: `${owner.id}.${id}`, record, choice, level: ownLevel, written, asked: !descriptor });
      }
    }
    return rows;
  }

  /** A swap that only the text gives: "Whenever you gain a Paladin level, you can replace one of these cantrips". */
  static #writtenSwap(draft, owner, { configuration }, level) {
    // A swap written into the data for an earlier level is one that Character Builder applied then.
    if (owner.type !== "feat" || configuration?.type !== "spell"
      || Object.entries(configuration.choices ?? {}).some(([at, row]) => row?.replacement && Number(at) >= level)) return false;
    if (this.#isFeat(owner) && sharesSwap(owner)) {
      const base = CreationPlanService.record(draft, "levelUpBase");
      return !base || base.items.some(item => item._id === owner.id);
    }
    return String(configuration.restriction?.level) === "0" && Boolean(cantripSwapClass(owner) || WRITTEN_SWAPS.includes(owner.system?.identifier));
  }

  /**
   * Enabled documents that the choice offers: its pool, or everything its restrictions describe when it has none.
   * A choice without a type offers its pool whatever the documents are.
   */
  static async documents(draft, { configuration }, registry) {
    const { type, restriction } = configuration;
    let uuids = values(configuration.pool).map(entry => typeof entry === "string" ? entry : entry?.uuid);
    if (type === "spell" && !uuids.length) {
      const lists = globalThis.dnd5e?.registry?.spellLists;
      const level = /^\d$/.test(String(restriction?.level ?? "")) ? Number(restriction.level) : null;
      const schools = values(restriction?.school);
      const spells = values(restriction?.list).length
        ? values(restriction.list).flatMap(key => registry.spellListCandidates(lists?.forType?.(...String(key).split(":"))))
        : registry.allOptionsByType("spell");
      uuids = registry.preferOptions(spells.filter(spell => (level === null || Number(spell.system?.level) === level)
        && (!schools.length || schools.includes(spell.system?.school)))).map(spell => spell.uuid);
    } else if (type === "feat" && configuration.allowDrops !== false && restriction?.type
      && (restriction.subtype || !uuids.length)
      // Every species lineage shares one subtype, so the category would offer the lineages of other species.
      && !(restriction.type === "race" && uuids.length)) {
      const listed = new Set(uuids);
      const options = registry.allOptionsByType("feat").filter(option => listed.has(option.uuid)
        || option.system?.type?.value === restriction.type && (!restriction.subtype || option.system?.type?.subtype === restriction.subtype));
      uuids = registry.preferOptions(options).map(option => option.uuid);
    }
    const documents = await Promise.all([...new Set(uuids)].filter(uuid => uuid && registry.isUuidAllowed(uuid)).map(uuid => fromUuid(uuid)));
    return documents.filter(document => document && (type ? document.type === type : uuids.length > 0) && (type !== "spell" || acceptsClassSpell(draft, document, configuration)));
  }

  /** Why D&D5e or the source module would refuse this option now. */
  static unavailable(draft, { owner, id, record }, document, level) {
    if (MixtureLockService.locked(owner, id, record, level, document.uuid)) return t("CB.NativeItemChoice.RequiresAHigherClassLevel");
    if (document.type === "spell") return "";
    const result = document.system.assertPrerequisites?.(draft, { level }) ?? true;
    return result === true ? "" : values(result).join(" ") || t("CB.Common.PrerequisiteNotMet");
  }

  static async #options(draft, cls, row, registry, notes) {
    const { record, key, owner, level } = row;
    const { type } = record.configuration;
    const cantrips = type === "spell" && Number(record.configuration.restriction.level) === 0;
    // A spell of another feature may repeat; a feature or an Item that the character has may not.
    const known = cantrips && !this.#isFeat(owner) ? CantripAcquisitionService.known(draft, cls) : new Set([...draft.items]
      .filter(item => item.type === type && (type !== "spell" || item.getFlag?.("dnd5e", "advancementOrigin") === key))
      .map(item => item.system.identifier).filter(Boolean));
    // Items such as consumables can be used up and are still chosen.
    const replaced = new Set(Object.values(record.value?.replaced ?? {}).map(entry => entry?.original));
    const chosen = new Set(Object.values(record.value?.added ?? {}).flatMap(entries => Object.entries(entries ?? {}))
      .filter(([id]) => !replaced.has(id)).map(([, uuid]) => uuid));
    return (await this.documents(draft, record, registry))
      .filter(document => document.system.prerequisites?.repeatable || !known.has(document.system.identifier) && !chosen.has(document.uuid))
      .map(document => {
        const spell = document.type === "spell";
        return { value: document.uuid, uuid: document.uuid, name: document.name, img: document.img, identifier: document.system.identifier,
          // Tells apart equal identifiers of different kinds when the screen looks for repeated picks.
          pick: spell ? document.system.identifier : `${document.type}:${document.system.identifier}`,
          note: spell ? notes.get(document.system.identifier) ?? "" : "",
          level: Number(spell ? document.system.level ?? 0 : 0), required: levelInChoice(document, record.configuration), reason: this.unavailable(draft, row, document, level), document };
      })
      .sort(byLevelThenName(option => option.required, option => option.name));
  }

  /** The lists that hold every spell chosen for the feat: a swap stays on the list that the player chose. */
  static #chosenList(draft, owner, record) {
    const lists = globalThis.dnd5e?.registry?.spellLists;
    const keys = values(record.configuration.restriction?.list);
    const chosen = Object.entries(readAdvancementRecords(owner)).filter(([, row]) => row.type === "ItemChoice")
      .flatMap(([, row]) => Object.values(row.value?.added ?? {})).flatMap(entries => Object.keys(entries ?? {}))
      .map(id => draft.items.get(id)?.system?.identifier).filter(Boolean);
    const matching = keys.map(key => lists?.forType?.(...String(key).split(":"))).filter(list => list
      && chosen.every(identifier => list.identifiers?.has?.(identifier) ?? true));
    if (!matching.length || matching.length === keys.length) return null;
    return identifier => matching.some(list => list.identifiers?.has?.(identifier) ?? true);
  }

  /** Current Items of this choice that came from an earlier level. Swapped ones are no longer on the draft. */
  static #existing(draft, { record, level }) {
    return Object.entries(record.value?.added ?? {}).filter(([added]) => Number(added) < level)
      .flatMap(([, entries]) => Object.keys(entries ?? {})).map(id => draft.items.get(id)).filter(Boolean);
  }

  static #noun({ type, restriction }) {
    if (type === "spell") return Number(restriction.level) === 0 ? t("CB.Common.Cantrip") : t("CB.NativeItemChoice.Spell");
    const label = CONFIG.DND5E.featureTypes?.[restriction?.type]?.subtypes?.[restriction?.subtype];
    return label ? game.i18n.localize(label) : t("CB.NativeItemChoice.Option");
  }

  static #isFeat(owner) {
    return owner.type === "feat" && owner.system?.type?.value === "feat";
  }

  static async #describe(row, document) {
    const raw = String(document.system?.description?.value ?? "");
    try {
      row.description = raw ? await foundry.applications.ux.TextEditor.implementation
        .enrichHTML(raw, { relativeTo: document, secrets: false }) : "";
    } catch (error) {
      console.warn(`${MODULE_ID} | A description could not be prepared.`, error);
      row.description = raw;
    }
    return row;
  }

  /** What this service will show at a level: new options, and swaps of something from an earlier level. `owned` was there before the level. */
  static offers(actor, cls, level, owned) {
    return this.#records(actor, cls, level).filter(row => !row.asked && Number(row.choice.count ?? 0) > 0
      || row.choice.replacement && owned.has(row.owner.id) && this.#existing(actor, row).length)
      .map(row => ({ spell: row.record.configuration.type === "spell" }));
  }

  static async buildContext(draft, cls, registry, level) {
    const context = { active: false, complete: true, sections: [], swaps: [] };
    const notes = knownSpellNotes(draft);
    const swaps = new Map();
    for (const row of this.#records(draft, cls, level)) {
      const { record, choice, owner, key, level: ownLevel } = row;
      const { configuration } = record;
      const spellLevel = configuration.type === "spell" ? Number(configuration.restriction.level) : 0;
      const feat = row.written && this.#isFeat(owner) && sharesSwap(owner);
      const onList = feat ? this.#chosenList(draft, owner, record) : null;
      const options = (await this.#options(draft, cls, row, registry, notes)).filter(option => !onList || onList(option.identifier));
      const noun = this.#noun(configuration);
      const kind = spellLevel ? t("CB.Common.Level3", { spellLevel }) : noun;
      const title = advancementName(record, owner.name);
      const count = row.asked || Object.keys(record.value?.added?.[ownLevel] ?? {}).length ? 0 : Number(choice.count ?? 0);
      if (count) {
        const available = options.filter(option => !option.reason).length;
        context.sections.push({ key, title, img: owner.img, count, kind, spell: configuration.type === "spell", items: options, field: `${FIELD}.add.${key}`,
          note: tn("CB.NativeItemChoice.ChooseNewSForLevel", count, { count, noun: noun.toLowerCase(), ownLevel }),
          error: available < count ? t("CB.NativeItemChoice.TheEnabledSourcesOfferOnlyOf", { available, count }) : "" });
      }
      if (!choice.replacement || record.value?.replaced?.[ownLevel]) continue;
      const existing = this.#existing(draft, row);
      if (!existing.length || !options.length) continue;
      const shared = SHARED_SWAP.test(owner.system?.identifier ?? "");
      const id = shared ? "shared" : feat ? `${owner.id}.spells` : key;
      const swap = swaps.get(id) ?? { id, img: owner.img, kind: feat ? "Spell" : kind, spell: configuration.type === "spell", removeField: `${FIELD}.${id}.remove`, addField: `${FIELD}.${id}.with`,
        cantrip: configuration.type === "spell" && !spellLevel && !feat, reason: owner.name,
        title: shared ? t("CB.NativeItemChoice.OptionalLegacySpellSwap") : feat ? t("CB.NativeItemChoice.OptionalSpellSwap", { ownerName: owner.name }) : (noun === title ? t("CB.NativeItemChoice.OptionalSwap", { noun }) : t("CB.NativeItemChoice.OptionalSwap2", { noun, title })),
        note: (ownLevel === level && !this.#isFeat(owner) ? t("CB.NativeItemChoice.GainingLevelLetsYouSwapLeave", { clsName: cls.name, level, value: shared ? t("CB.NativeItemChoice.OneLegacySpellForAnotherOf") : feat ? t("CB.NativeItemChoice.OneSpellOfThisFeatFor") : t("CB.NativeItemChoice.OneForAnother", { noun: noun.toLowerCase() }) }) : t("CB.NativeItemChoice.GainingCharacterLevelLetsYouSwap", { ownLevel, value: shared ? t("CB.NativeItemChoice.OneLegacySpellForAnotherOf") : feat ? t("CB.NativeItemChoice.OneSpellOfThisFeatFor") : t("CB.NativeItemChoice.OneForAnother", { noun: noun.toLowerCase() }) })),
        existing: [], options: [] };
      swap.existing.push(...await Promise.all(existing.map(item => this.#describe({ value: `${key}|${item.id}`, name: item.name, img: item.img,
        uuid: item.getFlag?.("dnd5e", "sourceId") ?? item.uuid, level: spellLevel }, item))));
      swap.options.push(...await Promise.all(options.map(({ document, ...option }) =>
        this.#describe({ ...option, value: `${key}|${option.uuid}`, level: spellLevel }, document))));
      swaps.set(id, swap);
    }
    context.swaps = [...swaps.values()];
    // Every cantrip swap of the level shares one place on the screen.
    context.cantripSwaps = context.swaps.filter(swap => swap.cantrip);
    context.otherSwaps = context.swaps.filter(swap => !swap.cantrip);
    context.active = context.sections.length > 0 || context.swaps.length > 0;
    context.complete = !context.sections.length;
    return context;
  }

  static #answers(context, formData) {
    const answers = new Map();
    const answer = key => answers.get(key) ?? answers.set(key, { selected: [] }).get(key);
    const picks = [];
    for (const section of context.sections) {
      const selected = [...new Set(formData.getAll(section.field).map(String))];
      const options = selected.map(uuid => section.items.find(row => row.uuid === uuid));
      if (section.error) throw new Error(`${section.title}: ${section.error}`);
      if (options.length !== section.count || options.some(row => !row || row.reason)) {
        throw new Error(t("CB.NativeItemChoice.ChooseExactlyFor", { count: section.count, title: section.title }));
      }
      answer(section.key).selected.push(...selected);
      picks.push(...options.map(row => row.pick));
    }
    for (const swap of context.swaps) {
      const remove = String(formData.get(swap.removeField) ?? "");
      const add = String(formData.get(swap.addField) ?? "");
      if (!remove && !add) continue;
      if (!remove || !add) throw new Error(t("CB.Common.ChooseBothSidesOfOrLeave", { title: swap.title }));
      const original = swap.existing.find(row => row.value === remove);
      const option = swap.options.find(row => row.value === add);
      const [key, originalId] = remove.split("|");
      if (!original || !option || option.reason || !add.startsWith(`${key}|`)) throw new Error(t("CB.NativeItemChoice.TheTwoSidesOfDoNot", { title: swap.title }));
      // D&D5e records the first new Item as the one that takes the place of the original.
      Object.assign(answer(key), { replace: originalId, selected: [option.uuid, ...answer(key).selected] });
      picks.push(option.pick);
    }
    if (new Set(picks).size !== picks.length) throw new Error(t("CB.NativeItemChoice.ChooseEachNewOptionOnlyOnce"));
    return answers;
  }

  /** The caller owns the draft snapshot and restores it if this throws. Returns the created Item IDs. */
  static async apply(draft, cls, registry, formData, level, { reservationToken = null } = {}) {
    const answers = this.#answers(await this.buildContext(draft, cls, registry, level), formData);
    if (!answers.size) return { createdItemIds: [], deleted: 0, choices: null };
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const rows = new Map(this.#records(draft, cls, level).map(row => [row.key, row]));
    for (const [key] of answers) {
      const { owner, id, written, level: ownLevel } = rows.get(key);
      if (!written) continue;
      // D&D5e opens a swap only at a level that has one in the data of the choice.
      const records = readAdvancementRecords(owner);
      records[id].configuration.choices = { ...records[id].configuration.choices, [ownLevel]: { count: null, replacement: true } };
      await writeAdvancementRecords(owner, records);
    }
    const manager = new Manager(draft, { automaticApplication: true, showVisualizer: false });
    for (const [key, answer] of answers) {
      const [ownerId, advancementId] = key.split(".");
      const flow = Manager.flowsForLevel(manager.clone.items.get(ownerId), rows.get(key).level)
        .find(row => row.advancement?.id === advancementId);
      if (!flow) throw new Error(t("CB.Common.DD5eDidNotPrepareA"));
      const { ability } = flow.advancement.configuration.spell ?? {};
      let answered = false;
      // Answered once: if D&D5e rejects the answer, its window shows the reason instead of trying it forever.
      flow.getAutomaticApplicationValue = async () => {
        if (answered) return false;
        answered = true;
        return { ...answer, ability: statedSpellAbility(flow.advancement.item) || flow.advancement.value?.ability || values(ability)[0] };
      };
      manager.steps.push({ type: "forward", flow });
    }
    const previousRunes = draft.items.filter(isWarcraftRune);
    const result = await NativeAdvancementModalGuard.run(manager, { reservationToken });
    if (!result.completed) throw new Error(t("CB.NativeItemChoice.TheChoicesWereCancelled"));

    const createdItemIds = [];
    const choices = [];
    for (const [key, { selected, replace }] of answers) {
      const [ownerId, advancementId] = key.split(".");
      const { level: ownLevel, asked } = rows.get(key);
      const { value } = readAdvancementRecords(draft.items.get(ownerId))[advancementId] ?? {};
      const all = Object.entries(value?.added?.[ownLevel] ?? {});
      // The choice reader may have added new options at this level.
      const added = asked ? all.filter(([, source]) => selected.includes(source)) : all;
      const saved = selected.every(uuid => added.some(([id, source]) => source === uuid && draft.items.get(id)));
      const replaced = value?.replaced?.[ownLevel];
      if (!saved || added.length !== selected.length
        || replace && (replaced?.original !== replace || value.added[ownLevel][replaced.replacement] !== selected[0] || draft.items.get(replace))) {
        console.error(`${MODULE_ID} | A native choice was not saved.`, { key, level: ownLevel, selected, replace, value });
        throw new Error(t("CB.NativeItemChoice.AChoiceWasNotSavedOn"));
      }
      createdItemIds.push(...added.map(([id]) => id));
      choices.push({ ownerId, advancementId, selected, replace: replace ?? null });
    }
    await retireReplacedRunes(draft, previousRunes);
    return { createdItemIds, deleted: choices.filter(row => row.replace).length, choices };
  }
}
