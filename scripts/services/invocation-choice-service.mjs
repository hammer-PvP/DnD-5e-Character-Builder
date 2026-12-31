import { advancementError } from "../utils/errors.mjs";
import { CreationChoiceSession, CreationChoiceService } from "./creation-choice-service.mjs";
import { ManagedFeatureAdvancementBridge } from "./managed-feature-advancement-bridge.mjs";
import { NativeFeatChoiceGuard } from "./native-feat-choice-guard.mjs";
import { SourceResolver } from "./source-resolver.mjs";
import { t } from "../utils/i18n.mjs";

/**
 * An Eldritch Invocation can bring choices of its own, such as a feat and the spells of that feat.
 * They are asked on the Level Up screens, and D&D5e applies the answers when the Invocation is created.
 */
export class InvocationChoiceService {
  /** The same Invocation can be taken twice, so each place on the screen has its own answers. */
  static root(slot, uuid) {
    return `${this.place(slot)}${String(uuid).split(".").at(-1)}`;
  }

  /** How the keys of all the questions of one place begin. */
  static place(slot) {
    return `invocation:${slot}:`;
  }

  static asks(document) {
    return Object.keys(document?.system?._source?.advancement ?? document?.system?.advancement ?? {}).length > 0;
  }

  /** `removed` are the choices that Character Builder handles itself, such as the spells of Pact of the Tome. */
  static createManager(draft, document, classIdentifier, registry) {
    const Manager = globalThis.dnd5e?.applications?.advancement?.AdvancementManager;
    if (!Manager) throw advancementError(t("CB.Common.DD5eAdvancementManagerIsUnavailable"));
    const data = SourceResolver.filterAdvancementPools(document.toObject(), registry);
    delete data._id;
    const { removed } = ManagedFeatureAdvancementBridge.suppressData(data, { workflow: "levelUp", classIdentifier: String(classIdentifier ?? "") });
    return { manager: Manager.forNewItem(draft, data, { automaticApplication: true, showVisualizer: false }), data, removed };
  }

  static createSession(manager, registry, state, root, { dry = false } = {}) {
    return new CreationChoiceSession(manager, { kind: null, registry, root, dry, answers: new Map(state.choiceAnswers ?? []),
      settings: NativeFeatChoiceGuard.settings(), level: Number(state.targetCharacterLevel) });
  }

  /** The questions of the Invocations that are selected now: `picks` has the place and the source of each one. */
  static async read(draft, registry, state, picks) {
    const questions = [];
    for (const { slot, uuid } of picks) {
      const document = await fromUuid(uuid);
      if (!document || !this.asks(document)) continue;
      const { manager } = this.createManager(draft, document, state.selectedClassIdentifier, registry);
      if (!manager.steps.length) continue;
      const session = this.createSession(manager, registry, state, this.root(slot, uuid), { dry: true });
      await CreationChoiceService.drain(manager, session, state.selectedClassIdentifier, "levelUp");
      questions.push(...session.questions.values());
    }
    return questions;
  }
}
