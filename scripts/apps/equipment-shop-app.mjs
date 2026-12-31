import { MODULE_ID } from "../constants.mjs";
import { ShopService } from "../services/shop-service.mjs";
import { ModalStackService } from "../services/modal-stack-service.mjs";
import { ScreenHold } from "../utils/screen-hold.mjs";
import { connected, offline } from "../utils/pending-state.mjs";
import { t } from "../utils/i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class EquipmentShopApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(draft, registry, parentApp, options = {}) {
    super(options);
    this.draft = draft;
    this.registry = registry;
    this.parentApp = parentApp;
    this.modalStackToken = null;
    this.selectedCategory = "all";
    this.searchQuery = "";
    this.catalogScroll = 0;
    this.filterScroll = 0;
    this.cartScroll = 0;
    this.localCart = null;
    this.checkoutBusy = false;
    this.cartQueue = Promise.resolve();
    this.hold = new ScreenHold(this);
  }

  /** The list and its buttons stay under the mouse while the player clicks. */
  render(options = {}) {
    return this.hold.draw(() => super.render(options));
  }

  static DEFAULT_OPTIONS = {
    id: "dnd5e-character-builder-shop",
    classes: ["dnd5e-character-builder", "character-builder", "cb-shop-app"],
    tag: "section",
    position: { width: 1180, height: 760 },
    window: { title: "CB.Common.StartingEquipmentShop", resizable: true }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/equipment-shop.hbs` }
  };

  get id() {
    return `dnd5e-character-builder-shop-${this.draft.id}`;
  }

  async _prepareContext() {
    const shop = await ShopService.context(this.draft, this.registry, { cartOverride: this.localCart });
    this.localCart = foundry.utils.deepClone(shop.cartRows);
    this.categories = shop.categories;
    const categoryPath = this.#categoryPath(this.categories, this.selectedCategory);
    if (!this.#categoryPath(this.categories, this.selectedCategory, null)) this.selectedCategory = "all";
    return {
      shop,
      checkoutBusy: this.checkoutBusy,
      selectedCategory: this.selectedCategory,
      selectedCategoryPath: categoryPath,
      searchQuery: this.searchQuery
    };
  }

  _onRender() {
    this.modalStackToken ??= ModalStackService.beginRoot(this, {
      ownerApp: this.parentApp,
      ownerElement: this.parentApp?.element,
      label: t("CB.Common.StartingEquipmentShop"),
      message: t("CB.EquipmentShop.CompleteOrCloseThisWindowTo")
    });
    const root = this.element;
    this.hold.bind(root);
    root.querySelector('[name="shopSearch"]')?.addEventListener("input", event => {
      this.searchQuery = event.currentTarget.value;
      this.#applyFilters({ resetScroll: true });
    });

    root.querySelectorAll('[data-action="shop-category"]').forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        this.selectedCategory = event.currentTarget.dataset.category || "all";
        root.querySelector("[data-category-path]").textContent = this.#categoryPath(this.categories, this.selectedCategory);
        root.querySelectorAll('[data-action="shop-category"]').forEach(row => {
          row.classList.toggle("active", row.dataset.category === this.selectedCategory);
        });
        this.#applyFilters({ resetScroll: true });
      });
    });

    root.querySelectorAll('[data-action="shop-add"], [data-action="shop-increase"], [data-action="shop-decrease"], [data-action="shop-remove"]').forEach(button => {
      button.addEventListener("click", event => this.#changeQuantity(event));
    });

    root.querySelectorAll('[data-action="shop-details"]').forEach(button => {
      button.addEventListener("click", async event => {
        event.preventDefault();
        const document = await fromUuid(event.currentTarget.dataset.uuid);
        if (document?.sheet) ModalStackService.renderChild(this, document.sheet, true, {
          label: t("CB.Common.Details", { documentName: document.name ?? t("CB.EquipmentShop.Equipment") })
        });
      });
    });

    root.querySelector('[data-action="shop-checkout"]')?.addEventListener("click", event => this.#checkout(event));
    root.querySelector('[data-action="return-equipment"]')?.addEventListener("click", event => {
      event.preventDefault();
      this.close();
    });

    root.querySelectorAll('[data-action="shop-category"]').forEach(row => {
      row.classList.toggle("active", row.dataset.category === this.selectedCategory);
    });

    requestAnimationFrame(() => {
      const list = this.element?.querySelector?.(".cb-shop-items");
      const filters = this.element?.querySelector?.(".cb-shop-filters");
      const cart = this.element?.querySelector?.(".cb-shop-cart-items");
      if (list) list.scrollTop = this.catalogScroll;
      if (filters) filters.scrollTop = this.filterScroll;
      if (cart) cart.scrollTop = this.cartScroll;
      this.#applyFilters();
    });
  }

  async _onClose(options = {}) {
    if (this.modalStackToken) {
      ModalStackService.end(this.modalStackToken, { closeDescendants: true });
      this.modalStackToken = null;
    }
    return super._onClose(options);
  }

  /** Every click counts: they are done one after the other, and the cart is saved with the equipment. */
  #changeQuantity(event) {
    event.preventDefault();
    if (this.checkoutBusy) return;
    // The event target is only valid during synchronous event dispatch.
    const { action, uuid } = event.currentTarget.dataset;
    this.hold.choice(t("CB.EquipmentShop.ShoppingCart"));
    this.cartQueue = this.cartQueue.then(() => this.#applyQuantity(action, uuid));
  }

  async #applyQuantity(action, uuid) {
    try {
      const allowed = await this.parentApp?.requestCreationStageEdit?.("equipment", {
        choiceLabel: t("CB.Common.ShopPurchases")
      });
      if (allowed === false) return;
      const delta = action === "shop-remove"
        ? -(this.localCart.find(row => row.uuid === uuid)?.quantity ?? 0)
        : action === "shop-decrease" ? -1 : 1;
      this.localCart = await ShopService.changePendingQuantity(this.draft, this.registry, this.localCart, uuid, delta);
    } catch (error) {
      ui.notifications.warn(error.message);
    }
    this.#rememberScroll();
    this.render({ force: true });
  }

  async #checkout(event) {
    event.preventDefault();
    if (this.checkoutBusy) return;
    if (!connected()) return ui.notifications.warn(offline());
    this.checkoutBusy = true;
    this.#rememberScroll();
    try {
      await this.cartQueue;
      const result = await ShopService.checkout(this.draft, this.registry, this.localCart ?? []);
      ui.notifications.info(t("CB.EquipmentShop.ShopCheckoutCompletedRemains", { remainingCp: ShopService.formatCp(result.remainingCp) }));
      this.hold.end();
      await super.close();
      this.parentApp?.render({ force: true });
    } catch (error) {
      console.error(`${MODULE_ID} | Shop checkout failed.`, error);
      ui.notifications.error(t("CB.EquipmentShop.ShopCheckoutFailed", { message: error.message }));
      this.checkoutBusy = false;
      this.render({ force: true });
    }
  }

  async _renderHTML(context, options) {
    const parts = await super._renderHTML(context, options);
    await this.hold.ready();
    return parts;
  }

  async close(options = {}) {
    this.hold.end();
    const result = await super.close(options);
    this.parentApp?.render?.({ force: true });
    return result;
  }

  #rememberScroll() {
    const list = this.element?.querySelector?.(".cb-shop-items");
    const filters = this.element?.querySelector?.(".cb-shop-filters");
    const cart = this.element?.querySelector?.(".cb-shop-cart-items");
    this.catalogScroll = list?.scrollTop ?? 0;
    this.filterScroll = filters?.scrollTop ?? 0;
    this.cartScroll = cart?.scrollTop ?? 0;
  }

  #categoryPath(categories, selectedId, missing = t("CB.EquipmentShop.AllItems")) {
    if (!selectedId || selectedId === "all") return missing;
    const visit = (rows, trail = []) => {
      for (const row of rows ?? []) {
        const next = [...trail, row.label];
        if (row.id === selectedId) return next.join(" › ");
        const nested = visit(row.children, next);
        if (nested) return nested;
      }
      return null;
    };
    return visit(categories) ?? missing;
  }

  #applyFilters({ resetScroll = false } = {}) {
    const root = this.element;
    if (resetScroll) root.querySelector(".cb-shop-items").scrollTop = 0;
    const query = String(this.searchQuery ?? "").trim().toLowerCase();
    const category = this.selectedCategory ?? "all";
    let visible = 0;
    root.querySelectorAll("[data-shop-item]").forEach(card => {
      const matchesQuery = !query || String(card.dataset.search ?? "").includes(query);
      const matchesCategory = category === "all" || String(card.dataset.categories ?? "").split(" ").includes(category);
      const show = matchesQuery && matchesCategory;
      card.hidden = !show;
      if (show) visible += 1;
    });
    root.querySelector("[data-visible-count]")?.replaceChildren(document.createTextNode(String(visible)));
    root.querySelector(".cb-shop-empty-results")?.toggleAttribute("hidden", visible > 0);
  }
}
