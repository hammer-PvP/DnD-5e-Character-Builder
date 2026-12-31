import { advancementError, optionError } from "../utils/errors.mjs";
import { AdvancementCompletionProjectionService } from "./advancement-completion-projection-service.mjs";
import { SourceFeatChoiceService } from "./source-feat-choice-service.mjs";
import { SourceRegistry } from "./source-registry.mjs";
import { itemPrerequisiteLabel, itemPrerequisites, newMissingItemPrerequisites } from "../utils/advancement-utils.mjs";
import { t, tn } from "../utils/i18n.mjs";

const BLOCKING_KINDS = new Set([
  "advancement-choice-incomplete",
  "advancement-choice-invalid",
  "cantrip-duplicate",
  "subclass-entitlement-incomplete",
  "weapon-mastery-incomplete",
  "fighting-style-incomplete",
  "warlock-invocation-entitlement",
  "trait-grant-missing",
  "trait-choice-mechanical-missing",
  "trait-choice-incomplete"
]);

/**
 * Transaction-boundary completeness guard shared by Character Creation and
 * Level Up. Only native/source-proven deficits from the current progression
 * are commit blockers; there is no character-sheet repair dependency.
 *
 * Level Up compares the pending Draft against the live Actor so legacy gaps do
 * not become unrelated blockers. Only a newly introduced or worsened deficit
 * can stop the current transaction.
 */
export class AdvancementCompletionGateService {
  static async issues(draft, { registry = null, baselineActor = null } = {}) {
    if (!draft) throw advancementError(t("CB.AdvancementCompletionGate.ACharacterBuilderDraftIsRequired"));

    registry ??= new SourceRegistry();
    await registry.load();

    const sourceFeatIssues = SourceFeatChoiceService.issues(draft);
    const draftIssues = this.#blocking(
      await AdvancementCompletionProjectionService.scan(draft, registry)
    );
    if (!baselineActor || !draftIssues.length) return [...sourceFeatIssues, ...draftIssues];

    const baselineIssues = this.#blocking(
      await AdvancementCompletionProjectionService.scan(baselineActor, registry)
    );
    const baselineByIdentity = new Map();
    for (const issue of baselineIssues) {
      const key = this.#identity(issue);
      baselineByIdentity.set(key, Math.max(
        baselineByIdentity.get(key) ?? 0,
        this.#deficit(issue)
      ));
    }

    return sourceFeatIssues.concat(draftIssues.filter(issue => {
      const baselineDeficit = baselineByIdentity.get(this.#identity(issue)) ?? 0;
      return this.#deficit(issue) > baselineDeficit;
    }));
  }

  static async assertComplete(draft, {
    registry = null,
    baselineActor = null,
    context = t("CB.Common.CharacterProgression")
  } = {}) {
    if (draft) this.assertItemPrerequisites(draft, baselineActor?.items);
    const issues = await this.issues(draft, { registry, baselineActor });
    if (!issues.length) return [];

    const labels = issues.slice(0, 3).map(issue => issue.title || issue.summary || issue.kind);
    const remainder = issues.length - labels.length;
    const suffix = remainder > 0 ? ` ${t("CB.AdvancementCompletionGate.More", { remainder })}` : "";
    const error = advancementError(tn("CB.AdvancementCompletionGate.IsIncompleteResolveTheRequiredAdvancement", issues.length, { context, labels: labels.join("; "), suffix })
    );
    error.name = "AdvancementCompletionError";
    error.code = "DND5E_CHARACTER_BUILDER_ADVANCEMENT_INCOMPLETE";
    error.advancementCompletionIssues = issues;
    throw error;
  }

  static assertItemPrerequisites(draft, previousItems = []) {
    const [invalid] = newMissingItemPrerequisites([...draft.items], [...previousItems]);
    if (!invalid) return;
    const alternatives = itemPrerequisites(invalid).map(key => itemPrerequisiteLabel(key)).join(t("CB.Common.ListOr"));
    throw optionError(t("CB.AdvancementCompletionGate.MissingPrerequisiteRequires", { invalidName: invalid.name, alternatives }));
  }

  static #blocking(issues) {
    return (issues ?? []).filter(issue => {
      if (!BLOCKING_KINDS.has(issue?.kind)) return false;
      if (issue.kind !== "warlock-invocation-entitlement") return true;
      return Number(issue.data?.actual ?? 0) < Number(issue.data?.expected ?? 0);
    });
  }

  static #identity(issue) {
    const data = issue?.data ?? {};
    return [
      issue?.kind ?? "unknown",
      data.ownerId ?? data.classItemId ?? "",
      data.sourceAdvancementId ?? data.localAdvancementId ?? "",
      data.token ?? ""
    ].map(value => String(value ?? "")).join(":");
  }

  static #deficit(issue) {
    if(issue?.kind==="cantrip-duplicate")return Number(issue.data?.duplicateCount??1);
    const expected = Number(issue?.data?.expected);
    const actual = Number(issue?.data?.actual);
    if (Number.isFinite(expected) && Number.isFinite(actual)) return Math.max(0, expected - actual);
    return 1;
  }
}
