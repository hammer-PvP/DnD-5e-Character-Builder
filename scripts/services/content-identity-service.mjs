import { ContentSourceService } from "./content-source-service.mjs";

// Verified SRD 5.1 -> PHB 2024 / SRD 5.2 subclass successors.
// Scope to the parent class and the known legacy source, not to all homebrew.
const LEGACY_SUBCLASSES = Object.freeze({
  "barbarian:path-of-the-berserker":"path-berserker",
  "bard:college-of-lore":"college-lore",
  "druid:circle-of-the-land":"circle-land",
  "monk:way-of-the-open-hand":"warrior-open-hand",
  "paladin:oath-of-devotion":"oath-devotion",
  "sorcerer:draconic-bloodline":"draconic-sorcery",
  "warlock:the-fiend":"fiend-patron",
  "wizard:school-of-evocation":"evoker"
});

export class ContentIdentityService {
  static key(row) {
    const id=String(row?.system?.identifier ?? row?.identifier ?? "").trim();
    if (!id || !row?.type || id.startsWith("Compendium.")) return null;
    if (row.type!=="subclass") return `${row.type}:${id}`;
    const cls=String(row.system?.classIdentifier ?? "").trim();
    const source=ContentSourceService.sourceForDocument(row);
    let canonical=id;
    if (source?.id==="srd51") canonical=LEGACY_SUBCLASSES[`${cls}:${id}`] ?? id;
    // Tasha's observed Circle of Stars vs PHB Circle of the Stars. The Tasha
    // pack isn't supplied for byte-level inspection; scope the compatibility
    // rule to its exact displayed subclass name, parent, and module identity.
    const tashas=source?.packageType==="module" && (/tasha['’]s cauldron of everything/i.test(source.label)
      || /^dnd-tashas-cauldron(?:-of-everything)?$/.test(source.packageId));
    if (tashas && cls==="druid" && /^(circle of stars|circle of the stars)$/i.test(String(row.name).trim()))
      canonical="circle-stars";
    return `subclass:${cls}:${canonical}`;
  }

  static prefer(rows, {key=row=>this.key(row),rank=row=>row.sourceRank ?? Infinity}={}) {
    const preferred=new Map();
    for (const row of rows) {
      const k=key(row);
      if (!k) continue;
      const current=preferred.get(k);
      if (!current || rank(row)<rank(current) || (rank(row)===rank(current) && String(row.uuid).localeCompare(String(current.uuid))<0))
        preferred.set(k,row);
    }
    return rows.filter(row=>!key(row)||preferred.get(key(row))===row);
  }
}
