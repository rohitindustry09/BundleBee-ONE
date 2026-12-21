import db from "../db.server";
import { addOrder, feeForOrder } from "../lib/billing-fee";
import type { OrderFee } from "../lib/billing-fee";
import { periodKeyFor, refundCredit } from "../lib/billing-period";
import { bundleSales, orderTotalCents, scaleSales } from "../lib/bundle-sales";
import type { KnownMessages, OrderPayload } from "../lib/bundle-sales";
import { currencyOf, usdCents } from "../lib/currency";
import { RateUnavailableError } from "./exchange-rate.server";

/** Reports an order's fee to Shopify as a billing event; returns the event's key. The key comes from the order, so a retry never charges twice. */
export type ChargeFn = (shop: string, orderId: string, cents: number) => Promise<string>;
/** Takes a refunded fee back off the store's meter; returns the event's key. `creditedBefore` is what this order had already been credited. */
export type CreditFn = (shop: string, orderId: string, cents: number, creditedBefore: number) => Promise<string>;

/** What one unit of a currency is worth in US dollars right now. Throws `RateUnavailableError` when that cannot be found. */
export type RateFn = (currency: string) => Promise<number>;

/** With no rate source given, only dollars can be recorded: any other currency is refused rather than billed at a guess. */
const dollarsOnly: RateFn = async (currency) => {
  if (currency === "USD") return 1;
  throw new RateUnavailableError(currency);
};

export type OrderResult =
  | { kind: "recorded"; feeCents: number; bundleCents: number; free: boolean }
  | { kind: "skipped"; reason: "duplicate" | "no-order-id" | "test-order" };

/** The order's global id, the same form a refund's order is turned into, so the two always meet. */
const orderIdOf = (order: OrderPayload) => order.admin_graphql_api_id ?? (order.id !== undefined ? `gid://shopify/Order/${order.id}` : "");

/** The store's billing row; a store BundleBee has not seen is on the way to a subscription. */
async function shopRow(shop: string) {
  return db.billingShop.findUnique({ where: { shop } });
}

/**
 * Records a paid order's bundle sales and works out its fee. Safe to run twice for the same order:
 * the second run finds it and does nothing. The Shopify charge is made before the order is saved,
 * under a key made from the order, so a failure between the two cannot charge anyone twice.
 *
 * Billing is in US dollars whatever the store sells in: an order in another currency is turned into dollars at the rate of
 * the day, and that rate is saved with the order so a refund is credited at the same rate. Every order counts, in every
 * currency, so the free orders and the limits work the same everywhere. If no rate can be had an error is raised and nothing
 * is saved, so Shopify retries the webhook later; the shop's offers never depend on this.
 */
export async function recordOrder(
  shop: string,
  order: OrderPayload,
  charge: ChargeFn,
  now: Date = new Date(),
  known: KnownMessages = {},
  rateFor: RateFn = dollarsOnly,
): Promise<OrderResult> {
  const orderId = orderIdOf(order);
  if (!orderId) return { kind: "skipped", reason: "no-order-id" };
  // A test order (paid with a gateway in test mode) is not a sale: it is never counted or charged.
  if (order.test === true) return { kind: "skipped", reason: "test-order" };
  if (await db.billingEvent.findUnique({ where: { shop_orderId: { shop, orderId } } })) {
    return { kind: "skipped", reason: "duplicate" };
  }

  const currency = currencyOf(order);
  const rate = currency === "USD" ? 1 : await rateFor(currency);
  if (!(Number.isFinite(rate) && rate > 0)) throw new RateUnavailableError(currency);
  const sales = scaleSales(bundleSales(order, known), rate);
  const orderCents = usdCents(orderTotalCents(order), rate);
  if (sales.cents <= 0) {
    // An order with no bundle items is kept only as a total, so the Overview can say what share of orders had bundles.
    await db.billingEvent.create({
      data: { shop, orderId, periodKey: periodKeyFor(null, now), bundleCents: 0, orderCents, feeCents: 0, free: false, byOffer: "{}", lines: "{}", currency, rateToUsd: rate },
    });
    return { kind: "recorded", feeCents: 0, bundleCents: 0, free: false };
  }

  const billing = await shopRow(shop);
  const paid = billing?.status === "active";
  // Only the Performance plan is billed per order; the Unlimited plan is a flat monthly charge.
  const chargeable = paid && billing?.plan === "performance";
  const unlimited = paid && billing?.plan === "unlimited";
  const periodKey = periodKeyFor(billing?.periodStart ?? null, now);
  const usage = await db.billingUsage.findUnique({ where: { shop_periodKey: { shop, periodKey } } });
  const state = { salesCents: usage?.salesCents ?? 0, feeCents: usage?.feeCents ?? 0, orders: usage?.orders ?? 0 };

  // A store on the free plan is charged nothing, but its orders use up the 10 free ones. Development stores that are free
  // are never counted, and an Unlimited store pays its flat charge to Shopify, so none of its orders is "free".
  const onFreePlan = !paid && billing?.status !== "dev_free";
  const fee: OrderFee = chargeable ? feeForOrder(state, sales.cents) : { feeCents: 0, free: !unlimited, capped: false };
  let usageRecordId: string | null = null;
  if (chargeable && fee.feeCents > 0) {
    usageRecordId = await charge(shop, orderId, fee.feeCents);
  }

  const next = chargeable
    ? addOrder(state, sales.cents, fee)
    : { ...state, salesCents: state.salesCents + sales.cents, orders: state.orders + (onFreePlan || unlimited ? 1 : 0) };
  const usedFree = (chargeable && fee.free) || onFreePlan ? 1 : 0;
  await db.$transaction([
    db.billingEvent.create({
      data: {
        shop,
        orderId,
        periodKey,
        bundleCents: sales.cents,
        orderCents,
        currency,
        rateToUsd: rate,
        feeCents: fee.feeCents,
        free: fee.free,
        usageRecordId,
        byOffer: JSON.stringify(sales.byOffer),
        lines: JSON.stringify(sales.byLine),
      },
    }),
    db.billingUsage.upsert({
      where: { shop_periodKey: { shop, periodKey } },
      create: {
        shop,
        periodKey,
        salesCents: next.salesCents,
        feeCents: next.feeCents,
        orders: next.orders,
        freeOrdersUsed: usedFree,
        capHit: fee.capped,
      },
      update: {
        salesCents: next.salesCents,
        feeCents: next.feeCents,
        orders: next.orders,
        freeOrdersUsed: { increment: usedFree },
        capHit: fee.capped ? true : undefined,
      },
    }),
  ]);
  return { kind: "recorded", feeCents: fee.feeCents, bundleCents: sales.cents, free: fee.free };
}

