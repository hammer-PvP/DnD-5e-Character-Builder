import { ContentSourceService } from "./content-source-service.mjs";
import { WildShapeEligibilityService } from "./wild-shape-eligibility-service.mjs";
import { t } from "../utils/i18n.mjs";

/** Presentation only: do not rewrite stored forms or turn order into eligibility. */
export class WildShapePresentationService {
  static crLabel(value) {
    const cr=WildShapeEligibilityService.number(value);
    return ({0.125:"1/8",0.25:"1/4",0.5:"1/2"})[cr] ?? (cr===null ? "?" : String(cr));
  }
  static sort(rows) {
    return [...rows].sort((a,b)=>(WildShapeEligibilityService.number(a.cr) ?? Infinity)-(WildShapeEligibilityService.number(b.cr) ?? Infinity)
      || String(a.name).localeCompare(String(b.name),game.i18n.lang)
      || String(a.uuid).localeCompare(String(b.uuid)));
  }
  static rows(rows) {
    return this.sort(rows.map(row=>({...row,crLabel:this.crLabel(row.cr),
      sourceLabel:ContentSourceService.labelForDocument(row,row.sourceLabel ?? t("CB.Common.World"))})));
  }
  static crGroups(rows) {
    const groups=new Map();
    for (const item of this.rows(rows)) {
      const id=this.crLabel(item.cr);
      const group=groups.get(id) ?? {id,label:t("CB.Common.CR",{crLabel:id}),items:[]};
      group.items.push(item);groups.set(id,group);
    }
    return [...groups.values()];
  }
}
