/** Why a half-filled optional swap blocks the step, or an empty string when both sides agree. */
export function swapReason(remove, add) {
  if (Boolean(remove?.value) === Boolean(add?.value)) return "";
  const [chosen, missing, side] = remove?.value ? [remove, "what takes its place", "With"] : [add, "what it replaces", "Replace"];
  const name = String(chosen.dataset?.baseLabel ?? chosen.textContent ?? "").trim();
  return `${name} is only half of a swap. Choose ${missing} in “${side}”, or set both sides to “No replacement”.`;
}