export interface RefundPayload {
  order_id?: number | string;
  refund_line_items?: { line_item_id?: number | string; subtotal?: number | string; subtotal_set?: { shop_money?: { amount?: string } } }[];
}

/**
 * A refund: the fee on the refunded bundle items is credited back to the store, in proportion, and
 * never twice for the same part. The sheet's rule: refunded or cancelled orders are credited back.
 */
export async function recordRefund(shop: string, refund: RefundPayload, credit: CreditFn, options: { orderGid?: string; full?: boolean } = {}): Promise<number> {
  const { orderGid, full = false } = options;
  const orderId = orderGid ?? (refund.order_id !== undefined ? `gid://shopify/Order/${refund.order_id}` : "");
  if (!orderId) return 0;
  const event = await db.billingEvent.findUnique({ where: { shop_orderId: { shop, orderId } } });
  if (!event || event.feeCents <= 0) return 0;

  const lines = JSON.parse(event.lines) as Record<string, number>;
  // The order was billed at a rate, kept with it, so the refund (in the store's currency) is turned into dollars at the same one.
  const rate = event.rateToUsd > 0 ? event.rateToUsd : 1;
  // A cancelled order is refunded in full.
  const refundedBundleCents = full ? event.bundleCents : (refund.refund_line_items ?? []).reduce((sum, item) => {
    const paid = lines[String(item.line_item_id)];
    if (paid === undefined) return sum;
    const refunded = usdCents(Math.round(Number(item.subtotal_set?.shop_money?.amount ?? item.subtotal ?? 0) * 100), rate);
    return sum + Math.min(paid, Number.isFinite(refunded) ? refunded : 0);
  }, 0);

  const cents = refundCredit({
    feeCents: event.feeCents,
    bundleCents: event.bundleCents,
    creditedCents: event.creditedCents,
    refundedBundleCents,
  });
  if (cents <= 0) return 0;
  await credit(shop, orderId, cents, event.creditedCents);
  await db.billingEvent.update({ where: { id: event.id }, data: { creditedCents: { increment: cents } } });
  return cents;
}

/** How long order records are kept: long enough for a refund or a billing question, then they go. */
export const RETENTION_MONTHS = 24;

/** The date before which records are past their retention. */
export function retentionCutoff(now: Date = new Date()): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
  return cutoff;
}

/**
 * Deletes a store's order records and period totals older than the retention period. Runs whenever
 * one of the store's orders is recorded, so every store that is in use is cleaned as it goes.
 */
export async function purgeOldRecords(shop: string, now: Date = new Date()): Promise<void> {
  const cutoff = retentionCutoff(now);
  await db.$transaction([
    db.billingEvent.deleteMany({ where: { shop, createdAt: { lt: cutoff } } }),
    db.billingUsage.deleteMany({ where: { shop, updatedAt: { lt: cutoff } } }),
  ]);
}
