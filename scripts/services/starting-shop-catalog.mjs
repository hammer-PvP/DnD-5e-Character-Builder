import { CURRENCY_CP } from "../constants.mjs";

// Only the optional creation shop uses this order. Starting packages, grants
// and other selectors still use the source rules of the referring document.
const SHOP_PACKS = ["dnd-players-handbook.equipment", "dnd5e.equipment24"];

// Positive-price root equipment shared by the 2024 PHB and SRD 5.2.
// Keys are stable across translations. Never infer eligibility from the name,
// broad D&D5e subtypes (Rope is a trinket) or decoration on an item icon.
const stock = new Map();
function include(type, categories, identifiers) {
  for (const identifier of identifiers.split(" ")) {
    stock.set(type + ":" + identifier, { type, identifier, categoryIds: categories.split(" ") });
  }
}

include("weapon", "weapons weapons-simple weapons-simple-melee",
  "club dagger greatclub handaxe javelin light-hammer mace quarterstaff sickle spear");
include("weapon", "weapons weapons-simple weapons-simple-ranged", "dart light-crossbow shortbow sling");
include("weapon", "weapons weapons-martial weapons-martial-melee",
  "battleaxe flail glaive greataxe greatsword halberd lance longsword maul morningstar pike rapier scimitar shortsword trident war-pick warhammer whip");
include("weapon", "weapons weapons-martial weapons-martial-ranged",
  "blowgun hand-crossbow heavy-crossbow longbow musket pistol");
include("equipment", "armor armor-light", "leather-armor padded-armor studded-leather-armor");
include("equipment", "armor armor-medium", "breastplate chain-shirt half-plate-armor hide-armor scale-mail");
include("equipment", "armor armor-heavy", "chain-mail plate-armor ring-mail splint-armor");
include("equipment", "armor armor-shields", "shield");

include("equipment", "adventuring-gear adventuring-general",
  "bell climbers-kit clothes-fine clothes-travelers costume grappling-hook ink-pen lamp lantern-bullseye lantern-hooded net robe signal-whistle tinderbox");
include("loot", "adventuring-gear adventuring-general",
  "bedroll blanket block-and-tackle book crowbar ladder lock magnifying-glass map mirror paper parchment perfume pole ram-portable shovel spikes-iron spyglass string tent");
include("consumable", "adventuring-gear adventuring-consumable",
  "acid alchemists-fire antitoxin ball-bearings caltrops candle chain healers-kit holy-water hunting-trap ink manacles oil poison-basic rations rope torch");
include("consumable", "ammunition", "arrows bolts bullets-firearm bullets-sling needles");
include("container", "containers",
  "backpack barrel basket bottle-glass bucket case-crossbow-bolt case-map-or-scroll chest component-pouch flask jug pot-iron pouch quiver sack vial waterskin");
include("container", "packs",
  "burglars-pack diplomats-pack dungeoneers-pack entertainers-pack explorers-pack priests-pack scholars-pack");

const focus = "adventuring-gear spellcasting-foci spellcasting-foci-";
const staff = "weapons weapons-simple weapons-simple-melee " + focus;
include("equipment", focus + "arcane", "crystal orb rod wand");
include("equipment", focus + "druidic", "sprig-of-mistletoe yew-wand");
include("equipment", focus + "holy", "amulet emblem reliquary");
include("weapon", staff + "arcane", "staff");
include("weapon", staff + "druidic", "wooden-staff");

include("tool", "tools tools-artisan",
  "alchemists-supplies brewers-supplies calligraphers-supplies carpenters-tools cartographers-tools cobblers-tools cooks-utensils glassblowers-tools jewelers-tools leatherworkers-tools masons-tools painters-supplies potters-tools smiths-tools tinkers-tools weavers-tools woodcarvers-tools");
include("tool", "tools tools-gaming", "dice dragonchess playing-cards three-dragon-ante");
include("tool", "tools tools-instrument", "bagpipes drum dulcimer flute horn lute lyre pan-flute shawm viol");
include("tool", "tools tools-other", "disguise-kit forgery-kit herbalism-kit navigators-tools poisoners-kit thieves-tools");

function values(value) {
  if (value == null) return [];
  if (typeof value === "string") return [value];
  if (value instanceof Set || Array.isArray(value)) return [...value];
  return Object.keys(value).filter(key => value[key]);
}

// Run the same checks on the index and on the resolved document at checkout.
export function mundaneStock(item) {
  const system = item?.system;
  if (!system || system.container) return null;
  const entry = stock.get(item.type + ":" + String(system.identifier ?? "").trim());
  if (!entry) return null;
  const rarities = [...values(system.rarity), ...values(system.rarities)];
  if (rarities.some(r => !["", "none", "mundane"].includes(String(r).trim().toLowerCase()))) return null;
  if (values(system.properties).some(p => /^(mgc|magic|magical)$/i.test(p))) return null;
  if (Number(system.magicalBonus) || Number(system.armor?.magicalBonus)) return null;
  if (system.attunement && !["none", "0"].includes(String(system.attunement))) return null;

  return entry;
}

export function startingShopOffer(item) {
  const entry = mundaneStock(item);
  if (!entry) return null;
  const system = item.system;
  const rate = CURRENCY_CP[String(system.price?.denomination ?? "").toLowerCase()];
  const price = Number(system.price?.value) * rate;
  const priceCp = Math.round(price);
  if (!Number.isSafeInteger(priceCp) || priceCp <= 0 || Math.abs(price - priceCp) > 1e-6) return null;
  const unitsPerPurchase = Number(system.quantity ?? 1);
  if (!Number.isSafeInteger(unitsPerPurchase) || unitsPerPurchase < 1) return null;
  if (entry.type === "container" && unitsPerPurchase !== 1) return null;
  return { ...entry, priceCp, unitsPerPurchase };
}

export function startingShopOptions(registry) {
  const items = [];
  for (const { type, identifier } of stock.values()) {
    // optionsForKey retains *all* enabled candidates, before global priority
    // would discard alternatives. An ineligible PHB row cannot mask the SRD.
    const candidates = registry.optionsForKey(type, identifier)
      .filter(row => SHOP_PACKS.includes(row.packCollection))
      .sort((a, b) => SHOP_PACKS.indexOf(a.packCollection) - SHOP_PACKS.indexOf(b.packCollection));
    for (const option of candidates) {
      const offer = startingShopOffer(option);
      if (offer) {
        items.push({ ...option, ...offer });
        break;
      }
    }
  }
  return items;
}
