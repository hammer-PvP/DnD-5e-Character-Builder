import { advancementError } from "../utils/errors.mjs";
import { byLevelThenName, levelInChoice } from "../utils/option-order.mjs";
import { MODULE_ID } from "../constants.mjs";
import { advancementName } from "../utils/advancement-utils.mjs";
import { SPELL_CHOICE_PROPERTIES } from "../utils/native-advancement-source-rules.mjs";
import { statedSpellAbility, usesRaisedAbility } from "../utils/feature-text.mjs";
import { independentOwner, independentSource, knownSpellNotes } from "../utils/spell-source.mjs";
import { AdvancementService } from "./advancement-service.mjs";
import { CantripAcquisitionService } from "./cantrip-acquisition-service.mjs";
import { featChoiceOptions, ABILITY_SCORES } from "./feat-choice-options.mjs";
import { ManagedFeatureAdvancementBridge } from "./managed-feature-advancement-bridge.mjs";
import { NativeAdvancementSupportService } from "./native-advancement-support-service.mjs";
import { NativeItemChoiceService } from "./native-item-choice-service.mjs";
import { t } from "../utils/i18n.mjs";
import { systemText } from "../utils/system-text.mjs";
import { traitPicture } from "../utils/icon-picker.mjs";

const values = value => Array.from(value ?? []);
/** `item.advancement` of D&D5e is a plain object with indexes, and not a list. */
const advancementsOf = item => Object.values(item?.advancement?.byId ?? {});
/** The abilities that one Advancement lets the player choose for its spells. One ability, or none, is no choice. */
const spellAbilities = row => { const list = values(row.configuration?.spell?.ability); return list.length > 1 ? list : []; };
const firstLevelOf = row => Number(row.level ?? Math.min(...Object.entries(row.configuration?.choices ?? {}).filter(([, step]) => Number(step?.count) > 0).map(([at]) => Number(at)))) || 0;
/** Kept on a feature whose data asks for the ability only at a later level than the one that gives the feature. */
const ABILITY_FLAG = "chosenSpellAbility";
/** The spellcasting ability that the player chose for the spells of a feature. `accepts` can narrow the Advancements that count. */
const chosenAbility = (item, accepts = () => true) => advancementsOf(item).find(row => spellAbilities(row).includes(row.value?.ability) && accepts(row))?.value.ability
  ?? item?.getFlag?.(MODULE_ID, ABILITY_FLAG) ?? null;
const tail = uuid => String(uuid ?? "").split(".").at(-1);
const label = value => value ? game.i18n.localize(value) : "";
/** A step that never answers must not leave the screen waiting forever. */
const STALL_MS = 20000;

const ROOT_TYPES = Object.freeze({ background: "background", species: "race", class: "class" });

/**
 * The background is applied before the species, so that the species sees what the background
 * gave. A feat of the background can still require the species that the player has already
 * chosen. D&D5e looks for prerequisites in the actor's `identifiedItems`: while the background
 * is read or applied, the chosen species is listed there. Nothing is added to the actor.
 */
function expectSpecies(actor, species) {
  const identifier = species?.system?.identifier;
  if (!identifier || !actor.identifiedItems) return () => {};
  const list = items => {
    if (!items.get(`race:${identifier}`)?.size) items.set(identifier, species);
    return items;
  };
  let current = list(actor.identifiedItems);
  // D&D5e assigns a new map whenever it prepares the actor again.
  Object.defineProperty(actor, "identifiedItems", { configurable: true, enumerable: true,
    get: () => current, set: items => { current = list(items); } });
  return () => {
    current.get(identifier)?.delete(species);
    Object.defineProperty(actor, "identifiedItems", { configurable: true, enumerable: true, writable: true, value: current });
  };
}

/**
 * Whether an Advancement belongs to a level that the class does not have yet. D&D5e gives a new class feature
 * every Advancement up to the level before the next step of the level, and the step of a species or a feat counts
 * total character levels: at total level 5, a class of level 1 would also receive what its feature gives at level 4.
 */
export function aheadOfClass(item, level) {
  const { advancementClassLinked: linked, advancementRootItem: root, advancementLevel } = item?.system ?? {};
  return Boolean(linked) && ["class", "subclass"].includes(root?.type) && Number(level) > Number(advancementLevel);
}

