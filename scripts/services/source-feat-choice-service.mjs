import { MODULE_ID } from "../constants.mjs";
import { ArchcasterPreparationService } from "./archcaster-preparation-service.mjs";
import { MixtureLockService } from "./mixture-lock-service.mjs";
import { SharedAncestryService } from "./shared-ancestry-service.mjs";

/**
 * Feats whose source module asks for choices in a window of its own instead of
 * native Advancement data. CB keeps that window closed on drafts, offers the
 * choices in its own screen and lets the normal commit carry the result.
 */
export class SourceFeatChoiceService {
  static async ready() {
    await Promise.all([SharedAncestryService.ready(), ArchcasterPreparationService.ready(), MixtureLockService.ready()]);
  }

  /** preCreateItem: runs for native Advancements, direct creation and draft rollbacks alike. */
  static prepareCreate(item, options = {}) {
    const actor = item?.parent;
    if (!actor?.getFlag?.(MODULE_ID, "isDraft") && !actor?.getFlag?.(MODULE_ID, "isLevelUpDraft")) return;
    SharedAncestryService.prepareCreate(item);
    ArchcasterPreparationService.prepareCreate(item, options);
  }

  static issues(draft) {
    return [SharedAncestryService.issue(draft), ArchcasterPreparationService.issue(draft)].filter(Boolean)
      .map(({ ownerId, title }) => ({ kind: "source-feat-choice-incomplete", title, data: { ownerId, expected: 1, actual: 0 } }));
  }

  static async buildContext(draft, registry) {
    const ancestry = await SharedAncestryService.buildContext(draft, registry);
    const archcaster = ArchcasterPreparationService.buildContext(draft);
    return { active: ancestry.active || archcaster.active, ancestry, archcaster };
  }

  /** Returns the IDs of the Items added to the draft. */
  static async apply(draft, registry, formData, options = {}) {
    const before = new Set([...draft.items].map(item => item.id));
    await SharedAncestryService.apply(draft, registry, formData, options);
    await ArchcasterPreparationService.apply(draft, formData);
    return [...draft.items].map(item => item.id).filter(id => !before.has(id));
  }
}
