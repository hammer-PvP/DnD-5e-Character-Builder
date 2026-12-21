import { ContentSourceService } from "./content-source-service.mjs";

const WOW = "dnd-world-warcraft";
const SPELLS = WOW + ".spells";
const ORIGIN = "Compendium." + WOW + ".";
const source = row => row?.flags?.dnd5e?.sourceId || row?._stats?.compendiumSource || row?.uuid || "";
export function warcraftPackEnabled(packId) {
  if (!globalThis.game?.modules?.get?.(WOW)?.active) return false;
  const pack = game.packs?.get?.(packId);
  return !!pack && ContentSourceService.isPackEnabled(pack);
}

// Only three progressions have exclusive spell lists. Source document IDs also
// work with localized descriptions. No aliasing of the Wizard's Evoker school.
const heroes = {
  "death-knight": ["paladin", ORIGIN+"classes.Item.wowpdnOathEbonBl"],
  "demon-hunter": ["ranger", ORIGIN+"classes.Item.wowrngDemonHunte"],
  evoker: ["sorcerer", "Compendium.dnd-players-handbook.classes.Item.phbscrDraconicSo"]
};
const exclusive = new Map([
  ["wowsplArcanePuls","nightborne-elf"], ["wowsplEntropEmbr","void-elf"]
]);
for (const [identity, spells] of Object.entries({
  "death-knight": "Bonestorm0 ChainsIce0 DeathDecay DeathGrip0 Frostscyth LeechiStri RemorsWint RuneStrike ScourgStri VampirBloo",
  "demon-hunter": "ChaosNova0 CollapStar ConsumSoul DemonSpike EyeBeam000 FelRush000 FieryBrand InfernStri Metamorpho SigilChain SigilFlame SoulReap00 ThrowGlaiv",
  evoker: "AzureStrik AzureSweep BlisteScal BreathEons DreamBreat DreamFligh EbonMight0 Emberstorm EmeralBlos Eruption00 LayWaste00 LivingFlam Rescue0000 ShatteStar TimeDilati Upheaval00"
})) for (const id of spells.split(" ")) exclusive.set("wowspl"+id,identity);

export function heroSubclass(variant, uuid) {
  return Boolean(uuid && (uuid===variant?.subclass ||
    (variant?.identifier==="evoker" && variant.subclass===heroes.evoker[1] &&
     uuid==="Compendium.dnd5e.classes24.Item.phbscrDraconicSo")));
}

export function hasHeroProgression(actor, key) {
  const [identifier, subclass] = heroes[key];
  const items = Array.from(actor?.items ?? []);
  const cls = items.find(i => i.type === "class" && i.system?.identifier === identifier);
  if (!cls || (key === "evoker" && cls.flags?.[WOW]?.heroClass !== key)) return false;
  return items.some(i => i.type === "subclass" && i.system?.classIdentifier === identifier && heroSubclass({identifier:key,subclass},source(i)));
}

export function eligibleWarcraftSpell(actor, spell) {
  const uuid = source(spell);
  if (spell?.packCollection !== SPELLS && !uuid.startsWith(ORIGIN+"spells.Item.")) return true;
  if (!game.modules?.get?.(WOW)?.active) return true; // Do not purge historical grants on deactivation.
  const id = uuid.split(".").at(-1) || spell.id || spell._id;
  let key = exclusive.get(id);
  if (!key) {
    const description = String(spell.system?.description?.value ?? "").replace(/<[^>]*>/g," ").trim();
    const match = /^Prerequisite:\s*([^\n]+?)(?:\s{2,}|$)/i.exec(description);
    if (!match) return true;
    key = match[1].trim().toLowerCase().replace(/ subclass$/,"").replaceAll(" ","-");
    if (["mage","priest","hunter","shaman","warrior"].includes(key)) return true;
  }
  if (Object.hasOwn(heroes,key)) return hasHeroProgression(actor,key);
  if (!["void-elf","nightborne-elf"].includes(key)) return false;
  const raceId = key === "void-elf" ? "wowsptVoidElf000" : "wowsptNightborne";
  return Array.from(actor?.items ?? []).some(i => source(i) === ORIGIN+"origins.Item."+raceId);
}

// Only filter open, class-list choices. Explicit grant pools can deliberately
// supply a spell outside the ordinary class list.
export function classSpellChoice(config) {
  return config?.allowDrops === true && config.type === "spell"
    && Array.from(config.restriction?.list ?? []).some(id => String(id).startsWith("class:"));
}

export function unavailableWarcraftSpells(actor) {
  if (!warcraftPackEnabled(SPELLS)) return [];
  return Array.from(exclusive.keys(),id=>ORIGIN+"spells.Item."+id)
    .filter(uuid=>!eligibleWarcraftSpell(actor,{uuid}));
}

export function acceptsClassSpell(actor,doc,configuration) {
  return !classSpellChoice(configuration) || eligibleWarcraftSpell(actor,doc);
}

// Temporary source gaps. Resolve the *missing* identifiers through the current
// enabled item catalog. A native registration wins, even after a partial update.
const extensions = {
  wizard: {"create-food-and-water":3,"flame-strike":5,"heroes-feast":6},
  cleric: {"mind-sliver":0,blur:2,levitate:2,haste:3,"summon-undead":3,"dominate-person":5,"dominate-monster":8}
};
export function classListOptions(list, registry, key, type="class", actor) {
  if (!list) return [];
  const native = Array.from(list.indexes ?? []);
  const ids = new Set(native.map(row=>row.system?.identifier).filter(Boolean));
  const gaps = type === "class" && Object.hasOwn(extensions,key) ? extensions[key] : null;
  const rows = typeof registry.spellListCandidates === "function" ? [...registry.spellListCandidates(list)]
    : [...ids].map(id => registry.preferredOption("spell",id)).filter(Boolean);
  if (gaps && warcraftPackEnabled(SPELLS)) {
    for (const [id,level] of Object.entries(gaps)) {
      if (ids.has(id)) continue;
      const documents = registry.optionsForKey?.("spell",id) ?? [registry.preferredOption("spell",id)];
      for (const doc of documents) if (doc && Number(doc.system?.level) === level) rows.push(doc);
    }
  }
  // Also protect equivalent copies in other enabled packs when the list is
  // populated by an exclusive Warcraft record.
  const denied = new Set(native.filter(r=>!eligibleWarcraftSpell(actor,r)).map(r=>r.system?.identifier));
  for (const row of rows) if (!eligibleWarcraftSpell(actor,row)) denied.add(row.identifier ?? row.system?.identifier);
  denied.delete(undefined);
  return rows.filter(row=>!denied.has(row.identifier ?? row.system?.identifier));
}

export function preferredClassSpells(list,registry,key,actor) {
  const choices = classListOptions(list,registry,key,"class",actor);
  return registry.preferOptions?.(choices) ?? choices;
}

const featGaps = new Map([["wowftFingersFros","fingers-of-frost"],["wowftHotStreak00","hot-streak"]]);
export function missingFeatLevel(item) {
  const uuid = source(item);
  if (!uuid.startsWith(ORIGIN+"feats.Item.") || item.system?.prerequisites?.level != null) return null;
  const expected = featGaps.get(uuid.split(".").at(-1));
  if (!expected || item.system?.identifier !== expected || item.system?.type?.subtype !== "general") return null;
  return warcraftPackEnabled(WOW+".feats") ? 4 : null;
}