/** Take out the steps that D&D5e added too early. The class receives them at its own level. */
function dropEarlySteps(manager) {
  const early = step => step.synthetic && step.type === "forward" && step.flow && aheadOfClass(step.flow.advancement?.item, step.flow.level);
  const { step } = manager;
  const from = manager.steps.indexOf(step) + 1;
  for (let index = manager.steps.length - 1; step && index >= from; index -= 1) if (early(manager.steps[index])) manager.steps.splice(index, 1);
  // The manager already stands on this one, so it passes without doing anything.
  if (step && early(step)) Object.assign(step, { flow: null, automatic: true });
}

/**
 * Reads what a D&D5e AdvancementManager asks and answers it with the player's
 * choices. Questions are recognized by the kind of Advancement, never by a book,
 * class, species or feat. D&D5e still applies every answer.
 *
 * - dry: the manager works on an actor that exists only in memory. Every step is
 *   answered, so the questions of a chosen feat appear as well.
 * - live: the manager works on the draft. A step without a complete answer keeps
 *   the D&D5e window, so nothing is ever skipped silently.
 *
 * `only` names the kinds of Advancement that this screen asks. A step of another
 * kind with something to ask is left out and listed in `deferred`, for the next screen.
 */
export class CreationChoiceSession {
  #hook = null;
  #patched = new WeakSet();
  #abilities = new Map();
  #end = null;
  #forgetSpecies = null;

  constructor(manager, { kind, sources = {}, registry, answers = new Map(), dry = false, only = null, settings = null, level = null,
    onSubclass = null, onGrant = null, species = null, root = null, firstLevel = false, abilities = [] }) {
    Object.assign(this, { manager, kind, sources, registry, dry, settings, level, onSubclass, onGrant, species, root, only: only && new Set(only) });
    // The first level asks nothing that the species itself has just asked.
    this.#abilities = new Map(abilities);
    this.firstLevel = firstLevel;
    this.deferred = [];
    this.answers = answers instanceof Map ? answers : new Map(answers);
    this.questions = new Map();
    this.traits = [];
    this.onStep = null;
    this.onEnd = null;
    this.onError = null;
  }

  attach() {
    if (this.kind === "background") this.#forgetSpecies = expectSpecies(this.manager.clone, this.species);
    // A dry run stops at a step of its own after the last real one, so D&D5e never starts to save it.
    if (this.dry) this.manager.steps.push(this.#end = { type: "forward", flow: null });
    this.#hook = Hooks.on("dnd5e.preAdvancementManagerRender", manager => {
      if (manager !== this.manager) return;
      dropEarlySteps(manager);
      const { step } = manager;
      if (step && step === this.#end) {
        this.onEnd?.();
        return false;
      }
      if (step?.type !== "forward" || !step.flow || this.#patched.has(step.flow)) return;
      this.#patched.add(step.flow);
      const native = step.flow.getAutomaticApplicationValue.bind(step.flow);
      step.flow.getAutomaticApplicationValue = async () => {
        try {
          return await this.#answer(step, native);
        } catch (error) {
          // The manager does not report errors of later steps to its caller.
          if (!this.onError) throw error;
          this.onError(error);
          return new Promise(() => {});
        }
      };
    });
    return this;
  }

  /** Spellcasting abilities that were already asked here, with their answers. */
  get abilities() {
    return this.#abilities;
  }

