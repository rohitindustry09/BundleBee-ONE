import { toCents } from "./billing-fee";

/** The parts of an `orders/paid` (or `orders/updated`) payload that BundleBee reads: no customer fields. */
export interface OrderPayload {
  id?: number | string;
  admin_graphql_api_id?: string;
  currency?: string;
  total_price?: string;
  total_price_set?: Money;
  line_items?: OrderLine[];
  discount_applications?: { title?: string; type?: string }[];
}

interface Money {
  shop_money?: { amount?: string };
}

interface OrderLine {
  id?: number | string;
  quantity?: number;
  price?: string;
  price_set?: Money;
  properties?: { name?: string; value?: string }[];
  discount_allocations?: { amount?: string; amount_set?: Money; discount_application_index?: number }[];
}

/** BundleBee's own discounts are named "BundleBee ..." (see offers.server). */
const OWN_TITLE = /^bundlebee/i;

export interface BundleSales {
  /** What the shopper paid for the bundle items, in cents (after the discount). */
  cents: number;
  /** The same, split by the offer each line was added for (`_bb`); lines without one are under "other". */
  byOffer: Record<string, number>;
  /** The same, by order line id: refunds name lines, so credits can be matched. */
  byLine: Record<string, number>;
}

const money = (set: Money | undefined, plain: string | undefined) => toCents(set?.shop_money?.amount ?? plain);

/**
 * The value of the bundle items in an order: lines that BundleBee's discount reduced, and lines
 * added for an offer (gifts and upsells carry the offer's id in `_bb`). Whole carts are not billed,
 * only these items, and only what the shopper actually paid for them.
 */
export function bundleSales(order: OrderPayload): BundleSales {
  const ours = new Set<number>();
  (order.discount_applications ?? []).forEach((application, index) => {
    if (OWN_TITLE.test(application.title ?? "")) ours.add(index);
  });

  const byOffer: Record<string, number> = {};
  const byLine: Record<string, number> = {};
  let total = 0;
  for (const line of order.line_items ?? []) {
    const ref = line.properties?.find((property) => property.name === "_bb")?.value || null;
    const allocations = line.discount_allocations ?? [];
    const ownAllocations = allocations.filter((allocation) => ours.has(allocation.discount_application_index ?? -1));
    if (ref === null && ownAllocations.length === 0) continue;

    const gross = money(line.price_set, line.price) * (line.quantity ?? 0);
    const discounted = allocations.reduce((sum, allocation) => sum + money(allocation.amount_set, allocation.amount), 0);
    const paid = Math.max(0, gross - discounted);
    total += paid;
    const key = ref ? ref.split("|")[0] ?? "other" : "other";
    byOffer[key] = (byOffer[key] ?? 0) + paid;
    if (line.id !== undefined) byLine[String(line.id)] = paid;
  }
  return { cents: total, byOffer, byLine };
}

/** BundleBee prices in US dollars only; any other store currency is not metered yet. */
export const isUsd = (order: OrderPayload) => (order.currency ?? "USD").toUpperCase() === "USD";

/** What the whole order came to, in cents (shop currency when both are given). */
export const orderTotalCents = (order: OrderPayload) => money(order.total_price_set, order.total_price);
