export interface LogEvent {
  orderId: string;
  createdAt: Date;
  bundleCents: number;
  feeCents: number;
  creditedCents: number;
  free: boolean;
  /** The store's currency when the order was billed, and what one unit of it was worth in dollars then. */
  currency?: string;
  rateToUsd?: number;
}

export interface LogRow {
  orderId: string;
  /** The order number shown to the merchant: the id's last part. */
  orderRef: string;
  date: Date;
  bundleCents: number;
  /** What was first charged for the order. */
  feeCents: number;
  /** What was credited back for refunds. */
  creditCents: number;
  /** What the order costs after credits. */
  netFeeCents: number;
  free: boolean;
  /** The currency the order was placed in, and the rate it was billed at: the amounts above are dollars. */
  currency: string;
  rate: number;
}

export interface LogTotals {
  bundleCents: number;
  feeCents: number;
  creditCents: number;
  netFeeCents: number;
}

/** "gid://shopify/Order/123" becomes "123". */
export const orderRef = (orderId: string): string => orderId.split("/").pop() || orderId;

/**
 * The billing log: one row per order that had bundle items, newest first. Orders with no bundle
 * items are only kept for the Overview shares and are not part of billing, so they are left out.
 */
export function billingLogRows(events: readonly LogEvent[]): LogRow[] {
  return events
    .filter((event) => event.bundleCents > 0)
    .map((event) => {
      const credit = Math.min(Math.max(0, event.creditedCents), event.feeCents);
      // An order with no usable rate is shown as dollars, so an amount is never worked out at a wrong rate.
      const known = event.currency !== undefined && event.rateToUsd !== undefined && event.rateToUsd > 0;
      return {
        orderId: event.orderId,
        orderRef: orderRef(event.orderId),
        date: event.createdAt,
        bundleCents: event.bundleCents,
        feeCents: event.feeCents,
        creditCents: credit,
        netFeeCents: event.feeCents - credit,
        free: event.free,
        currency: known ? (event.currency ?? "USD") : "USD",
        rate: known ? (event.rateToUsd ?? 1) : 1,
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function logTotals(rows: readonly LogRow[]): LogTotals {
  return rows.reduce<LogTotals>(
    (sum, row) => ({
      bundleCents: sum.bundleCents + row.bundleCents,
      feeCents: sum.feeCents + row.feeCents,
      creditCents: sum.creditCents + row.creditCents,
      netFeeCents: sum.netFeeCents + row.netFeeCents,
    }),
    { bundleCents: 0, feeCents: 0, creditCents: 0, netFeeCents: 0 },
  );
}
