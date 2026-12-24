import { MODULE_ID } from "../constants.mjs";
import { readAdvancementRecords, writeAdvancementRecords } from "../utils/advancement-utils.mjs";
import { NativeAdvancementModalGuard } from "./native-advancement-modal-guard.mjs";

/**
 * LIMITATION (Phantyr Mecânicas 1.4.0): the Shared Ancestry feat has no native
 * Advancement data. Phantyr configures it in its own window, which opens as soon
 * as an empty copy of the feat reaches an Actor, including a CB draft.
 *
 * CB therefore collects the choices in its own screen. The catalog, the source
 * checks and the resulting Advancements still come from Phantyr's own files; no
 * trait or rule is copied here. A feat that arrives with native Advancements or
 * already configured is never touched, so this file can go once Phantyr ships
 * native data.
 */
const SOURCE_MODULE = "phantyr-mecanicas";
const SETUP_FLAG = "ancestrySetup";
const FIELD = "sourceFeat.ancestry";
const SPELL_ABILITIES = ["int", "wis", "cha"];
const REFERENCE = /<p>@UUID\[[^\]]+\]\{[^}]*\}[^<]*<\/p>$/;

const values = value => Array.isArray(value) ? value : value instanceof Set ? [...value] : Object.values(value ?? {});
const localize = value => value ? game.i18n.localize(value) : "";

export class SharedAncestryService {
  static #source = null;
  static #loadError = null;

  static get active() {
    return game.modules.get(SOURCE_MODULE)?.active === true;
  }

  /** Load Phantyr's catalog. `load` is replaceable so tests need no Phantyr files. */
  static async ready(load = file => import(foundry.utils.getRoute(`modules/${SOURCE_MODULE}/scripts/${file}`))) {
    this.#source = null;
    this.#loadError = null;
    if (!this.active) return;
    try {
      const [catalog, sources, prepare, effects, srd, units] = await Promise.all([
        "ancestry/catalog.mjs", "ancestry/sources.mjs", "ancestry/prepare.mjs",
        "ancestry/native-effects.mjs", "ancestry/srd-6.1.mjs", "dnd5e-units.mjs"
      ].map(file => load(file)));
      const source = { ...catalog, ...sources, ...prepare, ...effects, ...srd, ...units };
      // These files are not a declared API. Refuse a changed shape as a whole.
      const missing = ["speciesFamily", "eligibleProfiles", "resolveProfile", "buildPlan", "extraSkillAdvancement",
        "fieldEffects", "lineageEffects", "guardSrd61Grant", "convertLengthValue"]
        .filter(name => typeof source[name] !== "function");
      if (missing.length || !source.FEAT || !source.EXTRA_SKILL || !source.DRACONIC_ANCESTORS) {
        throw new Error(`Missing: ${missing.join(", ") || "catalog constants"}.`);
      }
      if (source.extraSkillAdvancement()._id !== source.EXTRA_SKILL) throw new Error("Unexpected extra skill Advancement.");
      this.#source = source;
    } catch (error) {
      this.#loadError = error;
      console.error(`${MODULE_ID} | The installed Phantyr Shared Ancestry data could not be read.`, error);
    }
  }

  static #isFeat(item) {
    return this.active && item?.type === "feat"
      && item.system?.identifier === (this.#source?.FEAT ?? "ancestralidade-compartilhada");
  }

