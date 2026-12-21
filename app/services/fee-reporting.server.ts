import { feeEvent, reversalEvent } from "../lib/billing-events";
import type { AdminGraphql } from "./admin.server";
import { sendBillingEvent } from "./app-events.server";
import type { ChargeFn, CreditFn } from "./billing-ledger.server";
import { shopGid } from "./shop-id.server";

/** Reports an order's fee to Shopify, which bills it to the store; returns the event's key, or "" for a free order. */
export const reportFee =
  (admin: AdminGraphql): ChargeFn =>
  async (_shop, orderId, cents) => {
    const event = feeEvent({ shopGid: await shopGid(admin), orderId, cents, at: new Date() });
    return event ? sendBillingEvent(event) : "";
  };

/** Takes a refunded fee back off the store's bill (a negative amount); returns the event's key, or "" when there is nothing to credit. */
export const reportCredit =
  (admin: AdminGraphql): CreditFn =>
  async (_shop, orderId, cents, creditedBefore) => {
    const event = reversalEvent({ shopGid: await shopGid(admin), orderId, cents, creditedBefore, at: new Date() });
    return event ? sendBillingEvent(event) : "";
  };
