import { CURRENCY_CP, MODULE_ID } from "../constants.mjs";
import { DraftManager } from "./draft-manager.mjs";
import { startingShopOffer, startingShopOptions } from "./starting-shop-catalog.mjs";
import { t } from "../utils/i18n.mjs";

const CATEGORY_DEFINITIONS = [
  {
    id: "weapons", get label() { return t("CB.Shop.Weapons"); }, children: [
      {
        id: "weapons-simple", get label() { return t("CB.Common.SimpleWeapons"); }, children: [
          { id: "weapons-simple-melee", get label() { return t("CB.Shop.MeleeWeapons"); } },
          { id: "weapons-simple-ranged", get label() { return t("CB.Shop.RangedWeapons"); } }
        ]
      },
      {
        id: "weapons-martial", get label() { return t("CB.Common.MartialWeapons"); }, children: [
          { id: "weapons-martial-melee", get label() { return t("CB.Shop.MeleeWeapons"); } },
          { id: "weapons-martial-ranged", get label() { return t("CB.Shop.RangedWeapons"); } }
        ]
      }
    ]
  },
  {
    id: "armor", get label() { return t("CB.Shop.Armor"); }, children: [
      { id: "armor-light", get label() { return t("CB.Common.LightArmor"); } },
      { id: "armor-medium", get label() { return t("CB.Common.MediumArmor"); } },
      { id: "armor-heavy", get label() { return t("CB.Common.HeavyArmor"); } },
      { id: "armor-shields", get label() { return t("CB.Common.Shields"); } }
    ]
  },
  {
    id: "adventuring-gear", get label() { return t("CB.Shop.AdventuringGear"); }, children: [
      { id: "adventuring-general", get label() { return t("CB.Shop.GeneralEquipment"); } },
      { id: "adventuring-consumable", get label() { return t("CB.Shop.ConsumableGear"); } },
      {
        id: "spellcasting-foci", get label() { return t("CB.Shop.SpellcastingFoci"); }, children: [
          { id: "spellcasting-foci-arcane", get label() { return t("CB.Shop.ArcaneFoci"); } },
          { id: "spellcasting-foci-druidic", get label() { return t("CB.Shop.DruidicFoci"); } },
          { id: "spellcasting-foci-holy", get label() { return t("CB.Shop.HolySymbols"); } }
        ]
      }
    ]
  },
  {
    id: "tools", get label() { return t("CB.Shop.Tools"); }, children: [
      { id: "tools-artisan", get label() { return t("CB.Shop.ArtisansTools"); } },
      { id: "tools-gaming", get label() { return t("CB.Shop.GamingSets"); } },
      { id: "tools-instrument", get label() { return t("CB.Shop.MusicalInstruments"); } },
      { id: "tools-other", get label() { return t("CB.Shop.OtherTools"); } }
    ]
  },
  { id: "ammunition", get label() { return t("CB.Shop.Ammunition"); } },
  { id: "containers", get label() { return t("CB.Shop.Containers"); } },
  { id: "packs", get label() { return t("CB.Shop.Packs"); } }
];

/**
 * How many units each new inventory item holds. D&D5e has no property that says what stacks; it only merges
 * equal consumables, and spends one unit of a weapon that is thrown. So a weapon is one item, except a thrown
 * one that is neither light, which a character wields one in each hand, nor returning, which is never spent.
 * Every container is one item, because it owns its contents.
 */
export function inventoryCopies(document, units) {
  const has = property => Array.from(document.system?.properties ?? []).includes(property);
  const single = document.type === "container" || document.type === "weapon" && !(has("thr") && !has("lgt") && !has("ret"));
  return single ? Array(units).fill(1) : [units];
}

/**
 * Builds and manages the level-1 mundane starting-equipment shop. Shop prices
 * are stored in copper pieces so quantity multiplication never depends on
 * floating-point GP values.
 *
 * Shopping is intentionally transactional. Quantity changes affect only the
 * pending cart. Actor Items and currency are changed only by checkout.
 */
export class ShopService {
  static #catalogCache = new WeakMap();

  static async buildCatalog(registry) {
    // Recheck native pack activation on resume, cart edits and checkout. The
    // registry only reloads its index when the enabled source signature changes.
    await registry.load();
    const signature = registry.settingsSignature;
    const cached = this.#catalogCache.get(registry);
    if (cached?.signature === signature && cached?.groups === registry.groups) return cached.value;

    const items = startingShopOptions(registry)
      .map(option => this.#catalogItem(option))
      .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));