  static #records(item) {
    return typeof item.toObject === "function" ? readAdvancementRecords(item) : item.system?.advancement ?? {};
  }

  /** Same condition that makes Phantyr open its window: no setup flag and no Advancement. */
  static #isEmpty(item) {
    return this.#isFeat(item) && !item.flags?.[SOURCE_MODULE]?.[SETUP_FLAG] && !Object.keys(this.#records(item)).length;
  }

  static isPending(item) {
    if (!this.#isFeat(item) || item.flags?.[SOURCE_MODULE]?.[SETUP_FLAG]) return false;
    const records = values(this.#records(item));
    return !records.length || (records.length === 1 && records[0]._id === this.#source?.EXTRA_SKILL
      && !values(records[0].value?.chosen).length);
  }

  /**
   * Give an empty feat the unanswered extra-skill Advancement that every setup
   * contains. It is real source data, and Phantyr no longer sees an empty feat.
   */
  static #placeholder() {
    const data = this.#source.extraSkillAdvancement();
    return { [data._id]: data };
  }

  static prepareCreate(item) {
    if (this.#source && this.#isEmpty(item)) item.updateSource({ "system.advancement": this.#placeholder() });
  }

  /** Same protection for a whole Actor copy. Returns the IDs that were changed. */
  static protectItems(items) {
    if (!this.#source) return [];
    return items.filter(row => this.#isEmpty(row)).map(row => {
      row.system.advancement = this.#placeholder();
      return row._id;
    });
  }

  /** Return a safety backup to the exact source data after its creation hooks have run. */
  static async unprotect(actor, ids) {
    for (const id of ids) await writeAdvancementRecords(actor.items.get(id), {}, { render: false });
  }

  static #feats(actor) {
    return [...actor.items].filter(item => this.#isFeat(item));
  }

  static #family(actor) {
    const species = [...actor.items].filter(item => item.type === "race");
    return species.length === 1 ? this.#source.speciesFamily(species[0].system.identifier) : null;
  }

  static issue(draft) {
    const feats = this.#feats(draft);
    const pending = feats.find(item => this.isPending(item));
    if (pending) return { ownerId: pending.id, title: `${pending.name} — Shared Ancestry choices` };
    if (!this.#source || !draft.getFlag(MODULE_ID, "isDraft")) return null;
    const conflict = feats.find(item => item.flags?.[SOURCE_MODULE]?.[SETUP_FLAG]?.family === this.#family(draft));
    return conflict ? { ownerId: conflict.id, title: `${conflict.name} — choose a trait from another species` } : null;
  }

  /**
   * Phantyr moves some Advancements from the granted trait to the feat. Their
   * absence on the trait is intentional and is not an unfinished choice.
   */
  static movedAdvancementIds(actor, item) {
    const ownerId = String(item?.flags?.dnd5e?.advancementOrigin ?? "").split(".")[0];
    const setup = ownerId ? actor.items.get(ownerId)?.flags?.[SOURCE_MODULE]?.[SETUP_FLAG] : null;
    return setup && setup.resolvedTrait === item.flags?.dnd5e?.sourceId ? new Set(setup.sourceAdvancementIds ?? []) : new Set();
  }

  static async buildContext(draft, registry) {
    const feat = this.#feats(draft).find(item => this.isPending(item));
    if (!feat) return { active: false };
    const context = { active: true, name: feat.name, img: feat.img, error: "", groups: [], fields: [], skills: [], unavailable: 0 };
    try {
      const { options, unavailable } = await this.#options(draft, registry);
      context.unavailable = unavailable;
      context.skills = this.#skillOptions(draft);
      const groups = new Map();
      for (const option of options) {
        const group = groups.get(option.profile.family) ?? { label: option.species.name, items: [] };
        groups.set(option.profile.family, group);
        const blocked = option.fields.some(field => !field.options.length);
        const later = Number(option.profile.rootLevel ?? 0) > this.#level(draft) ? ` — from level ${option.profile.rootLevel}` : "";
        group.items.push({ value: option.profile.id, disabled: blocked,
          label: `${option.trait.name}${later}${blocked ? " — no eligible choice" : ""}` });
        context.fields.push(...option.fields.map(field => ({ ...field, profile: option.profile.id,
          name: `${FIELD}.${option.profile.id}.${field.key}` })));
      }
      context.groups = [...groups.values()];
    } catch (error) {
      context.error = error.message;
    }
    return context;
  }

  static async #options(draft, registry) {
    if (!this.#source) {
      throw new Error(`The installed Phantyr Mecânicas version is not supported for this feat. ${this.#loadError?.message ?? ""}`.trim());
    }
    if (this.#feats(draft).length > 1) throw new Error("Keep only one Shared Ancestry feat on the character.");
    const family = this.#family(draft);
    if (!family) throw new Error("Shared Ancestry needs one species that Phantyr recognizes. Confirm the species first.");
    await registry.load?.();
    const profiles = this.#source.eligibleProfiles(family);
    const resolved = await Promise.allSettled(profiles.map(profile => this.#resolve(profile, draft, registry)));
    const options = resolved.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
    if (!options.length) {
      throw resolved.find(result => result.status === "rejected")?.reason
        ?? new Error("No Shared Ancestry trait is available from the enabled sources.");
    }
    return { options, unavailable: resolved.filter(result => result.status === "rejected").length };
  }

  static async #resolve(profile, draft, registry) {
    const resolved = await this.#source.resolveProfile(profile);
    if (!registry.isUuidAllowed(resolved.grantTraitUuid ?? resolved.trait.uuid)) return null;
    const identifiers = [profile.identifier, resolved.trait.system?.identifier].filter(Boolean);
    if ([...draft.items].some(item => identifiers.includes(item.system?.identifier))) return null;
    return { profile, ...resolved, fields: await this.#fields(profile, resolved, draft, registry) };
  }

  static async #fields(profile, resolved, draft, registry) {
    const fields = [];
    const damage = key => localize(CONFIG.DND5E.damageTypes[key]?.label) || key;
    if (profile.identifier === "draconic-ancestry") {
      fields.push({ key: "dragon", label: "Dragon Ancestor", options: Object.entries(this.#source.DRACONIC_ANCESTORS)
        .map(([value, row]) => ({ value, label: `${row.label} — ${damage(row.damage)}` })) });
    } else if (profile.damageChoice) {
      const types = [...new Set(Object.values(this.#source.DRACONIC_ANCESTORS).map(row => row.damage))];
      fields.push({ key: "damage", label: "Damage Type", options: types.map(value => ({ value, label: damage(value) })) });
    }
    if (profile.mode === "legacy" || profile.chooseAbility) {
      fields.push({ key: "ability", label: "Spellcasting Ability", options: SPELL_ABILITIES
        .map(value => ({ value, label: localize(CONFIG.DND5E.abilities[value]?.label) || value })) });
    }
    for (const [index, advancement] of resolved.advances.entries()) {
      const configuration = advancement.configuration ?? {};
      if (advancement.type === "Trait" && Number(advancement.level ?? 0) <= this.#level(draft)) {
        for (const [row, choice] of values(configuration.choices).entries()) {
          const options = this.#traitOptions(values(choice.pool), draft);
          for (let pick = 0; pick < Number(choice.count ?? 0); pick++) {
            fields.push({ key: `${index}.${row}.${pick}`, label: advancement.name || resolved.trait.name,
              index, level: Number(advancement.level ?? 0), kind: "trait", options });
          }
        }
      } else if (advancement.type === "ItemChoice") {
        for (const [level, choice] of Object.entries(configuration.choices ?? {})) {
          if (Number(level) > this.#level(draft) || !Number(choice?.count)) continue;
          const options = await this.#itemOptions(values(configuration.pool), draft, registry);
          for (let pick = 0; pick < Number(choice.count); pick++) {
            fields.push({ key: `${index}.${level}.${pick}`, label: advancement.name || resolved.trait.name,
              index, level: Number(level), kind: "item", options });
          }
        }
      }
    }
    return fields;
  }

  static #level(draft) {
    return Number(draft.system?.details?.level ?? 0);
  }

  static #skillOptions(draft) {
    return Object.entries(CONFIG.DND5E.skills).filter(([key]) => !Number(draft.system?.skills?.[key]?.value ?? 0))
      .map(([key, row]) => ({ value: `skills:${key}`, label: localize(row.label) || key }))
      .sort((left, right) => left.label.localeCompare(right.label, game.i18n.lang));
  }

  static #traitOptions(pool, draft) {
    const skills = this.#skillOptions(draft);
    if (pool.some(key => !key.startsWith("skills:"))) throw new Error("This trait offers a proficiency that Character Builder cannot list yet.");
    return pool.includes("skills:*") ? skills : skills.filter(row => pool.includes(row.value));
  }

  static async #itemOptions(pool, draft, registry) {
    const owned = new Set([...draft.items].map(item => `${item.type}:${item.system?.identifier}`));
    const documents = await Promise.all(pool.map(row => fromUuid(row.uuid)));
    return documents.filter(document => document && registry.isUuidAllowed(document.uuid)
      && (document.system.prerequisites?.repeatable || !owned.has(`${document.type}:${document.system.identifier}`)))
      .map(document => ({ value: document.uuid, label: document.name }));
  }

  static #selection(option, draft, formData) {
    const answers = new Map();
    const direct = {};
    const picked = [];
    for (const field of option.fields) {
      const value = String(formData.get(`${FIELD}.${option.profile.id}.${field.key}`) ?? "");
      if (!field.options.some(row => row.value === value)) throw new Error(`Choose ${field.label} for ${option.trait.name}.`);
      if (!field.kind) { direct[field.key] = value; continue; }
      picked.push(value);
      const key = `${field.index}.${field.level}`;
      const answer = answers.get(key) ?? { index: field.index, level: field.level, kind: field.kind, values: [] };
      answer.values.push(value);
      answers.set(key, answer);
    }
    const skill = String(formData.get(`${FIELD}.skill`) ?? "");
    if (!this.#skillOptions(draft).some(row => row.value === skill)) throw new Error("Choose the extra skill proficiency for Shared Ancestry.");
    if (new Set([...picked, skill]).size !== picked.length + 1) throw new Error("Choose different proficiencies for Shared Ancestry.");
    if (direct.dragon) direct.damage = this.#source.DRACONIC_ANCESTORS[direct.dragon].damage;
    return { answers: [...answers.values()], skill, ability: direct.ability, damageType: direct.damage, dragon: direct.dragon };
  }

  /** The caller owns the draft snapshot and restores it if this throws. */
  static async apply(draft, registry, formData, { reservationToken = null } = {}) {
    const feat = this.#feats(draft).find(item => this.isPending(item));
    if (!feat) return;
    const { options } = await this.#options(draft, registry);
    const option = options.find(row => row.profile.id === String(formData.get(`${FIELD}.profile`) ?? ""));
    if (!option) throw new Error("Choose a Shared Ancestry trait from another species.");
    const selection = this.#selection(option, draft, formData);
    const { profile, species, trait } = option;
    const randomID = () => foundry.utils.randomID();
    const { convertLengthValue: convertLength } = this.#source;
    const plan = this.#source.buildPlan({ profile, trait: trait.toObject(), advances: option.advances,
      draconicChoices: option.draconicChoices, grantTraitUuid: option.grantTraitUuid, traitIdentifier: trait.system?.identifier,
      ability: selection.ability, damageType: selection.damageType, dragon: selection.dragon, randomID });
    const answers = this.#planAnswers(plan, option, selection);

    // The plan brings its own copy of the extra-skill Advancement. With the
    // unanswered one still there, D&D5e would restore it instead of applying the answer.
    await writeAdvancementRecords(feat, {}, { render: false });
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw new Error("D&D5e AdvancementManager is unavailable.");
    const manager = Manager.forNewAdvancement(draft, feat.id, plan.advancements.map(data =>
      new CONFIG.DND5E.advancementTypes[data.type].documentClass(data, { parent: feat })),
    { automaticApplication: true, showVisualizer: false });
    if (!manager.steps.length) throw new Error("D&D5e did not prepare the Shared Ancestry Advancements.");
    // D&D5e applies answered steps without a window. Choices nested inside a
    // chosen feat keep the native window with the CB skin.
    for (const { flow } of manager.steps) {
      const answer = answers.find(row => row.id === flow?.advancement?.id && row.level === Number(flow.level));
      if (answer) flow.getAutomaticApplicationValue = async () => answer.data;
    }

    const cloneFeat = manager.clone.items.get(feat.id);
    const effects = this.#source.fieldEffects({ profile, species, actor: draft, nativeFields: option.nativeFields, randomID, convertLength });
    cloneFeat.updateSource({
      ...(effects.length ? { effects: [...cloneFeat.toObject().effects, ...effects] } : {}),
      "system.description.value": (feat.system.description?.value ?? "") + this.#reference(plan, option),
      // Phantyr's own record of a finished setup, in the format that it writes.
      [`flags.${SOURCE_MODULE}.${SETUP_FLAG}`]: {
        schema: this.#source.SCHEMA_VERSION, profile: profile.id, family: profile.family, requestedTrait: profile.trait,
        resolvedTrait: plan.selectedTrait ?? trait.uuid, species: species.uuid,
        sourceAdvancementIds: option.sourceAdvancementIds ?? plan.sourceAdvancementIds,
        advancementIds: plan.advancements.map(row => row._id), ability: plan.ability,
        damageType: plan.damageType, dragon: plan.dragon, fieldEffectIds: effects.map(effect => effect._id)
      }
    });
    await this.#run(manager, option.nativeGrant ? this.#source.guardSrd61Grant(manager, feat.id, plan.advancements[0]._id, {
      ...option.nativeGrant, prepareEffects: data => this.#source.lineageEffects(data, { profile, randomID, convertLength })
    }) : null, reservationToken);
    this.#verify(draft, feat.id, answers);
  }

  static #planAnswers(plan, option, selection) {
    // buildPlan keeps source order: optional root grant, the imported Advancements, then its own additions.
    const start = option.profile.mode === "species-field" && !plan.selectedTrait ? 0 : 1;
    const answers = selection.answers.map(answer => {
      const target = plan.advancements[start + answer.index];
      if (target?.type !== option.advances[answer.index].type) throw new Error("The Phantyr ancestry plan has an unexpected order.");
      return { id: target._id, level: answer.level, kind: answer.kind, values: answer.values,
        data: answer.kind === "trait" ? { chosen: answer.values } : { selected: answer.values } };
    });
    answers.push({ id: this.#source.EXTRA_SKILL, level: 0, kind: "trait", values: [selection.skill], data: { chosen: [selection.skill] } });
    return answers;
  }

  static #reference(plan, { profile, species, trait, grantTraitUuid }) {
    const escape = foundry.utils.escapeHTML;
    const dragon = plan.dragon ? `${this.#source.DRACONIC_ANCESTORS[plan.dragon].label} — ` : "";
    const damage = plan.damageType ? ` (${escape(dragon)}${escape(localize(CONFIG.DND5E.damageTypes[plan.damageType].label))})` : "";
    return `<p>@UUID[${plan.selectedTrait ?? grantTraitUuid ?? profile.trait}]{${escape(species.name)} — ${escape(trait.name)}}${damage}</p>`;
  }

  static async #run(manager, grant, reservationToken) {
    let failure = null;
    const hooks = [["dnd5e.advancementCreateItemData", Hooks.on("dnd5e.advancementCreateItemData", (advancement, item) => {
      // The PHB limits some traits to their own species. This feat grants exactly
      // those traits to another one, so the character's copy drops that limit.
      if (advancement?.actor !== manager.clone || item.system.type?.value !== "race") return;
      if (values(item.toObject().system.prerequisites?.items).length) item.updateSource({ "system.prerequisites.items": [] });
    })]];
    if (grant) hooks.push(
      ["dnd5e.advancementCreateItemData", Hooks.on("dnd5e.advancementCreateItemData", grant.prepare)],
      ["dnd5e.preAdvancementManagerComplete", Hooks.on("dnd5e.preAdvancementManagerComplete", completed => {
        if (completed !== manager) return;
        try { grant.check(); } catch (error) { failure = error; return false; }
      })]
    );
    try {
      const result = await NativeAdvancementModalGuard.run(manager, { reservationToken });
      if (failure) throw failure;
      if (!result.completed) throw new Error("The Shared Ancestry Advancement was cancelled.");
    } finally {
      for (const [event, id] of hooks) Hooks.off(event, id);
    }
  }

  static #verify(draft, featId, answers) {
    const feat = draft.items.get(featId);
    const records = feat ? readAdvancementRecords(feat) : {};
    const complete = feat?.flags?.[SOURCE_MODULE]?.[SETUP_FLAG] && answers.every(answer => {
      const value = records[answer.id]?.value;
      const saved = answer.kind === "trait" ? values(value?.chosen) : Object.values(value?.added?.[answer.level] ?? {});
      return answer.values.every(row => saved.includes(row));
    });
    if (!complete) throw new Error("The Shared Ancestry choices were not saved completely.");
  }

  /** Undo a finished setup on a creation draft, so that the choice opens again. */
  static async reset(draft, { reservationToken = null } = {}) {
    const feat = this.#feats(draft).find(item => item.flags?.[SOURCE_MODULE]?.[SETUP_FLAG]);
    if (!feat || !this.#source) return false;
    const setup = feat.flags[SOURCE_MODULE][SETUP_FLAG];
    const Manager = globalThis.dnd5e.applications.advancement.AdvancementManager;
    for (const id of [...setup.advancementIds].reverse()) {
      const manager = Manager.forDeletedAdvancement(draft, feat.id, id, { automaticApplication: true, showVisualizer: false });
      if (manager.steps.length) await this.#run(manager, null, reservationToken);
    }
    const effectIds = (setup.fieldEffectIds ?? []).filter(id => feat.effects.has(id));
    if (effectIds.length) await feat.deleteEmbeddedDocuments("ActiveEffect", effectIds);
    await writeAdvancementRecords(feat, this.#placeholder(), { render: false });
    await feat.update({
      "system.description.value": String(feat.system.description?.value ?? "").replace(REFERENCE, ""),
      [`flags.${SOURCE_MODULE}.${SETUP_FLAG}`]: new foundry.data.operators.ForcedDeletion()
    });
    return true;
  }

  static configured(draft) {
    const feat = this.#feats(draft).find(item => item.flags?.[SOURCE_MODULE]?.[SETUP_FLAG]);
    return feat ? { name: feat.name, img: feat.img } : null;
  }
}