  detach() {
    if (this.#hook !== null) Hooks.off("dnd5e.preAdvancementManagerRender", this.#hook);
    this.#hook = null;
    this.#forgetSpecies?.();
    this.#forgetSpecies = null;
  }

  async #answer(step, native) {
    this.onStep?.();
    const { flow } = step;
    const { advancement } = flow;
    const base = `${this.#path(advancement.item)}/${advancement.id}/${flow.level}`;
    // D&D5e refused the answer. Show why, and let the player choose again.
    if (step.error) {
      if (!this.dry) return false;
      const question = [...this.questions.values()].find(row => row.base === base);
      if (question) Object.assign(question, { error: step.error.message, complete: false });
      return {};
    }
    const type = advancement._source?.type ?? advancement.type;
    const asked = new Set(this.questions.keys());
    const abilities = new Map(this.#abilities);
    const result = await this[`_${type}`]?.({ advancement, level: flow.level, base });
    // The spellcasting ability is asked beside the spells, whatever the kind of Advancement.
    const elsewhere = this.only && (!this.only.has(type) || [...this.questions.values()].some(question => question.kind === "ability" && !asked.has(question.key)));
    if (elsewhere && this.questions.size > asked.size && !this.#besideChoice(advancement.item)) {
      for (const key of [...this.questions.keys()]) if (!asked.has(key)) this.questions.delete(key);
      this.#abilities = abilities;
      return this.#defer(step);
    }
    if (!result) {
      const value = await native();
      if (value !== false) return value;
      if (elsewhere) return this.#defer(step);
      if (!this.dry) return false;
      this.#ask({ base, key: `${base}/native`, kind: "native", advancement, level: flow.level, count: 0, options: [],
        hint: t("CB.CreationChoice.ThisChoiceOpensInTheD") });
      return {};
    }
    const open = [...this.questions.values()].some(question => question.base === base && !question.complete);
    return open && !this.dry ? false : result;
  }

  /** Leave the step out: D&D5e applies nothing for it now, so nothing has to be taken back later. */
  #defer(step) {
    const { advancement, level } = step.flow;
    this.deferred.push({ itemId: advancement.item.id, advancementId: advancement.id, level });
    step.flow = null;
    step.automatic = true;
    return {};
  }

  /* -------------------------------------------- */
  /*  Where a question comes from                 */
  /* -------------------------------------------- */

  #parent(item) {
    const [parentId, advancementId] = String(item.getFlag?.("dnd5e", "advancementOrigin") ?? "").split(".");
    const parent = parentId ? this.manager.clone.items.get(parentId) : null;
    return parent ? { parent, advancementId } : null;
  }

  /** Stable between one run and the next, unlike the random IDs of the Items. */
  #path(item) {
    const origin = this.#parent(item);
    if (!origin) {
      // A caller that adds one Item names it, so that the same Item can be added twice.
      if (this.root) return this.root;
      // A class level also asks what the species or the background grants at character level 1.
      const kind = Object.keys(ROOT_TYPES).find(key => ROOT_TYPES[key] === item.type);
      return `${kind ?? item.type}:${this.sources[kind] ?? tail(item.getFlag?.("dnd5e", "sourceId"))}`;
    }
    return `${this.#path(origin.parent)}/${origin.advancementId}:${tail(item.getFlag("dnd5e", "sourceId"))}`;
  }

  /** From the background, species or class down to the given Item. */
  chain(item) {
    const origin = this.#parent(item);
    const row = { id: item.id, type: item.type, name: item.name, img: item.img, uuid: item.getFlag?.("dnd5e", "sourceId") ?? null,
      via: origin ? `${this.#path(origin.parent)}/${origin.advancementId}/` : null };
    return origin ? [...this.chain(origin.parent), row] : [row];
  }

  /** Whether the player chose this Item, or the one that brought it, in an answer of this run. A subclass is a stage of its own. */
  #besideChoice(item) {
    const picks = [...this.questions.values()].filter(question => question.kind === "item" && question.itemType !== "subclass");
    return this.root !== null || this.chain(item).some(owner => owner.via
      && picks.some(question => question.selected.includes(owner.uuid) && owner.via === `${(question.origin ?? question.key).split("/").slice(0, -2).join("/")}/`));
  }

  /**
   * The key of a question. When the class is applied, something of the species or the background can still be open:
   * Origin Features did not see it, and there is no way back to it. The question then belongs to the class, so that
   * Class Features shows it and its answer leaves the confirmed origin as it is.
   */
  #place(key, item, answered) {
    if (this.kind !== "class" || this.firstLevel || this.chain(item)[0].type === ROOT_TYPES.class || answered(this.answers.get(key))) return { key };
    return { key: `class:${this.sources.class}/${key}`, origin: key };
  }

  #ask({ base, key: path, kind, advancement, level, count, options, optional = false, preset = [], title = null, hint = "", ...rest }) {
    const open = options.filter(option => !option.reason);
    const required = optional ? 0 : Math.min(count, open.length);
    const valid = saved => [...new Set(saved ?? preset)].filter(value => open.some(option => option.value === value)).slice(0, count);
    const { key, origin } = this.#place(path, advancement.item, saved => kind === "native"
      || (kind === "asi" && saved?.length) || valid(saved).length >= required);
    const selected = valid(this.answers.get(key));
    const question = { base, key, origin, kind, level, count: optional ? count : required, optional, options, selected, title: title ?? this.#title(advancement, rest.trait), advancementId: advancement.id,
      hint: hint || String(advancement.hint ?? ""), owners: this.chain(advancement.item),
      beside: this.#besideChoice(advancement.item), error: "", ...rest };
    question.complete = kind === "native" || !question.error && selected.length >= required;
    this.questions.set(key, question);
    return question;
  }

  /** D&D5e names an untitled Advancement after its own type, which tells the player nothing. */
  #title(advancement, trait) {
    const { item, _source: source } = advancement;
    if (source?.title || source?.name) return systemText(advancementName(advancement));
    if (item.type === ROOT_TYPES[this.kind] && trait) return systemText(globalThis.dnd5e.documents.Trait.traitLabel(trait === "mastery" ? "weapon" : trait, 1));
    return item.name;
  }

  /* -------------------------------------------- */
  /*  One reader per kind of Advancement          */
  /* -------------------------------------------- */

  async _Trait({ advancement, level, base }) {
    const Trait = globalThis.dnd5e.documents.Trait;
    const { configuration } = advancement;
    // Chosen before its level, by a version that offered it too early: it counts now and is not asked again.
    const before = values(advancement.value?.chosen).length;
    if (before && before >= advancement.maxTraits) return { chosen: [] };
    const { selected: owned } = await advancement.actorSelected();
    const { available: slots } = await advancement.unfulfilledChoices(new Set());
    const granted = [];
    const groups = new Map();
    let replacements = 0;
    for (const slot of slots) {
      const keys = values(slot.choices.asSet());
      if (slot.type !== "choice" && keys.length <= 1) {
        if (keys.length) granted.push(keys[0]);
        else replacements += 1;
        continue;
      }
      const id = slot.type === "choice" ? `t${slot.choiceIdx}` : `g${groups.size}`;
      const group = groups.get(id) ?? { id, count: 0, keys: new Set(), pool: slot.type === "choice" ? configuration.choices[slot.choiceIdx].pool : null };
      group.count += 1;
      for (const key of keys) group.keys.add(key);
      groups.set(id, group);
    }
    const chosen = new Set(granted);
    const option = (key, reason = "") => {
      const parts = key.split(":");
      const parent = parts.length > 2 ? parts.slice(0, -1).join(":") : "";
      return { value: key, img: traitPicture(key), label: systemText(Trait.keyLabel(key)) || key, group: parent ? systemText(Trait.keyLabel(parent)) || "" : "",
        reason: reason || (chosen.has(key) ? t("CB.Common.AlreadyChosenHere") : "") };
    };
    const ask = (id, count, keys, pool, title = null) => {
      const options = [...keys].map(key => option(key));
      if (["default", "mastery"].includes(configuration.mode)) {
        // Shown so that the player sees why a listed option cannot be picked.
        options.push(...pool.filter(key => owned.has(key) && !keys.has(key)).map(key => option(key, t("CB.Common.YouAlreadyHaveIt"))));
      }
      options.sort((left, right) => left.group.localeCompare(right.group, game.i18n.lang) || left.label.localeCompare(right.label, game.i18n.lang));
      const open = options.filter(row => !row.reason);
      const waiting = configuration.mode !== "default" && open.length < count;
      if (open.length <= count && !waiting) {
        for (const row of open) { chosen.add(row.value); granted.push(row.value); }
        return count - open.length;
      }
      const question = this.#ask({ base, key: `${base}/${id}`, kind: "trait", mode: configuration.mode, advancement, level, count, options, title,
        // Resilient and the like: the saving throw of the ability that the feat raised.
        preset: count === 1 ? this.#raised(advancement.item).map(value => `saves:${value}`).filter(value => keys.has(value)) : [],
        hint: waiting ? t("CB.CreationChoice.MoreOptionsAppearAsYouChoose") : "",
        trait: configuration.mode === "mastery" ? "mastery" : String(options[0]?.value ?? values(advancement.representedTraits())[0] ?? "").split(":")[0] });
      for (const value of question.selected) chosen.add(value);
      return 0;
    };
    for (const group of groups.values()) {
      const pool = group.pool ? values((await Trait.mixedChoices(group.pool)).asSet()) : [];
      const missing = ask(group.id, group.count, group.keys, pool);
      replacements += missing;
    }
    if (configuration.allowReplacements && replacements > 0) {
      // Same rule as D&D5e: a proficiency that the character already has becomes any other of the same type.
      const types = [...advancement.representedTraits()];
      const keys = new Set(values((await advancement.actorSelected()).available)
        .filter(key => types.includes(key.split(":")[0])));
      ask("r", replacements, keys, [], t("CB.CreationChoice.ReplacementForAProficiencyYouAlready"));
    }
    if (granted.length) this.traits.push({ mode: configuration.mode, keys: granted, owners: this.chain(advancement.item) });
    return { chosen: [...chosen] };
  }

  /** Abilities that the same feat has just raised. */
  #raised(item) {
    return advancementsOf(item).filter(row => row.type === "AbilityScoreImprovement")
      .flatMap(row => Object.keys(row.value?.assignments ?? {}).filter(value => row.value.assignments[value] > 0));
  }

  /**
   * A species feature may offer its spellcasting ability only in the data of a later level, although it is one
   * choice for all of its spells. Ask for it with the species. Returns what was chosen: [item, ability] rows.
   */
  laterAbilities() {
    const rows = [];
    for (const item of this.manager.clone.items) {
      if (this.chain(item)[0].type !== ROOT_TYPES.species) continue;
      const [first] = advancementsOf(item).filter(row => spellAbilities(row).length).sort((left, right) => firstLevelOf(left) - firstLevelOf(right));
      const level = first ? firstLevelOf(first) : 0;
      if (level > 1) rows.push([item, this.#ability({ advancement: first, level, base: `${this.#path(item)}/${first.id}/${level}` })]);
    }
    return rows.filter(([, ability]) => ability);
  }

  #ability({ advancement, level, base, hint = "" }) {
    const abilities = values(advancement.configuration.spell?.ability);
    const { item } = advancement;
    if (abilities.length < 2) return (abilities.length && statedSpellAbility(item)) || abilities[0];
    // One feature uses one spellcasting ability, also when its data asks once per spell.
    const shared = `${this.#path(item)}|${[...abilities].sort().join()}`;
    if (this.#abilities.has(shared)) return this.#abilities.get(shared);
    // Answered at an earlier level, or for another spell of the same feature.
    const known = chosenAbility(item, row => spellAbilities(row).sort().join() === [...abilities].sort().join());
    if (abilities.includes(known)) return known;
    const raised = this.#raised(item).filter(value => abilities.includes(value));
    // "The ability increased by this feat" is no second question: the data only lacks the link.
    if (usesRaisedAbility(item)) {
      if (raised.length === 1) return raised[0];
      if ([...this.questions.values()].some(row => row.kind === "asi" && !row.complete && row.owners.at(-1).id === item.id)) return undefined;
    }
    // Any other feat that raises an ability and grants spells usually ties both together: suggest that ability.
    const question = this.#ask({ base, key: `${base}/ability`, kind: "ability", advancement, level, count: 1, title: t("CB.Common.SpellcastingAbility"), hint,
      preset: raised.length === 1 ? raised : [],
      options: abilities.map(value => ({ value, img: CONFIG.DND5E.abilities[value]?.icon ?? "", label: systemText(label(CONFIG.DND5E.abilities[value]?.label)) || value })) });
    this.#abilities.set(shared, question.selected[0]);
    return question.selected[0];
  }

  async _ItemChoice({ advancement, level, base }) {
    const { configuration } = advancement;
    const count = Number(configuration.choices[level]?.count ?? 0);
    if (!count) {
      // NativeItemChoiceService shows the optional swap of such a level.
      return { selected: [], ability: this.#ability({ advancement, level, base }) };
    }
    const { clone } = this.manager;
    // The same feat can come from two enabled books: offer the one of the preferred source.
    const found = await NativeItemChoiceService.documents(clone, advancement, this.registry);
    const known = found.map(document => this.registry.findOption(document.uuid)).filter(Boolean);
    const preferred = new Set(this.registry.preferOptions(known).map(option => option.uuid));
    // A feat can limit its spells to some schools, or to a property, only in its text.
    const property = SPELL_CHOICE_PROPERTIES[advancement.item.getFlag?.("dnd5e", "sourceId")]?.[advancement.id];
    const rule = NativeAdvancementSupportService.spellChoiceRule(advancement.item, { ...advancement._source, type: "ItemChoice", configuration }, level);
    const documents = found.filter(document => (preferred.has(document.uuid) || !this.registry.findOption(document.uuid))
      && (!rule || NativeAdvancementSupportService.isEligibleSpell(document, rule))
      && (!property || values(document.system.properties).includes(property)));
    // A spell of another source is a separate copy with its own ability and uses. Only the same source blocks it.
    const source = independentOwner(advancement.item, clone)?.id ?? CantripAcquisitionService.classFor(clone, advancement.item);
    const sameSource = item => {
      const other = independentSource(item, clone)?.id ?? CantripAcquisitionService.classFor(clone, item);
      return !source || !other || source === other;
    };
    const owned = new Map(clone.items.filter(item => item.type !== "spell" || sameSource(item)
      && (Number(item.system.level) === 0 || Number(item.system.prepared) === 2))
      .map(item => [`${item.type}:${item.system.identifier}`, this.chain(item)[0].name]));
    const notes = knownSpellNotes(clone);
    const options = documents.map(document => {
      const holder = document.system.prerequisites?.repeatable ? null : owned.get(`${document.type}:${document.system.identifier}`);
      return { value: document.uuid, uuid: document.uuid, label: document.name, img: document.img, group: "", level: levelInChoice(document, configuration),
        note: document.type === "spell" ? notes.get(document.system.identifier) ?? "" : "",
        reason: holder ? t("CB.CreationChoice.YouAlreadyHaveItFrom", { holder })
          : NativeItemChoiceService.unavailable(clone, { owner: advancement.item, id: advancement.id, record: advancement }, document, level) };
    }).sort(byLevelThenName(option => option.level, option => option.label));
    if (new Set(options.map(option => option.level)).size > 1) {
      const spells = documents.every(document => document.type === "spell");
      for (const option of options) option.group = spells ? (option.level ? t("CB.CreationChoice.LevelSpells", { level: option.level }) : t("CB.Common.Cantrips"))
        : option.level ? t("CB.CreationChoice.Level", { level: option.level }) : t("CB.Common.NoLevelPrerequisite");
    }
    const question = this.#ask({ base, key: `${base}/items`, kind: "item", itemType: configuration.type, advancement, level, count, options });
    if (question.count < count) Object.assign(question, { complete: false,
      error: t("CB.CreationChoice.TheEnabledSourcesOfferOnlyOf", { count: question.count, count2: count }) });
    return { selected: question.selected, ability: this.#ability({ advancement, level, base }) };
  }

  async _ItemGrant({ advancement, level, base }) {
    const { configuration } = advancement;
    const items = values(configuration.items);
    const decided = await this.onGrant?.(items.map(item => item.uuid));
    if (decided) return { selected: decided, ability: this.#ability({ advancement, level, base }) };
    const free = items.filter(item => configuration.optional || item.optional);
    let selected = items.map(item => item.uuid);
    if (free.length) {
      const options = (await Promise.all(free.map(async item => ({ item, document: await fromUuid(item.uuid) })))).filter(row => row.document)
        .map(({ item, document }) => ({ value: item.uuid, uuid: item.uuid, label: document.name, img: document.img, group: "", reason: "" }));
      const question = this.#ask({ base, key: `${base}/items`, kind: "item", itemType: "grant", advancement, level, count: options.length, optional: true, options,
        preset: free.filter(item => !item.optional).map(item => item.uuid) });
      selected = selected.filter(uuid => !free.some(item => item.uuid === uuid) || question.selected.includes(uuid));
    }
    // Granted before its level by the same old error: the character has it, so a second copy does not come.
    const early = Object.entries(advancement.value?.added ?? {}).filter(([id]) => this.manager.clone.items.get(id)).map(([, uuid]) => uuid);
    if (early.length) selected = selected.filter(uuid => !early.includes(uuid));
    // On Level Up the spell itself arrives with the answer, so the question names it.
    const names = this.settings && spellAbilities(advancement).length
      ? (await Promise.all(selected.map(uuid => fromUuid(uuid)))).filter(document => document?.type === "spell").map(document => document.name) : [];
    return { selected, ability: this.#ability({ advancement, level, base, hint: names.length ? t("CB.CreationChoice.YouGain", { names: names.join(", ") }) : "" }) };
  }

  async _AbilityScoreImprovement({ advancement, level, base }) {
    if (!advancement.allowFeat) return this.#improvement({ advancement, level, base });
    // Creation has no such step, and only Level Up brings the GM's feat settings.
    if (!this.settings) return null;
    const options = await featChoiceOptions(this.manager.clone, { registry: this.registry, settings: this.settings, level: this.level,
      epic: advancement.isEpicBoon, recommended: advancement.configuration.recommendation });
    const question = this.#ask({ base, key: `${base}/feat`, kind: "item", itemType: "feat", advancement, level, count: 1, options,
      title: advancement.isEpicBoon ? t("CB.Common.EpicBoon") : t("CB.CreationChoice.Feat") });
    if (!question.count) Object.assign(question, { complete: false, error: t("CB.CreationChoice.TheGMSettingsAndTheEnabled") });
    const [selected] = question.selected;
    if (!selected) return { type: null };
    return selected === ABILITY_SCORES ? this.#improvement({ advancement, level, base }) : { type: "feat", uuid: selected };
  }

  #improvement({ advancement, level, base }) {
    const { configuration } = advancement;
    const fixed = Object.fromEntries(Object.entries(configuration.fixed ?? {}).filter(([, value]) => Number(value)));
    const locked = new Set(values(configuration.locked));
    const cap = Number(configuration.cap ?? configuration.points) || configuration.points;
    const { abilities } = this.manager.clone.system;
    const current = key => Number(this.manager.clone.system._source?.abilities?.[key]?.value ?? abilities[key]?.value ?? 0);
    const maximum = key => Math.max(Number(abilities[key]?.max ?? 20), Number(configuration.max ?? 0));
    const { key } = this.#place(`${base}/asi`, advancement.item, saved => saved?.length);
    const assignments = {};
    const options = Object.keys(CONFIG.DND5E.abilities).filter(value => advancement.canImprove(value))
      .map(value => ({ value, label: systemText(label(CONFIG.DND5E.abilities[value].label)), current: current(value),
        notOffered: locked.has(value),
        reason: locked.has(value) ? t("CB.CreationChoice.NotOfferedHere") : current(value) + (fixed[value] ?? 0) >= maximum(value) ? t("CB.CreationChoice.AlreadyAtItsMaximum") : "" }));
    // A character with every offered ability at its maximum has fewer points to place.
    const room = options.filter(row => !row.reason)
      .reduce((sum, row) => sum + Math.min(cap, maximum(row.value) - row.current - (fixed[row.value] ?? 0)), 0);
    const points = Math.min(configuration.points, room);
    for (const value of this.answers.get(key) ?? []) {
      const option = options.find(row => row.value === value && !row.reason);
      const total = Object.values(assignments).reduce((sum, amount) => sum + amount, 0);
      if (!option || total >= points || (assignments[value] ?? 0) >= cap
        || option.current + (assignments[value] ?? 0) + (fixed[value] ?? 0) >= maximum(value)) continue;
      assignments[value] = (assignments[value] ?? 0) + 1;
    }
    // Only one ability is offered: there is nothing to choose.
    const open = options.filter(row => !row.reason);
    if (this.settings && points && open.length === 1 && Math.min(cap, points) === points) assignments[open[0].value] = points;
    const selected = Object.entries(assignments).flatMap(([value, amount]) => Array(amount).fill(value));
    if (configuration.points) {
      const question = this.#ask({ base, key: `${base}/asi`, kind: "asi", advancement, level, count: points, options, cap, fixed,
        maximum: Object.fromEntries(options.map(option => [option.value, maximum(option.value)])) });
      question.selected = selected;
      question.count = points;
      question.complete = selected.length === points;
    } else if (Object.keys(fixed).length) this.fixedAbilities = fixed;
    for (const [value, amount] of Object.entries(fixed)) assignments[value] = (assignments[value] ?? 0) + Number(amount);
    return { type: "asi", assignments };
  }

  async _Size({ advancement, level, base }) {
    const sizes = values(advancement.configuration.sizes);
    if (sizes.length < 2) return null;
    const question = this.#ask({ base, key: `${base}/size`, kind: "size", advancement, level, count: 1, title: t("CB.CreationChoice.Size"),
      options: sizes.map(value => ({ value, label: label(CONFIG.DND5E.actorSizes[value]?.label) || value })) });
    return { size: question.selected[0] ?? sizes[0] };
  }

  async _Subclass({ advancement, level, base }) {
    const { identifier } = advancement.item.system;
    const suggested = advancement.configuration?.suggested;
    if (suggested?.fixed && suggested.uuid) {
      await this.onSubclass?.(suggested.uuid);
      return { uuid: suggested.uuid };
    }
    const options = this.registry.preferOptions(this.registry.allOptionsByType("subclass")
      .filter(option => option.system?.classIdentifier === identifier))
      .map(option => ({ value: option.uuid, uuid: option.uuid, label: option.name, img: option.img, group: "", reason: "" }));
    if (!options.length) return null;
    const question = this.#ask({ base, key: `${base}/subclass`, kind: "item", itemType: "subclass", advancement, level, count: 1, options });
    const [uuid] = question.selected;
    if (uuid) await this.onSubclass?.(uuid);
    // Without an answer the step is left out: D&D5e would look for a subclass without an ID.
    else if (this.dry) return this.#defer(this.manager.step);
    return { uuid };
  }
}

