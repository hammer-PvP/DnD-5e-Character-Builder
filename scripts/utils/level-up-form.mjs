import { t } from "./i18n.mjs";
/**
 * What the player marked in Class Features and Spells, by field name. The screens are
 * rendered again after many answers, and the two of them are one form, so the marks are
 * kept here and put back.
 */
const FIELDS = /^(levelUp|sourceFeat)\./;
const controls = root => [...root.querySelectorAll("input[name], select[name]")].filter(control => FIELDS.test(control.name));
const checks = control => ["checkbox", "radio"].includes(control.type);

/** Every field of the screen is in the result. A blocked or blank one has no value. */
export function captureForm(root) {
  const form = new Map();
  for (const control of controls(root)) {
    const values = form.get(control.name) ?? form.set(control.name, []).get(control.name);
    if (control.disabled || checks(control) && !control.checked) continue;
    if (control.value && !(control.selectedOptions?.[0]?.disabled)) values.push(control.value);
  }
  return form;
}

/** A field that the screen did not have before keeps what it starts with. */
export function restoreForm(root, form) {
  for (const control of controls(root)) {
    const values = form.get(control.name);
    if (!values) continue;
    if (checks(control)) control.checked = values.includes(control.value);
    else control.value = [...control.options ?? []].some(option => option.value === values[0]) ? values[0] : "";
  }
}

/** The part of FormData that the rules read. */
export function formSource(form) {
  return { get: name => form?.get(name)?.[0] ?? null, getAll: name => [...form?.get(name) ?? []] };
}

/** Why a half-filled optional swap blocks the step, or an empty string when both sides agree. */
export function swapReason(remove, add) {
  if (Boolean(remove?.value) === Boolean(add?.value)) return "";
  const [chosen, missing, side] = remove?.value ? [remove, t("CB.LevelUpForm.WhatTakesItsPlace"), t("CB.Common.With")] : [add, t("CB.LevelUpForm.WhatItReplaces"), t("CB.Common.Replace")];
  const name = String(chosen.dataset?.baseLabel ?? chosen.textContent ?? "").trim();
  return t("CB.LevelUpForm.IsOnlyHalfOfASwap", { name, missing, side });
}
