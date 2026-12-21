import { createHash } from "node:crypto";

/**
 * The usage meter the Performance plan bills on. One unit is one cent of BundleBee fee, priced at $0.01 a unit, so
 * the app works out every fee itself (free orders, the $5 order cap, the $49 period cap) and Shopify only bills it.
 * The handle must match the meter set up on the plan in the Partner Dashboard exactly.
 */
export const BUNDLE_FEE_METER = "bundle_fee";

/** One event for Shopify's App Events API. */
export interface BillingEvent {
  shop_id: string;
  event_handle: string;
  timestamp: string;
  idempotency_key: string;
  attributes: { value: number };
}

/** A key of at most 64 characters (Shopify's limit) that is the same for the same input and different for different ones. */
const keyFor = (prefix: string, ...parts: (string | number)[]) =>
  `${prefix}_${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 40)}`;

function event(shopGid: string, value: number, key: string, at: Date): BillingEvent {
  return { shop_id: shopGid, event_handle: BUNDLE_FEE_METER, timestamp: at.toISOString(), idempotency_key: key, attributes: { value } };
}

/** The event that charges an order's fee; null for a free order. The key comes from the order, so a retried webhook never charges twice. */
export function feeEvent(input: { shopGid: string; orderId: string; cents: number; at: Date }): BillingEvent | null {
  if (!(input.cents > 0)) return null;
  return event(input.shopGid, Math.round(input.cents), keyFor("fee", input.shopGid, input.orderId), input.at);
}

/**
 * The event that takes a refunded fee back off the meter: a negative value. The key includes how much was credited
 * before, so two credits on one order are two events and one credit retried is still one.
 */
export function reversalEvent(input: { shopGid: string; orderId: string; cents: number; creditedBefore: number; at: Date }): BillingEvent | null {
  if (!(input.cents > 0)) return null;
  return event(input.shopGid, -Math.round(input.cents), keyFor("credit", input.shopGid, input.orderId, input.creditedBefore), input.at);
}
