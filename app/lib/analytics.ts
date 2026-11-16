import { tierLabel } from "./offers";
import type { Offer } from "./offers";

/** One recent order, reduced to what the numbers need. */
export interface OrderRow {
  id: string;
  /** What the customer paid for the order, in the store's currency. */
  total: number;
  /** Discounts taken off lines: the name Shopify shows for the discount, and how much it took off. */
  discounts: { title: string; amount: number }[];
}

export interface OfferStat {
  /** The offer the discount name belongs to, or null for BundleBee discounts that match no offer name. */
  offerId: string | null;
  title: string;
  orders: number;
  discount: number;
}

export interface Analytics {
  orders: number;
  ordersWithOffers: number;
  /** What customers paid in the orders that used an offer. */
  revenueWithOffers: number;
  /** What the offers took off, in total. */
  discountGiven: number;
  /** Average order value with and without an offer; null when there are no orders of that kind. */
  aovWith: number | null;
  aovWithout: number | null;
  /** How much higher (or lower) orders with an offer are, as a percentage; null when it cannot be told. */
  liftPercent: number | null;
  topOffers: OfferStat[];
}

/** The titles of the discounts BundleBee makes in a store; an order discount with one of these is ours. */
export const DISCOUNT_TITLE_PREFIX = "BundleBee";

const round = (n: number) => Math.round(n * 100) / 100;

/** Every name an offer's discount can show on an order: its own title and each tier's words. */
function namesOf(offer: Offer): string[] {
  return offer.type === "quantity" ? [offer.title, ...offer.tiers.map((tier) => tierLabel(tier))] : [offer.title];
}

/** The offer a discount name belongs to, if exactly one offer uses it; the first when several do. */
export function offerForTitle(title: string, offers: readonly Offer[]): Offer | null {
  return offers.find((offer) => namesOf(offer).includes(title)) ?? null;
}

const isOurs = (title: string, offers: readonly Offer[]) => title.startsWith(DISCOUNT_TITLE_PREFIX) || offerForTitle(title, offers) !== null;

/**
 * The numbers for the Dashboard, from recent orders. An order counts as using an offer when one of
 * its discounts is one of BundleBee's, found by the discount's name (the discount BundleBee makes is
 * called "BundleBee offers…", and the discount lines carry the offer's own wording).
 */
export function summarizeOrders(orders: readonly OrderRow[], offers: readonly Offer[]): Analytics {
  const withOffers: OrderRow[] = [];
  const without: OrderRow[] = [];
  const stats = new Map<string, OfferStat>();
  let discountGiven = 0;

  for (const order of orders) {
    const ours = order.discounts.filter((discount) => isOurs(discount.title, offers));
    if (ours.length === 0) {
      without.push(order);
      continue;
    }
    withOffers.push(order);
    const countedHere = new Set<string>();
    for (const discount of ours) {
      discountGiven += discount.amount;
      const offer = offerForTitle(discount.title, offers);
      const key = offer?.id ?? "other";
      const stat = stats.get(key) ?? { offerId: offer?.id ?? null, title: offer?.title ?? "Other BundleBee discounts", orders: 0, discount: 0 };
      stat.discount = round(stat.discount + discount.amount);
      if (!countedHere.has(key)) {
        stat.orders += 1;
        countedHere.add(key);
      }
      stats.set(key, stat);
    }
  }

  const average = (rows: readonly OrderRow[]) => (rows.length === 0 ? null : round(rows.reduce((sum, row) => sum + row.total, 0) / rows.length));
  const aovWith = average(withOffers);
  const aovWithout = average(without);

  return {
    orders: orders.length,
    ordersWithOffers: withOffers.length,
    revenueWithOffers: round(withOffers.reduce((sum, row) => sum + row.total, 0)),
    discountGiven: round(discountGiven),
    aovWith,
    aovWithout,
    liftPercent: aovWith !== null && aovWithout !== null && aovWithout > 0 ? round(((aovWith - aovWithout) / aovWithout) * 100) : null,
    topOffers: [...stats.values()].sort((a, b) => b.orders - a.orders || b.discount - a.discount).slice(0, 5),
  };
}
