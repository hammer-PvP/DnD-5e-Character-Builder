/**
 * What an error means for the screen that receives it. The message is translated, so no code
 * may read its words: the mark says it. The mark does not cross the socket.
 */
const marked = (message, mark) => Object.assign(new Error(message), mark);

/** An option that the rules refuse. The player goes back to the choices. */
export const optionError = message => marked(message, { choiceProblem: "option" });

/** A native Advancement that could not be read or applied. */
export const advancementError = message => marked(message, { choiceProblem: "advancement" });

/** The Actor stays locked until a GM looks at it, so the notice stays on the screen. */
export const lockedError = message => marked(message, { safetyLocked: true });

/** The start of the refusal that D&D5e writes, in the language of this browser. */
function refusedByD5e(text) {
  const start = String(globalThis.game?.i18n?.localize?.("DND5E.Prerequisites.Warning.NotRepeatable") ?? "").split("{name}")[0].trim();
  return start.length > 5 && text.includes(start);
}

/** `advancement` also accepts a problem of the Advancement itself. English text comes from D&D5e, Foundry and other modules. */
export function isChoiceProblem(error, { advancement = false } = {}) {
  if (error?.choiceProblem === "option" || advancement && error?.choiceProblem === "advancement") return true;
  const text = String(error?.message ?? error ?? "");
  return /must not have taken|prerequisite|not eligible|cannot be selected/i.test(text) || refusedByD5e(text)
    || (advancement ? /advancement/i : /advancement was cancelled/i).test(text);
}