    const value = {
      items,
      byUuid: new Map(items.map(item => [item.uuid, item])),
      categories: this.#categoryTree(items)
    };
    this.#catalogCache.set(registry, { signature, groups: registry.groups, value });
    return value;
  }

  static async initializeDraft(
    draft,
    registry,
    budgetBreakdown,
    settings,
    { equipmentFingerprint = null, resetOnEquipmentChange = true, markEquipmentDirty = true, staged = false } = {}
  ) {
    const state = DraftManager.getBuildState(draft);
    const previous = state.shop ?? {};
    const configuredBonus = Math.max(0, Math.trunc(Number(settings?.shopBonusGold ?? 0)));
    const bonusGold = Number.isFinite(Number(previous.bonusGold))
      ? Math.max(0, Math.trunc(Number(previous.bonusGold)))
      : configuredBonus;

    const totalBudgetCp = Math.max(0,
      Number(budgetBreakdown.existingCurrencyCp ?? 0) +
      Number(budgetBreakdown.classGoldCp ?? 0) +
      Number(budgetBreakdown.backgroundGoldCp ?? 0) +
      bonusGold * CURRENCY_CP.gp
    );
    const budgetFingerprint = this.#budgetFingerprint({
      existingCurrencyCp: Number(budgetBreakdown.existingCurrencyCp ?? 0),
      classGoldCp: Number(budgetBreakdown.classGoldCp ?? 0),
      backgroundGoldCp: Number(budgetBreakdown.backgroundGoldCp ?? 0),
      bonusGold,
      totalBudgetCp
    });

    const previousEquipmentFingerprint = previous.equipmentFingerprint ?? null;
    const previousBudgetFingerprint = previous.budgetFingerprint ?? null;
    const equipmentChanged = Boolean(
      resetOnEquipmentChange &&
      equipmentFingerprint &&
      (
        (previousEquipmentFingerprint && equipmentFingerprint !== previousEquipmentFingerprint) ||
        (!previousEquipmentFingerprint && previousBudgetFingerprint && previousBudgetFingerprint !== budgetFingerprint)
      )
    );
    const hadPurchases = Boolean(
      previous.checkout?.transactionId ||
      Array.from(previous.pendingCart ?? previous.cart ?? []).length ||
      Array.from(previous.committedCart ?? []).length
    );

    const rootIds = equipmentChanged ? this.#shopPurchaseRootIds(draft) : [];
    // Nothing on the draft depends on this choice yet: the ledger waits for Continue with the choice itself.
    // The coins of the draft are written when the equipment is confirmed.
    const waits = staged && !rootIds.length;
    if (equipmentChanged && !waits) {
      if (rootIds.length) await draft.deleteEmbeddedDocuments("Item", rootIds, { deleteContents: true });
      // A changed Class/Background equipment choice creates a brand-new Shop
      // budget. Restore that full budget and require any purchases to be made
      // through a fresh Checkout transaction.
      await draft.update({ "system.currency": this.cpToCurrency(totalBudgetCp) });
    }

    const catalog = await this.buildCatalog(registry);
    const committedCart = equipmentChanged
      ? []
      : this.#sanitizeCart(previous.committedCart ?? [], catalog);
    const legacyPending = equipmentChanged
      ? []
      : previous.pendingCart ?? previous.cart ?? committedCart;
    const pendingCart = this.#sanitizeCart(legacyPending, catalog);
    const pendingSpentCp = this.#cartSpent(pendingCart);
    const committedSpentCp = this.#cartSpent(committedCart);

    const shop = {
      bonusGold,
      existingCurrencyCp: Number(budgetBreakdown.existingCurrencyCp ?? 0),
      classGoldCp: Number(budgetBreakdown.classGoldCp ?? 0),
      backgroundGoldCp: Number(budgetBreakdown.backgroundGoldCp ?? 0),
      totalBudgetCp,
      budgetFingerprint,
      equipmentFingerprint: equipmentFingerprint ?? previousEquipmentFingerprint,
      pendingCart,
      committedCart,
      // Keep the legacy key synchronized for older Drafts and diagnostics.
      cart: pendingCart,
      spentCp: pendingSpentCp,
      remainingCp: totalBudgetCp - pendingSpentCp,
      committedSpentCp,
      committedRemainingCp: totalBudgetCp - committedSpentCp,
      checkout: equipmentChanged ? null : foundry.utils.deepClone(previous.checkout ?? null)
    };
    const checkoutCurrent = Boolean(shop.checkout?.transactionId && shop.checkout.budgetFingerprint === budgetFingerprint);
    const appliedSpentCp = checkoutCurrent ? committedSpentCp : 0;
    const reconciledCurrency = this.cpToCurrency(Math.max(0, totalBudgetCp - appliedSpentCp));
    if (!waits && this.currencyToCp(draft.system.currency ?? {}) !== this.currencyToCp(reconciledCurrency)) {
      await draft.update({ "system.currency": reconciledCurrency });
    }
    const changes = { shop, ...(markEquipmentDirty ? { equipmentSaved: false } : {}) };
    if (!waits) await DraftManager.setBuildState(draft, changes);
    else if (JSON.stringify({ ...previous, ...shop }) !== JSON.stringify(previous) || markEquipmentDirty && state.equipmentSaved) {
      DraftManager.stageBuildState(draft, changes);
    }
    return { ...shop, resetPurchases: equipmentChanged && hadPurchases };
  }

  static async context(draft, registry, { cartOverride = null, view = "pending" } = {}) {
    const state = DraftManager.getBuildState(draft);
    const shop = state.shop ?? {};
    const catalog = await this.buildCatalog(registry);
    const committedCart = this.#sanitizeCart(shop.committedCart ?? [], catalog);
    const pendingCart = this.#sanitizeCart(shop.pendingCart ?? shop.cart ?? committedCart, catalog);
    const cart = cartOverride
      ? this.#sanitizeCart(cartOverride, catalog)
      : view === "committed" ? committedCart : pendingCart;
    const spentCp = this.#cartSpent(cart);
    const totalBudgetCp = Number(shop.totalBudgetCp ?? 0);
    const remainingCp = totalBudgetCp - spentCp;
    const checkout = shop.checkout ?? null;
    const checkoutBudgetCurrent = Boolean(checkout?.transactionId && checkout.budgetFingerprint === shop.budgetFingerprint);
    const pendingDirty = !this.#cartEquals(pendingCart, committedCart) || !checkoutBudgetCurrent;
    const checkoutRequired = pendingCart.length > 0
      ? pendingDirty
      : Boolean(committedCart.length || checkout?.transactionId) && pendingDirty;
    const receipts = new Map((checkout?.manifest?.lines ?? []).map(line => [line.uuid, line]));
    const cartItems = cart.map(row => {
      const item = catalog.byUuid.get(row.uuid);
      const receipt = receipts.get(row.uuid);
      const previous = receipt && draft.items.get(receipt.rootItemIds?.[0]);
      const label = row.name ?? receipt?.name ?? previous?.name ?? registry.findOption(row.uuid)?.name ?? row.uuid;
      return {
        ...item,
        ...row,
        name: view === "committed" && row.unitsPerPurchase > 1 ? `${label} (${row.unitsPerPurchase})` : label,
        img: item?.img ?? previous?.img ?? "icons/svg/item-bag.svg",
        priceLabel: this.formatCp(row.priceCp),
        lineTotalCp: row.priceCp * row.quantity,
        lineTotalLabel: this.formatCp(row.priceCp * row.quantity),
        reviewReason: !item ? t("CB.Shop.UnavailableInTheCurrentShop") :
          !this.#sameOffer(row, item) ? t("CB.Shop.PriceOrBundleHasChanged") : null
      };
    });
    const needsReview = cartItems.some(row => row.reviewReason);

    return {
      initialized: Number.isFinite(Number(shop.bonusGold)),
      bonusGold: Number(shop.bonusGold ?? 0),
      existingCurrencyCp: Number(shop.existingCurrencyCp ?? 0),
      classGoldCp: Number(shop.classGoldCp ?? 0),
      backgroundGoldCp: Number(shop.backgroundGoldCp ?? 0),
      totalBudgetCp,
      spentCp,
      remainingCp,
      overspent: remainingCp < 0,
      existingCurrencyLabel: this.formatCp(Number(shop.existingCurrencyCp ?? 0)),
      classGoldLabel: this.formatCp(Number(shop.classGoldCp ?? 0)),
      backgroundGoldLabel: this.formatCp(Number(shop.backgroundGoldCp ?? 0)),
      bonusGoldLabel: t("CB.Common.CoinGP", { amount: Number(shop.bonusGold ?? 0) }),
      totalBudgetLabel: this.formatCp(totalBudgetCp),
      spentLabel: this.formatCp(spentCp),
      remainingLabel: this.formatCp(Math.max(0, remainingCp)),
      cart: cartItems,
      needsReview,
      hasStock: catalog.items.length > 0,
      cartRows: cart,
      cartCount: cart.reduce((sum, row) => sum + row.quantity, 0),
      hasCartItems: cartItems.length > 0,
      categories: catalog.categories,
      items: catalog.items.map(item => ({
        ...item,
        affordable: item.priceCp <= Math.max(0, remainingCp),
        needsReview: cartItems.some(row => row.uuid === item.uuid && row.reviewReason),
        inCart: cart.find(row => row.uuid === item.uuid)?.quantity ?? 0
      })),
      pendingDirty,
      checkoutRequired,
      checkoutComplete: checkoutBudgetCurrent && this.#cartEquals(pendingCart, committedCart),
      checkoutTransactionId: checkout?.transactionId ?? null,
      checkoutMessage: needsReview
        ? checkoutRequired
          ? t("CB.Shop.RemoveFlaggedItemsBeforeCheckoutAdd")
          : t("CB.Shop.PreviousPurchasesAreSafeToCheck")
        : checkoutRequired
          ? t("CB.Shop.CompleteCheckoutToApplyYourChanges")
          : checkoutBudgetCurrent
            ? t("CB.Shop.YourPurchasesAreSaved")
            : t("CB.Shop.ChooseItemsOrReturnToEquipment")
    };
  }

  static async changePendingQuantity(draft, registry, cart, uuid, delta) {
    const state = DraftManager.getBuildState(draft);
    const shop = state.shop ?? {};
    const catalog = await this.buildCatalog(registry);
    const item = catalog.byUuid.get(uuid);

    const currentCart = this.#sanitizeCart(cart ?? shop.pendingCart ?? shop.cart ?? [], catalog);
    const current = currentCart.find(row => row.uuid === uuid);
    const currentQuantity = current?.quantity ?? 0;
    const nextQuantity = Math.max(0, currentQuantity + Number(delta));
    if (!Number.isSafeInteger(nextQuantity)) throw new Error(t("CB.Shop.InvalidPurchaseQuantity"));
    if (nextQuantity > currentQuantity && (!item || (current && !this.#sameOffer(current, item)))) {
      throw new Error(t("CB.Shop.ThatOfferHasChangedRemoveThe"));
    }
    const nextCart = currentCart.filter(row => row.uuid !== uuid);
    if (nextQuantity > 0) {
      const offer = current ?? item;
      nextCart.push({ uuid, name: offer.name, quantity: nextQuantity, priceCp: offer.priceCp, unitsPerPurchase: offer.unitsPerPurchase });
    }
    if (nextQuantity > currentQuantity && this.#cartSpent(nextCart) > Number(shop.totalBudgetCp ?? 0)) {
      throw new Error(t("CB.Shop.ThereIsNotEnoughRemainingStarting"));
    }
    nextCart.sort((a, b) => (a.name ?? a.uuid).localeCompare(b.name ?? b.uuid, game.i18n.lang));
    await this.savePendingCart(draft, registry, nextCart);
    return nextCart;
  }

  // Backward-compatible wrapper for any already-rendered 0.0.6 template.
  static async changeQuantity(draft, registry, uuid, delta) {
    const state = DraftManager.getBuildState(draft);
    return this.changePendingQuantity(draft, registry, state.shop?.pendingCart ?? state.shop?.cart ?? [], uuid, delta);
  }

  static async savePendingCart(draft, registry, cart) {
    const state = DraftManager.getBuildState(draft);
    const shop = foundry.utils.deepClone(state.shop ?? {});
    const pendingCart = this.#sanitizeCart(cart ?? [], await this.buildCatalog(registry));
    const spentCp = this.#cartSpent(pendingCart);
    const totalBudgetCp = Number(shop.totalBudgetCp ?? 0);
    if (spentCp > totalBudgetCp) throw new Error(t("CB.Shop.TheShoppingCartExceedsTheAvailable"));
    shop.pendingCart = pendingCart;
    shop.cart = pendingCart;
    shop.spentCp = spentCp;
    shop.remainingCp = totalBudgetCp - spentCp;
    DraftManager.stageBuildState(draft, { shop, equipmentSaved: false });
    return shop;
  }

  static async checkout(draft, registry, requestedCart) {
    const state = DraftManager.getBuildState(draft);
    const previousShop = foundry.utils.deepClone(state.shop ?? {});
    const previousCurrency = foundry.utils.deepClone(draft.system.currency ?? {});
    const catalog = await this.buildCatalog(registry);
    const cart = this.#sanitizeCart(requestedCart ?? previousShop.pendingCart ?? previousShop.cart ?? [], catalog);
    const spentCp = this.#cartSpent(cart);
    const totalBudgetCp = Number(previousShop.totalBudgetCp ?? 0);
    if (spentCp > totalBudgetCp) throw new Error(t("CB.Shop.TheShoppingCartExceedsTheAvailable"));

    const transactionId = foundry.utils.randomID?.(16) ?? crypto.randomUUID();
    const purchase = await this.purchaseDocuments(draft, registry, { cart, transactionId });
    const oldShopItems = draft.items.filter(item => item.getFlag(MODULE_ID, "shopPurchase"));
    const oldRootIds = this.#shopPurchaseRootIds(draft);
    const oldShopData = oldShopItems.map(item => item.toObject());
    let newRootIds = [];

    try {
      if (purchase.createData.length) {
        await Item.implementation.createDocuments(purchase.createData, { parent: draft, keepId: true });
      }

      const manifest = this.#buildCheckoutManifest(draft, transactionId, cart, catalog);
      newRootIds = manifest.lines.flatMap(line => line.rootItemIds);

      const remainingCp = Math.max(0, totalBudgetCp - spentCp);
      await draft.update({ "system.currency": this.cpToCurrency(remainingCp) });
      const checkout = {
        transactionId,
        budgetFingerprint: previousShop.budgetFingerprint ?? this.#budgetFingerprint(previousShop),
        spentCp,
        remainingCp,
        committedAt: Date.now(),
        manifest
      };
      const nextShop = {
        ...previousShop,
        pendingCart: cart,
        committedCart: cart,
        cart,
        spentCp,
        remainingCp,
        committedSpentCp: spentCp,
        committedRemainingCp: remainingCp,
        checkout
      };
      await DraftManager.setBuildState(draft, { shop: nextShop, equipmentSaved: false });

      if (oldRootIds.length) {
        const rootsToDelete = oldRootIds.filter(id => !newRootIds.includes(id));
        if (rootsToDelete.length) await draft.deleteEmbeddedDocuments("Item", rootsToDelete, { deleteContents: true });
      }

      return { transactionId, cart, spentCp, remainingCp, manifest };
    } catch (error) {
      try {
        if (newRootIds.length) await draft.deleteEmbeddedDocuments("Item", newRootIds, { deleteContents: true });
        else {
          const transactionRoots = this.#shopPurchaseRootIds(draft, transactionId);
          if (transactionRoots.length) await draft.deleteEmbeddedDocuments("Item", transactionRoots, { deleteContents: true });
        }
        await draft.update({ "system.currency": previousCurrency });
        await DraftManager.setBuildState(draft, { shop: previousShop, equipmentSaved: false });

        const existingIds = new Set(draft.items.map(item => item.id));
        const missingOldData = oldShopData.filter(data => !existingIds.has(data._id));
        if (missingOldData.length) {
          await Item.implementation.createDocuments(missingOldData, { parent: draft, keepId: true });
        }
      } catch (rollbackError) {
        console.error(`${MODULE_ID} | Shop checkout rollback failed.`, rollbackError);
      }
      throw error;
    }
  }

  static async validateCheckout(draft, registry, { allowNoPurchase = true } = {}) {
    const state = DraftManager.getBuildState(draft);
    const shop = state.shop ?? {};
    const catalog = await this.buildCatalog(registry);
    const pendingCart = this.#sanitizeCart(shop.pendingCart ?? shop.cart ?? [], catalog);
    const committedCart = this.#sanitizeCart(shop.committedCart ?? [], catalog);
    const checkout = shop.checkout ?? null;
    const checkoutCurrent = Boolean(checkout?.transactionId && checkout.budgetFingerprint === shop.budgetFingerprint);

    if (!this.#cartEquals(pendingCart, committedCart) || (committedCart.length && !checkoutCurrent)) {
      throw new Error(t("CB.Shop.ReturnToTheShopAndComplete"));
    }
    if (!committedCart.length) {
      if (!allowNoPurchase && !checkoutCurrent) throw new Error(t("CB.Shop.CompleteShopCheckoutBeforeConfirmingStarting"));
      return { cart: [], spentCp: 0, remainingCp: Number(shop.totalBudgetCp ?? 0) };
    }

    if (checkout.spentCp != null && Number(checkout.spentCp) !== this.#cartSpent(committedCart)) {
      throw new Error(t("CB.Shop.TheShopReceiptDoesNotMatch"));
    }
    const transactionId = checkout.transactionId;
    const manifest = checkout.manifest;
    if (manifest?.lines?.length) {
      const missing = [];
      const committed = new Map(committedCart.map(row => [row.uuid, row]));
      for (const line of manifest.lines) {
        const expected = committed.get(line.uuid);
        if (!expected || expected.quantity !== line.quantity || expected.unitsPerPurchase !== (line.unitsPerPurchase ?? 1)) {
          throw new Error(t("CB.Shop.TheShopReceiptHasChangedReview"));
        }
        committed.delete(line.uuid);
        const roots = Array.from(line.rootItemIds ?? []).map(id => draft.items.get(id)).filter(Boolean);
        if (roots.length !== Array.from(line.rootItemIds ?? []).length) {
          missing.push(`${line.name}${Number(line.quantity ?? 1) > 1 ? ` ×${line.quantity}` : ""}`);
          continue;
        }

        const validRoots = roots.every(item =>
          item.getFlag(MODULE_ID, "shopPurchase") &&
          item.getFlag(MODULE_ID, "shopRoot") === true &&
          item.getFlag(MODULE_ID, "shopTransactionId") === transactionId &&
          item.getFlag(MODULE_ID, "shopLineId") === line.lineId &&
          item.getFlag(MODULE_ID, "shopSourceUuid") === line.uuid
        );
        const representedQuantity = roots.reduce((sum, item) =>
          sum + (item.type === "container" ? 1 : Math.max(1, Number(item.system.quantity ?? 1))), 0);
        if (!validRoots || representedQuantity !== expected.quantity * expected.unitsPerPurchase) {
          missing.push(`${line.name}${Number(line.quantity ?? 1) > 1 ? ` ×${line.quantity}` : ""}`);
        }
      }
      for (const row of committed.values()) missing.push(row.name ?? row.uuid);
      if (missing.length) {
        throw new Error(t("CB.Shop.CheckedOutShopPurchaseIsIncomplete", { missing: missing.join(", ") }));
      }
    } else {
      // Compatibility fallback for Drafts checked out with the first 0.0.6 hotfix.
      // New transactions always use the exact root-Item manifest above.
      const actual = new Map();
      for (const item of draft.items) {
        if (!item.getFlag(MODULE_ID, "shopPurchase")) continue;
        if (item.getFlag(MODULE_ID, "shopTransactionId") !== transactionId) continue;
        const explicitRoot = item.getFlag(MODULE_ID, "shopRoot");
        if (explicitRoot === false) continue;
        if ((explicitRoot === undefined || explicitRoot === null) && item.system.container) continue;
        const uuid = item.getFlag(MODULE_ID, "shopSourceUuid");
        if (!uuid) continue;
        const quantity = item.type === "container" ? 1 : Math.max(1, Number(item.system.quantity ?? 1));
        actual.set(uuid, (actual.get(uuid) ?? 0) + quantity);
      }
      const expected = new Map(committedCart.map(row => [row.uuid, row.quantity]));
      const matches = expected.size === actual.size && [...expected.entries()].every(([uuid, quantity]) => actual.get(uuid) === quantity);
      if (!matches) {
        throw new Error(t("CB.Shop.CheckedOutShopItemsNoLonger"));
      }
    }

    return {
      cart: committedCart,
      spentCp: Number(checkout.spentCp ?? this.#cartSpent(committedCart)),
      remainingCp: Number(checkout.remainingCp ?? Math.max(0, Number(shop.totalBudgetCp ?? 0) - this.#cartSpent(committedCart))),
      transactionId
    };
  }

  static async clearCart(draft, { preserveBonus = true } = {}) {
    const state = DraftManager.getBuildState(draft);
    const previous = state.shop ?? {};
    const bonusGold = preserveBonus && Number.isFinite(Number(previous.bonusGold))
      ? Math.max(0, Math.trunc(Number(previous.bonusGold)))
      : undefined;
    const rootIds = this.#shopPurchaseRootIds(draft);
    if (rootIds.length) await draft.deleteEmbeddedDocuments("Item", rootIds, { deleteContents: true });
    const shop = {
      ...(bonusGold === undefined ? {} : { bonusGold }),
      existingCurrencyCp: 0,
      classGoldCp: 0,
      backgroundGoldCp: 0,
      pendingCart: [],
      committedCart: [],
      cart: [],
      totalBudgetCp: 0,
      spentCp: 0,
      remainingCp: 0,
      committedSpentCp: 0,
      committedRemainingCp: 0,
      checkout: null
    };
    await DraftManager.setBuildState(draft, { shop, equipmentSaved: false });
  }

  static async purchaseDocuments(draft, registry, { cart, transactionId }) {
    const catalog = await this.buildCatalog(registry);
    const sanitizedCart = this.#sanitizeCart(cart ?? [], catalog);
    const createData = [];
    for (const row of sanitizedCart) {
      const item = catalog.byUuid.get(row.uuid);
      if (!item || !registry.isUuidAllowed(item.uuid)) {
        throw new Error(t("CB.Shop.TheShoppingCartContainsAnItem"));
      }
      const document = await fromUuid(item.uuid);
      const offer = startingShopOffer(document);
      if (!offer || offer.type !== item.type || offer.identifier !== item.identifier ||
          !this.#sameOffer(row, item) || !this.#sameOffer(row, offer)) {
        throw new Error(t("CB.Shop.TheOfferForHasChangedReopen", { itemName: item.name }));
      }
      const lineId = foundry.utils.randomID?.(16) ?? crypto.randomUUID();
      for (const deliveredQuantity of inventoryCopies(document, row.quantity * row.unitsPerPurchase)) {
        const data = await Item.implementation.createWithContents([document], {
          transformAll: (entry, { depth }) => {
            const object = entry instanceof foundry.abstract.Document
              ? entry.toObject()
              : foundry.utils.deepClone(entry);
            object.flags ??= {};
            object.flags[MODULE_ID] = foundry.utils.mergeObject(object.flags[MODULE_ID] ?? {}, {
              startingEquipment: true,
              shopPurchase: true,
              shopTransactionId: transactionId,
              shopLineId: lineId,
              shopRoot: depth === 0,
              shopSourceUuid: item.uuid,
              shopPurchasedQuantity: depth === 0 ? deliveredQuantity : 0,
              sourceItemName: t("CB.Common.ShoppingCart"),
              shopPriceCp: item.priceCp
            }, { inplace: false, overwrite: true });
            if (depth === 0) {
              foundry.utils.setProperty(object, "system.quantity", deliveredQuantity);
            }
            const armorType = foundry.utils.getProperty(object, "system.type.value");
            if (object.type === "equipment" && ["light", "medium", "heavy", "shield"].includes(armorType)) {
              foundry.utils.setProperty(object, "system.equipped", true);
            }
            return object;
          }
        });
        createData.push(...data);
      }
    }
    return { createData, spentCp: this.#cartSpent(sanitizedCart), cart: sanitizedCart };
  }

  static currencyToCp(currency = {}) {
    return Object.entries(CURRENCY_CP).reduce((total, [denomination, multiplier]) =>
      total + Number(currency?.[denomination] ?? 0) * multiplier, 0);
  }

  static denominationToCp(amount, denomination = "gp") {
    const multiplier = CURRENCY_CP[String(denomination).toLowerCase()] ?? CURRENCY_CP.gp;
    return Math.max(0, Number(amount ?? 0) * multiplier);
  }

  static cpToCurrency(cp) {
    let remaining = Math.max(0, Math.trunc(Number(cp ?? 0)));
    const pp = Math.floor(remaining / CURRENCY_CP.pp);
    remaining -= pp * CURRENCY_CP.pp;
    const gp = Math.floor(remaining / CURRENCY_CP.gp);
    remaining -= gp * CURRENCY_CP.gp;
    const sp = Math.floor(remaining / CURRENCY_CP.sp);
    remaining -= sp * CURRENCY_CP.sp;
    return { pp, gp, ep: 0, sp, cp: remaining };
  }

  static formatCp(cp) {
    let remaining = Math.max(0, Math.trunc(Number(cp ?? 0)));
    const parts = [];
    const pp = Math.floor(remaining / CURRENCY_CP.pp);
    if (pp) {
      parts.push(t("CB.Common.CoinPP", { amount: pp }));
      remaining -= pp * CURRENCY_CP.pp;
    }
    const gp = Math.floor(remaining / CURRENCY_CP.gp);
    if (gp) {
      parts.push(t("CB.Common.CoinGP", { amount: gp }));
      remaining -= gp * CURRENCY_CP.gp;
    }
    const sp = Math.floor(remaining / CURRENCY_CP.sp);
    if (sp) {
      parts.push(t("CB.Common.CoinSP", { amount: sp }));
      remaining -= sp * CURRENCY_CP.sp;
    }
    if (remaining || !parts.length) parts.push(t("CB.Common.CoinCP", { amount: remaining }));
    return parts.join(" · ");
  }


  /** What a Checkout that never finished left on the draft, or the purchases that it was replacing. */
  static orphanRootIds(draft, transactionId = null) {
    const kept = new Set(this.#shopPurchaseRootIds(draft).filter(id => {
      const own = draft.items.get(id).getFlag(MODULE_ID, "shopTransactionId");
      return !own || own === transactionId;
    }));
    return this.#shopPurchaseRootIds(draft).filter(id => !kept.has(id));
  }

  static #shopPurchaseRootIds(draft, transactionId = null) {
    return draft.items
      .filter(item => {
        if (!item.getFlag(MODULE_ID, "shopPurchase")) return false;
        if (transactionId && item.getFlag(MODULE_ID, "shopTransactionId") !== transactionId) return false;
        const explicitRoot = item.getFlag(MODULE_ID, "shopRoot");
        if (explicitRoot !== undefined && explicitRoot !== null) return explicitRoot === true;
        // Compatibility with the earliest 0.0.6 transaction format.
        return !item.system.container;
      })
      .map(item => item.id);
  }

  static #buildCheckoutManifest(draft, transactionId, cart, catalog) {
    const transactionRoots = draft.items.filter(item =>
      item.getFlag(MODULE_ID, "shopPurchase") &&
      item.getFlag(MODULE_ID, "shopRoot") === true &&
      item.getFlag(MODULE_ID, "shopTransactionId") === transactionId
    );
    const lines = [];
    for (const row of cart) {
      const catalogItem = catalog.byUuid.get(row.uuid);
      const roots = transactionRoots.filter(item => item.getFlag(MODULE_ID, "shopSourceUuid") === row.uuid);
      const lineIds = new Set(roots.map(item => item.getFlag(MODULE_ID, "shopLineId")).filter(Boolean));
      const representedQuantity = roots.reduce((sum, item) =>
        sum + (item.type === "container" ? 1 : Math.max(1, Number(item.system.quantity ?? 1))), 0);
      if (!roots.length || lineIds.size !== 1 || representedQuantity !== row.quantity * row.unitsPerPurchase) {
        throw new Error(t("CB.Shop.UnableToVerifyTheCheckedOut", { catalogItemName: catalogItem?.name ?? row.uuid }));
      }
      lines.push({
        lineId: [...lineIds][0],
        uuid: row.uuid,
        name: catalogItem?.name ?? row.uuid,
        quantity: row.quantity,
        unitsPerPurchase: row.unitsPerPurchase,
        rootItemIds: roots.map(item => item.id)
      });
    }
    return { version: 2, lines };
  }

  static #budgetFingerprint(shop) {
    return JSON.stringify({
      existingCurrencyCp: Number(shop.existingCurrencyCp ?? 0),
      classGoldCp: Number(shop.classGoldCp ?? 0),
      backgroundGoldCp: Number(shop.backgroundGoldCp ?? 0),
      bonusGold: Number(shop.bonusGold ?? 0),
      totalBudgetCp: Number(shop.totalBudgetCp ?? 0)
    });
  }

  static #cartEquals(left, right) {
    const normalize = cart => [...Array.from(cart ?? [])]
      .map(row => `${row.uuid}:${row.quantity}:${row.priceCp}:${row.unitsPerPurchase}`)
      .sort();
    const a = normalize(left);
    const b = normalize(right);
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }

  static #sameOffer(row, item) {
    return row.priceCp === item.priceCp && row.unitsPerPurchase === item.unitsPerPurchase;
  }

  // Never reprice a receipt or discard rows because their source is now
  // disabled. Earlier carts bought one unit per click. New purchases explicitly
  // capture the compendium bundle size, so both formats can be validated.
  static #sanitizeCart(cart, catalog) {
    const consolidated = new Map();
    for (const row of cart ?? []) {
      const item = catalog.byUuid.get(row.uuid);
      const quantity = Number(row.quantity ?? 0);
      if (quantity === 0) continue;
      const priceCp = Number(row.priceCp ?? item?.priceCp);
      const unitsPerPurchase = Number(row.unitsPerPurchase ?? 1);
      const previous = consolidated.get(row.uuid);
      const count = (previous?.quantity ?? 0) + quantity;
      if (!row.uuid || ![quantity, priceCp, unitsPerPurchase].every(n => Number.isSafeInteger(n) && n > 0) ||
          !Number.isSafeInteger(count * priceCp) || !Number.isSafeInteger(count * unitsPerPurchase) ||
          (previous && !this.#sameOffer(previous, { priceCp, unitsPerPurchase }))) {
        throw new Error(t("CB.Shop.InvalidShoppingCartEntryReviewThe"));
      }
      consolidated.set(row.uuid, { uuid: row.uuid, name: row.name ?? item?.name, quantity: count, priceCp, unitsPerPurchase });
    }
    return [...consolidated.values()];
  }

  static #cartSpent(cart) {
    return Array.from(cart ?? []).reduce((total, row) =>
      total + Math.max(0, Number(row.quantity ?? 0)) * Math.max(0, Number(row.priceCp ?? 0)), 0);
  }

  static #catalogItem(option) {
    const { priceCp, unitsPerPurchase, categoryIds } = option;
    return {
      id: option.id,
      uuid: option.uuid,
      identifier: option.identifier,
      name: option.name,
      img: option.img,
      type: option.type,
      sourceId: option.sourceId,
      sourceLabel: option.sourceLabel,
      sourceRank: option.sourceRank,
      search: `${option.name} ${option.identifier} ${option.sourceLabel}`.toLowerCase(),
      categoryIds,
      categoriesText: categoryIds.join(" "),
      priceCp,
      priceLabel: this.formatCp(priceCp),
      unitsPerPurchase
    };
  }

  static #categoryTree(items) {
    const countFor = id => items.filter(item => item.categoryIds.includes(id)).length;
    const build = definitions => definitions.map(definition => {
      const children = build(definition.children ?? []);
      const count = countFor(definition.id);
      return { ...definition, count, children, hasChildren: children.length > 0 };
    }).filter(definition => definition.count > 0);
    return build(CATEGORY_DEFINITIONS);
  }
}
