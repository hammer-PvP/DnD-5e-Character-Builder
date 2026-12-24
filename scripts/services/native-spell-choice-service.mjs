import { MODULE_ID } from "../constants.mjs";
import { advancementName, readAdvancementRecords } from "../utils/advancement-utils.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { ManagedAdvancementRegistry } from "./managed-advancement-registry.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";

const HANDLER = "native-spell-choice";
const FIELD = "levelUp.nativeSpell";

/**
 * LIMITATION (Phantyr Mecânicas 1.4.0): the rules allow one Legacy spell swap per
 * class level, but the data opens one on every Legacy feature that the character
 * has. CB therefore shows a single swap for the group. It changes nothing once
 * the data opens only one.
 */
const SHARED_SWAP = /^legado-ancestral-/;

const values = value => Array.from(value ?? []);

/**
 * Class spell choices with a closed list of spells and an optional swap on later
 * levels. CB shows them in Spells & Features and D&D5e's own Advancement applies
 * the answer to the draft, so the Items and the history are the native ones.
 */
export class NativeSpellChoiceService {
  static #records(draft, cls, level) {
    const classIdentifier = String(cls?.system?.identifier ?? "");
    const rows = [];
    for (const owner of draft.items) {
      if (!["class", "subclass", "feat"].includes(owner.type)) continue;
      if (owner.id !== cls.id && CantripAcquisitionService.classFor(draft, owner) !== classIdentifier) continue;
      for (const [id, record] of Object.entries(readAdvancementRecords(owner))) {
        const choice = record.configuration?.choices?.[level];
        if (!choice || ManagedAdvancementRegistry.descriptor(record, { owner, classIdentifier })?.handler !== HANDLER) continue;
        rows.push({ owner, id, key: `${owner.id}.${id}`, record, choice });
      }
    }
    return rows;
  }

  static async #options(row, registry, excluded) {
    const documents = await Promise.all(values(row.record.configuration.pool)
      .map(entry => typeof entry === "string" ? entry : entry?.uuid)
      .filter(uuid => uuid && registry.isUuidAllowed(uuid)).map(uuid => fromUuid(uuid)));
    return documents.filter(document => document?.type === "spell" && !excluded.has(document.system.identifier))
      .map(document => ({ value: document.uuid, uuid: document.uuid, name: document.name, img: document.img,
        identifier: document.system.identifier, level: Number(document.system.level ?? 0) }))
      .sort((left, right) => left.name.localeCompare(right.name, game.i18n.lang));
  }

  /** Current spells of this choice that came from an earlier level. Swapped ones are no longer on the draft. */
  static #existing(draft, { record }, level) {
    return Object.entries(record.value?.added ?? {}).filter(([added]) => Number(added) < level)
      .flatMap(([, entries]) => Object.keys(entries ?? {})).map(id => draft.items.get(id)).filter(Boolean);
  }

  static async buildContext(draft, cls, registry, level) {
    const context = { active: false, complete: true, sections: [], swaps: [] };
    const swaps = new Map();
    for (const row of this.#records(draft, cls, level)) {
      const { record, choice, owner, key } = row;
      const spellLevel = Number(record.configuration.restriction.level);
      const known = spellLevel === 0 ? CantripAcquisitionService.known(draft, cls) : new Set([...draft.items]
        .filter(item => item.type === "spell" && item.getFlag?.("dnd5e", "advancementOrigin") === key)
        .map(item => item.system.identifier));
      const options = await this.#options(row, registry, known);
      const noun = spellLevel === 0 ? "Cantrip" : "Spell";
      const title = advancementName(record, owner.name);
      const count = Object.keys(record.value?.added?.[level] ?? {}).length ? 0 : Number(choice.count ?? 0);
      if (count) {
        context.sections.push({ key, title, count, items: options, field: `${FIELD}.add.${key}`,
          note: `Choose ${count} new ${noun.toLowerCase()}${count === 1 ? "" : "s"} for level ${level}.`,
          error: options.length < count ? `The enabled sources offer only ${options.length} of the ${count} required.` : "" });
      }
      if (!choice.replacement || record.value?.replaced?.[level]) continue;
      const existing = this.#existing(draft, row, level);
      if (!existing.length || !options.length) continue;
      const shared = SHARED_SWAP.test(owner.system?.identifier ?? "");
      const id = shared ? "shared" : key;
      const swap = swaps.get(id) ?? { id, removeField: `${FIELD}.${id}.remove`, addField: `${FIELD}.${id}.with`,
        title: shared ? "Optional Legacy Spell Swap" : `Optional ${noun} Swap — ${title}`,
        note: `Gaining ${cls.name} level ${level} lets you swap ${shared ? "one Legacy spell for another of the same level" : `one ${noun.toLowerCase()} from this list for another`}. Leave it blank to keep what you have.`,
        existing: [], options: [] };
      swap.existing.push(...existing.map(item => ({ value: `${key}|${item.id}`, name: item.name, level: spellLevel })));
      swap.options.push(...options.map(option => ({ ...option, value: `${key}|${option.uuid}`, level: spellLevel })));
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
    const identifiers = [];
    for (const section of context.sections) {
      const selected = [...new Set(formData.getAll(section.field).map(String))];
      const options = selected.map(uuid => section.items.find(row => row.uuid === uuid));
      if (section.error) throw new Error(`${section.title}: ${section.error}`);
      if (options.length !== section.count || options.includes(undefined)) {
        throw new Error(`Choose exactly ${section.count} for ${section.title}.`);
      }
      answer(section.key).selected.push(...selected);
      identifiers.push(...options.map(row => row.identifier));
    }
    for (const swap of context.swaps) {
      const remove = String(formData.get(swap.removeField) ?? "");
      const add = String(formData.get(swap.addField) ?? "");
      if (!remove && !add) continue;
      if (!remove || !add) throw new Error(`Choose both sides of ${swap.title}, or leave both blank.`);
      const original = swap.existing.find(row => row.value === remove);
      const option = swap.options.find(row => row.value === add);
      const [key, originalId] = remove.split("|");
      if (!original || !option || !add.startsWith(`${key}|`)) throw new Error(`The spells chosen for ${swap.title} do not match.`);
      // D&D5e records the first new Item as the one that takes the place of the original.
      Object.assign(answer(key), { replace: originalId, selected: [option.uuid, ...answer(key).selected] });
      identifiers.push(option.identifier);
    }
    if (new Set(identifiers).size !== identifiers.length) throw new Error("Choose each new spell only once.");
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
      if (!flow) throw new Error("D&D5e did not prepare a spell choice of this level.");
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
    const result = await NativeAdvancementModalGuard.run(manager, { reservationToken });
    if (!result.completed) throw new Error("The spell choices were cancelled.");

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
        console.error(`${MODULE_ID} | A native spell choice was not saved.`, { key, level, selected, replace, value });
        throw new Error("A spell choice was not saved on the draft.");
      }
      createdItemIds.push(...added.map(([id]) => id));
      choices.push({ ownerId, advancementId, selected, replace: replace ?? null });
    }
    return { createdItemIds, deleted: choices.filter(row => row.replace).length, choices };
  }
}
