import { bestTier, tierLabel } from "./offers";
import type { BundleOffer, Offer, OffersConfig, QuantityOffer } from "./offers";

/** One line of a cart, as the discount Function sees it. */
export interface CartLine {
  id: string;
  /** The line's product (gid://shopify/Product/...). */
  productId: string;
  quantity: number;
  /** The price of one item in the cart's currency. */
  unit: number;
}

/** A discount on some of a line's items. */
export interface Candidate {
  lineId: string;
  /** How many of the line's items get the discount. */
  quantity: number;
  /** "percent": a percentage of those items. "amount": an amount off each item, or off all of them (see `each`). */
  kind: "percent" | "amount";
  value: number;
  /** True when `value` is taken off each item, false when it is the total taken off the `quantity` items. */
  each: boolean;
  message: string;
  offerId: string;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * The discounts for a cart. A line's item gets at most one discount: bundles are applied first
 * (the one that saves the most per bundle goes first), then quantity breaks on the items that are
 * left. The Function turns these into Shopify's cart operations.
 */
export function calcDiscounts(lines: readonly CartLine[], config: OffersConfig): Candidate[] {
  const remaining = new Map<string, number>(lines.map((line) => [line.id, line.quantity]));
  const linesOf = (productId: string) => lines.filter((line) => line.productId === productId);
  const left = (productId: string) =>
    linesOf(productId).reduce((sum, line) => sum + (remaining.get(line.id) ?? 0), 0);
  const candidates: Candidate[] = [];

  const enabled = config.offers.filter((offer) => offer.enabled);
  const bundles = enabled.filter((offer): offer is BundleOffer => offer.type === "bundle");
  const quantities = enabled.filter((offer): offer is QuantityOffer => offer.type === "quantity");

  // ---- bundles: the one that saves the most per bundle first ----
  const perBundle = (offer: BundleOffer): number => {
    const set = offer.items.reduce((sum, item) => {
      const unit = linesOf(item.productId)[0]?.unit ?? 0;
      return sum + unit * item.quantity;
    }, 0);
    return offer.kind === "percent" ? (set * offer.value) / 100 : Math.min(offer.value, set);
  };
  const ranked = bundles
    .map((offer, order) => ({ offer, order, saves: perBundle(offer) }))
    .sort((a, b) => b.saves - a.saves || a.order - b.order);

  for (const { offer } of ranked) {
    const sets = Math.min(...offer.items.map((item) => Math.floor(left(item.productId) / item.quantity)));
    if (!Number.isFinite(sets) || sets < 1) continue;

    // Take the bundle's items from the cart, line by line.
    const taken: { line: CartLine; units: number }[] = [];
    for (const item of offer.items) {
      let need = sets * item.quantity;
      for (const line of linesOf(item.productId)) {
        const have = remaining.get(line.id) ?? 0;
        const units = Math.min(have, need);
        if (units <= 0) continue;
        taken.push({ line, units });
        remaining.set(line.id, have - units);
        need -= units;
        if (need === 0) break;
      }
    }

    if (offer.kind === "percent") {
      for (const { line, units } of taken) {
        candidates.push({ lineId: line.id, quantity: units, kind: "percent", value: offer.value, each: false, message: offer.title, offerId: offer.id });
      }
      continue;
    }

    // An amount off each bundle, shared out in proportion to what each part is worth.
    const worth = taken.reduce((sum, part) => sum + part.line.unit * part.units, 0);
    const total = Math.min(cents(offer.value * sets), cents(worth));
    let given = 0;
    taken.forEach((part, index) => {
      const share =
        index === taken.length - 1 ? cents(total - given) : cents((total * part.line.unit * part.units) / worth);
      given = cents(given + share);
      if (share > 0) {
        candidates.push({ lineId: part.line.id, quantity: part.units, kind: "amount", value: share, each: false, message: offer.title, offerId: offer.id });
      }
    });
  }

  // ---- quantity breaks on what is left ----
  for (const offer of quantities) {
    const mine = offer.productIds.flatMap((productId) => linesOf(productId));
    const count = mine.reduce((sum, line) => sum + (remaining.get(line.id) ?? 0), 0);
    const tier = bestTier(offer.tiers, count);
    if (!tier) continue;
    for (const line of mine) {
      const units = remaining.get(line.id) ?? 0;
      if (units <= 0) continue;
      remaining.set(line.id, 0);
      const message = offer.title ? `${offer.title}: ${tierLabel(tier)}` : tierLabel(tier);
      candidates.push({
        lineId: line.id,
        quantity: units,
        kind: tier.kind,
        value: tier.kind === "amount" ? cents(Math.min(tier.value, line.unit)) : tier.value,
        each: true,
        message,
        offerId: offer.id,
      });
    }
  }

  return candidates.filter((candidate) => candidate.value > 0 && candidate.quantity > 0);
}

/** For the storefront: the offers that apply to a product, with its tiers or bundles. */
export function offersForProduct(config: OffersConfig, productId: string): Offer[] {
  return config.offers.filter(
    (offer) =>
      offer.enabled &&
      (offer.type === "quantity"
        ? offer.productIds.includes(productId)
        : offer.items.some((item) => item.productId === productId)),
  );
}
