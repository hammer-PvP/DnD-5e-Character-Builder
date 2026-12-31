import { optionParts } from "./icon-picker.mjs";

/**
 * Why an option is blocked. The text is "Short tag — the rest", and a card or a list shows only the tag beside a lock.
 * The whole text is in `data-reason`, for the column of details, and in `title`, for a window without that column.
 */
export const reasonTag = reason => optionParts(reason).name.replace(/\.$/, "");

/** The tag of a card. It is in every card, hidden, because a choice in the screen can block another option. */
export function blockTagHtml(reason, escape) {
  return `<em class="cb-block-tag" data-block-tag${reason ? "" : " hidden"}><i class="fa-solid fa-lock"></i> <span>${escape(reasonTag(reason))}</span></em>`;
}

/** Marks a card as blocked for this reason, or as free without one. */
export function setBlockReason(card, reason = "") {
  if (!card) return;
  if (reason) Object.assign(card, { title: reason }).dataset.reason = reason;
  else {
    card.removeAttribute("title");
    delete card.dataset.reason;
  }
  const tag = card.querySelector("[data-block-tag]");
  if (!tag) return;
  tag.hidden = !reason;
  tag.querySelector("span").textContent = reasonTag(reason);
}
