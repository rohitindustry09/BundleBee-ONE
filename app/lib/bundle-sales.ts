import { toCents } from "./billing-fee";
import { usdCents } from "./currency";

/** The parts of an `orders/paid` (or `orders/updated`) payload that BundleBee reads: no customer fields. */
export interface OrderPayload {
  id?: number | string;
  admin_graphql_api_id?: string;
  currency?: string;
  /** True for an order placed with a payment gateway in test mode: it is not a real sale. */
  test?: boolean;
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

/**
 * BundleBee's discounts in the store are named "BundleBee ...", but at checkout each discount carries the
 * offer's own text ("Buy 4, save 20%"), and that is the title an order records. So an order's discount is
 * BundleBee's when it is named "BundleBee ..." or its title is one of the shop's offer texts (`known`,
 * lower case, each pointing at its offer; see messageIndex in offers.ts).
 */
const OWN_TITLE = /^bundlebee/i;

/** The offer ids by discount text, in lower case. */
export type KnownMessages = Readonly<Record<string, string>>;

export interface BundleSales {
  /** What the shopper paid for the bundle items, in cents (after the discount). */
  cents: number;
  /** The same, split by the offer each line was added for (`_bb`); lines without one are under "other". */
  byOffer: Record<string, number>;
  /** The same, by order line id: refunds name lines, so credits can be matched. */
  byLine: Record<string, number>;
}

const money = (set: Money | undefined, plain: string | undefined) => toCents(set?.shop_money?.amount ?? plain);

/** The offer behind the biggest of a line's BundleBee discounts. */
function biggestOwn(allocations: NonNullable<OrderLine["discount_allocations"]>, ours: ReadonlyMap<number, string>): string {
  let best = "other";
  let most = -1;
  for (const allocation of allocations) {
    const amount = money(allocation.amount_set, allocation.amount);
    if (amount > most) {
      most = amount;
      best = ours.get(allocation.discount_application_index ?? -1) ?? "other";
    }
  }
  return best;
}

/**
 * The value of the bundle items in an order: lines that BundleBee's discount reduced, and lines
 * added for an offer (gifts and upsells carry the offer's id in `_bb`). Whole carts are not billed,
 * only these items, and only what the shopper actually paid for them.
 */
export function bundleSales(order: OrderPayload, known: KnownMessages = {}): BundleSales {
  // The discounts that are ours, each with the offer it came from ("other" when that is not known).
  const ours = new Map<number, string>();
  (order.discount_applications ?? []).forEach((application, index) => {
    const title = (application.title ?? "").trim();
    const offerId = Object.hasOwn(known, title.toLowerCase()) ? known[title.toLowerCase()] : undefined;
    if (offerId !== undefined) ours.set(index, offerId);
    else if (OWN_TITLE.test(title)) ours.set(index, "other");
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
    const key = ref ? ref.split("|")[0] ?? "other" : biggestOwn(ownAllocations, ours);
    byOffer[key] = (byOffer[key] ?? 0) + paid;
    if (line.id !== undefined) byLine[String(line.id)] = paid;
  }
  return { cents: total, byOffer, byLine };
}

/**
 * The same sales in US cents. `bundleSales` reads the store's own currency (the shop money of the order); billing works
 * in dollars, so each amount is converted at the rate of the day. The total is converted on its own, so rounding the
 * parts never moves it.
 */
export function scaleSales(sales: BundleSales, rate: number): BundleSales {
  const scaleAll = (parts: Record<string, number>) => Object.fromEntries(Object.entries(parts).map(([key, cents]) => [key, usdCents(cents, rate)]));
  return { cents: usdCents(sales.cents, rate), byOffer: scaleAll(sales.byOffer), byLine: scaleAll(sales.byLine) };
}

/** What the whole order came to, in cents (shop currency when both are given). */
export const orderTotalCents = (order: OrderPayload) => money(order.total_price_set, order.total_price);