export class CreationChoiceService {
  /**
   * Run one background, species or class on an actor in memory.
   * Nothing is saved: the returned actor is the starting point of the next one.
   */
  static async read(actor, document, kind, { registry, answers, sources, preparedClass = null, species = null }) {
    const data = await AdvancementService.prepareItemData(document, ROOT_TYPES[kind], { registry, preparedClass });
    return this.#run(actor, data, kind, { registry, answers, sources, species });
  }

  /**
   * D&D5e asks some species and background choices only when the character gets
   * its first level, together with the class. An empty class in memory brings
   * those questions forward, to the screen where the species is configured.
   */
  static async readFirstLevel(actor, { registry, answers, sources, abilities = [] }) {
    const data = { name: t("CB.CreationChoice.Level1"), type: "class", system: { identifier: "character-builder-first-level", levels: 1, advancement: {} } };
    const owned = new Set(actor.items.map(item => item.id));
    const { questions, traits, granted } = await this.#run(actor, data, "class", { registry, answers, sources, abilities, firstLevel: true });
    return { questions, traits, items: granted.filter(row => !owned.has(row.id)) };
  }

  static async #run(actor, data, kind, { registry, answers, sources, species = null, abilities = [], firstLevel = false }) {
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const manager = Manager.forNewItem(actor, data, { automaticApplication: true, showVisualizer: false });
    const session = new CreationChoiceSession(manager, { kind, sources, registry, answers, species, abilities, firstLevel, dry: true });
    if (manager.steps.length) await this.drain(manager, session, kind === "class" ? String(data.system?.identifier ?? "") : null);
    if (firstLevel) session.laterAbilities();
    const root = manager.clone.items.find(item => item.type === ROOT_TYPES[kind]);
    // D&D5e finds the Advancements of the species itself through this field, and fills it only when the Item is saved.
    // Without it, what the species gives at level 1 was missing on an actor in memory, and so was its question.
    if (kind === "species" && root) manager.clone.updateSource({ "system.details.race": root.id });
    const granted = this.granted(manager.clone, session);
    return { kind, actor: manager.clone, root, questions: [...session.questions.values()], traits: session.traits,
      fixedAbilities: session.fixedAbilities ?? {}, abilities: session.abilities, granted, items: granted.filter(row => row.owners[0].id === root?.id) };
  }

  /** Keep the answers of `laterAbilities` on the features that will ask for them. */
  static async recordLaterAbilities(draft, options) {
    const rows = new CreationChoiceSession({ clone: draft }, { kind: "species", dry: true, ...options }).laterAbilities();
    if (rows.length) await draft.updateEmbeddedDocuments("Item", rows.map(([item, ability]) => ({ _id: item.id, [`flags.${MODULE_ID}.${ABILITY_FLAG}`]: ability })));
  }

  /**
   * All spells of one feature use the ability that the player chose for it. The data of a spell can leave the
   * ability out; what the data gives is never changed, and neither are spells from before this change.
   */
  static async alignSpellAbilities(draft, beforeItemIds = new Set()) {
    const updates = draft.items.filter(item => item.type === "spell" && !item.system.ability && !beforeItemIds.has(item.id)).flatMap(item => {
      const ability = chosenAbility(draft.items.get(String(item.getFlag("dnd5e", "advancementOrigin") ?? "").split(".")[0]));
      return ability ? [{ _id: item.id, "system.ability": ability }] : [];
    });
    if (updates.length) await draft.updateEmbeddedDocuments("Item", updates);
  }

  /** Items that a background, species or class gave, and where each one came from. */
  static granted(actor, session) {
    return actor.items.map(item => ({ item, owners: session.chain(item) })).filter(({ owners }) => owners.length > 1)
      .map(({ item, owners }) => ({ id: item.id, type: item.type, name: item.name, img: item.img, uuid: owners.at(-1).uuid, owners,
        level: Number(item.system.level ?? 0) }));
  }

  /** Let D&D5e walk through every step of a manager in memory while the session collects the questions. */
  static drain(manager, session, classIdentifier, workflow = "creation") {
    const managed = classIdentifier === null ? null
      : ManagedFeatureAdvancementBridge.begin(manager, { workflow, classIdentifier });
    let timer = null;
    return new Promise((resolve, reject) => {
      const heartbeat = () => {
        clearTimeout(timer);
        timer = setTimeout(() => reject(new Error(t("CB.CreationChoice.DD5eDidNotFinishReading"))), STALL_MS);
      };
      session.onStep = heartbeat;
      session.onError = reject;
      heartbeat();
      session.onEnd = resolve;
      session.attach();
      Promise.resolve(manager.render(true)).catch(reject);
    }).finally(() => {
      clearTimeout(timer);
      session.detach();
      ManagedFeatureAdvancementBridge.end(managed);
      // Choices of new Items that Character Builder asks on its own screens.
      session.managed = [...managed?.removed.values() ?? []].flatMap(rows => Object.values(rows));
      for (const { flow } of manager.steps) if (flow?.rendered) flow.close?.();
    });
  }

  static warn(error) {
    console.error(`${MODULE_ID} | The choices of this source could not be read.`, error);
  }
}
