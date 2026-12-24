/** Shared behavior of templates/partials/source-feat-choices.hbs in Character Creation and Level Up. */
const controls = root => [...root.querySelectorAll('select[name^="sourceFeat."]')];

/** Show the fields of the selected trait, block repeated skills and report whether every choice is made. */
export function refreshSourceFeatChoices(root) {
  let complete = true;
  for (const section of root.querySelectorAll("[data-source-feat-section]")) {
    const profile = section.querySelector("[data-source-feat-profile]")?.value ?? "";
    for (const field of section.querySelectorAll("[data-source-feat-field]")) {
      const visible = Boolean(profile) && field.dataset.profile === profile;
      field.hidden = !visible;
      field.querySelector("select").disabled = !visible;
    }
    const selects = controls(section).filter(select => !select.disabled);
    for (const select of selects) {
      for (const option of select.options) {
        if (!option.value.startsWith("skills:")) continue;
        option.disabled = selects.some(other => other !== select && other.value === option.value);
      }
    }
    const selected = selects.filter(select => select.value && !select.selectedOptions[0]?.disabled).length;
    const count = section.querySelector("[data-source-feat-count]");
    if (count) count.textContent = `${selected} / ${selects.length}`;
    const done = !section.querySelector("[data-source-feat-error]") && selected === selects.length;
    section.classList.toggle("complete", done);
    complete &&= done;
  }
  return complete;
}

export function bindSourceFeatChoices(root, onChange) {
  if (!root.querySelector("[data-source-feat-section]")) return;
  const refresh = () => onChange(refreshSourceFeatChoices(root));
  for (const select of controls(root)) select.addEventListener("change", refresh);
  refresh();
}

export function sourceFeatFormData(root) {
  const data = new FormData();
  for (const select of controls(root)) if (!select.disabled) data.append(select.name, select.value);
  return data;
}
