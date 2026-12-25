import { MODULE_ID } from "../constants.mjs";
import { advancementName, readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { ManagedAdvancementRegistry } from "./managed-advancement-registry.mjs";
import { MixtureLockService } from "./mixture-lock-service.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";
import { acceptsClassSpell } from "./warcraft-content-compatibility.mjs";
import { isWarcraftRune, retireReplacedRunes } from "./warcraft-runeforging-service.mjs";

const HANDLER = "native-item-choice";
const FIELD = "levelUp.nativeChoice";

/**
 * LIMITATION (Phantyr Mecânicas 1.4.0): the rules allow one Legacy spell swap per
 * class level, but the data opens one on every Legacy feature that the character
 * has. CB therefore shows a single swap for the group. It changes nothing once
 * the data opens only one.
 */
const SHARED_SWAP = /^legado-ancestral-/;

const values = value => Array.from(value ?? []);
const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * Class choices of spells, features or items with an optional swap on later
 * levels. CB shows them in Spells & Features and D&D5e's own Advancement applies
 * the answer to the draft, so the Items and the history are the native ones.
 */
export class NativeItemChoiceService {
  static #records(draft, cls, level) {
    const classIdentifier = String(cls?.system?.identifier ?? "");
    const rows = [];
    for (const owner of draft.items) {
      if (!["class", "subclass", "feat"].includes(owner.type)) continue;
      if (owner.id !== cls.id && CantripAcquisitionService.classFor(draft, owner) !== classIdentifier) continue;
      for (const [id, record] of Object.entries(readAdvancementRecords(owner))) {
        const choice = record.configuration?.choices?.[level];
        if (!choice || ManagedAdvancementRegistry.descriptor(record, { owner, classIdentifier })?.handler !== HANDLER) continue;
        // D&D5e prepares no step for a choice restricted to the original class or to a multiclass.
        if (owner.advancement?.byId?.[id]?.appliesToClass === false) continue;
        rows.push({ owner, id, key: `${owner.id}.${id}`, record, choice });
      }
    }
    return rows;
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
    if (MixtureLockService.locked(owner, id, record, level, document.uuid)) return "Requires a higher class level";
    if (document.type === "spell") return "";
    const result = document.system.assertPrerequisites?.(draft, { level }) ?? true;
    return result === true ? "" : values(result).join(" ") || "Prerequisite not met";
  }

  static async #options(draft, cls, row, registry, level) {
    const { record, key } = row;
    const { type } = record.configuration;
    const cantrips = type === "spell" && Number(record.configuration.restriction.level) === 0;
    // A spell of another feature may repeat; a feature or an Item that the character has may not.
    const known = cantrips ? CantripAcquisitionService.known(draft, cls) : new Set([...draft.items]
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
          level: Number(spell ? document.system.level ?? 0 : 0), reason: this.unavailable(draft, row, document, level), document };
      })
      .sort((left, right) => left.name.localeCompare(right.name, game.i18n.lang));
  }

  /** Current Items of this choice that came from an earlier level. Swapped ones are no longer on the draft. */
  static #existing(draft, { record }, level) {
    return Object.entries(record.value?.added ?? {}).filter(([added]) => Number(added) < level)
      .flatMap(([, entries]) => Object.keys(entries ?? {})).map(id => draft.items.get(id)).filter(Boolean);
  }

  static #noun({ type, restriction }) {
    if (type === "spell") return Number(restriction.level) === 0 ? "Cantrip" : "Spell";
    const label = CONFIG.DND5E.featureTypes?.[restriction?.type]?.subtypes?.[restriction?.subtype];
    return label ? game.i18n.localize(label) : "Option";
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

  static async buildContext(draft, cls, registry, level) {
    const context = { active: false, complete: true, sections: [], swaps: [] };
    const swaps = new Map();
    for (const row of this.#records(draft, cls, level)) {
      const { record, choice, owner, key } = row;
      const { configuration } = record;
      const spellLevel = configuration.type === "spell" ? Number(configuration.restriction.level) : 0;
      const options = await this.#options(draft, cls, row, registry, level);
      const noun = this.#noun(configuration);
      const kind = spellLevel ? `Level ${spellLevel}` : noun;
      const title = advancementName(record, owner.name);
      const count = Object.keys(record.value?.added?.[level] ?? {}).length ? 0 : Number(choice.count ?? 0);
      if (count) {
        const available = options.filter(option => !option.reason).length;
        context.sections.push({ key, title, count, kind, items: options, field: `${FIELD}.add.${key}`,
          note: `Choose ${plural(count, `new ${noun.toLowerCase()}`)} for level ${level}.`,
          error: available < count ? `The enabled sources offer only ${available} of the ${count} required.` : "" });
      }
      if (!choice.replacement || record.value?.replaced?.[level]) continue;
      const existing = this.#existing(draft, row, level);
      if (!existing.length || !options.length) continue;
      const shared = SHARED_SWAP.test(owner.system?.identifier ?? "");
      const id = shared ? "shared" : key;
      const swap = swaps.get(id) ?? { id, kind, removeField: `${FIELD}.${id}.remove`, addField: `${FIELD}.${id}.with`,
        title: shared ? "Optional Legacy Spell Swap" : `Optional ${noun} Swap${noun === title ? "" : ` — ${title}`}`,
        note: `Gaining ${cls.name} level ${level} lets you swap ${shared ? "one Legacy spell for another of the same level" : `one ${noun.toLowerCase()} for another`}. Leave it blank to keep what you have.`,
        existing: [], options: [] };
      swap.existing.push(...await Promise.all(existing.map(item => this.#describe({ value: `${key}|${item.id}`, name: item.name, img: item.img,
        uuid: item.getFlag?.("dnd5e", "sourceId") ?? item.uuid, level: spellLevel }, item))));
      swap.options.push(...await Promise.all(options.map(({ document, ...option }) =>
        this.#describe({ ...option, value: `${key}|${option.uuid}`, level: spellLevel }, document))));
      swaps.set(id, swap);
    }
    context.swaps = [...swaps.values()];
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
        throw new Error(`Choose exactly ${section.count} for ${section.title}.`);
      }
      answer(section.key).selected.push(...selected);
      picks.push(...options.map(row => row.pick));
    }
    for (const swap of context.swaps) {
      const remove = String(formData.get(swap.removeField) ?? "");
      const add = String(formData.get(swap.addField) ?? "");
      if (!remove && !add) continue;
      if (!remove || !add) throw new Error(`Choose both sides of ${swap.title}, or leave both blank.`);
      const original = swap.existing.find(row => row.value === remove);
      const option = swap.options.find(row => row.value === add);
      const [key, originalId] = remove.split("|");
      if (!original || !option || option.reason || !add.startsWith(`${key}|`)) throw new Error(`The two sides of ${swap.title} do not match.`);
      // D&D5e records the first new Item as the one that takes the place of the original.
      Object.assign(answer(key), { replace: originalId, selected: [option.uuid, ...answer(key).selected] });
      picks.push(option.pick);
    }
    if (new Set(picks).size !== picks.length) throw new Error("Choose each new option only once.");
    return answers;
  }

  /** The caller owns the draft snapshot and restores it if this throws. Returns the created Item IDs. */
  static async apply(draft, cls, registry, formData, level, { reservationToken = null } = {}) {
    const answers = this.#answers(await this.buildContext(draft, cls, registry, level), formData);
    if (!answers.size) return { createdItemIds: [], deleted: 0, choices: null };
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw new Error("D&D5e AdvancementManager is unavailable.");
    const manager = new Manager(draft, { automaticApplication: true, showVisualizer: false });
    for (const [key, answer] of answers) {
      const [ownerId, advancementId] = key.split(".");
      const flow = Manager.flowsForLevel(manager.clone.items.get(ownerId), level)
        .find(row => row.advancement?.id === advancementId);
      if (!flow) throw new Error("D&D5e did not prepare a choice of this level.");
      const { ability } = flow.advancement.configuration.spell ?? {};
      let answered = false;
      // Answered once: if D&D5e rejects the answer, its window shows the reason instead of trying it forever.
      flow.getAutomaticApplicationValue = async () => {
        if (answered) return false;
        answered = true;
        return { ...answer, ability: flow.advancement.value?.ability || values(ability)[0] };
      };
      manager.steps.push({ type: "forward", flow });
    }
    const previousRunes = draft.items.filter(isWarcraftRune);
    const result = await NativeAdvancementModalGuard.run(manager, { reservationToken });
    if (!result.completed) throw new Error("The choices were cancelled.");

    const createdItemIds = [];
    const choices = [];
    for (const [key, { selected, replace }] of answers) {
      const [ownerId, advancementId] = key.split(".");
      const { value } = readAdvancementRecords(draft.items.get(ownerId))[advancementId] ?? {};
      const added = Object.entries(value?.added?.[level] ?? {});
      const saved = selected.every(uuid => added.some(([id, source]) => source === uuid && draft.items.get(id)));
      const replaced = value?.replaced?.[level];
      if (!saved || added.length !== selected.length
        || replace && (replaced?.original !== replace || value.added[level][replaced.replacement] !== selected[0] || draft.items.get(replace))) {
        console.error(`${MODULE_ID} | A native choice was not saved.`, { key, level, selected, replace, value });
        throw new Error("A choice was not saved on the draft.");
      }
      createdItemIds.push(...added.map(([id]) => id));
      choices.push({ ownerId, advancementId, selected, replace: replace ?? null });
    }
    await retireReplacedRunes(draft, previousRunes);
    return { createdItemIds, deleted: choices.filter(row => row.replace).length, choices };
  }
}
