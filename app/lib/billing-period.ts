const DAY_MS = 86_400_000;
/** Shopify bills usage every 30 days from the subscription's start, not by calendar month. */
const PERIOD_DAYS = 30;

/**
 * Names the billing period an order belongs to. With the subscription's start date, periods are
 * 30-day windows from it; without one (not subscribed yet) the calendar month is used.
 */
export function periodKeyFor(periodStart: Date | null, at: Date): string {
  if (!periodStart) return at.toISOString().slice(0, 7);
  const windows = Math.max(0, Math.floor((at.getTime() - periodStart.getTime()) / (PERIOD_DAYS * DAY_MS)));
  return `${periodStart.toISOString().slice(0, 10)}+${windows}`;
}

/**
 * How much fee to credit back for a refund: the share of the order's fee that matches the share of
 * its bundle value that was refunded, less what was already credited. Never more than the fee.
 */
export function refundCredit(order: {
  feeCents: number;
  bundleCents: number;
  creditedCents: number;
  refundedBundleCents: number;
}): number {
  if (order.feeCents <= 0 || order.bundleCents <= 0 || order.refundedBundleCents <= 0) return 0;
  const share = Math.min(1, order.refundedBundleCents / order.bundleCents);
  const owed = Math.round(order.feeCents * share);
  return Math.max(0, Math.min(owed, order.feeCents) - order.creditedCents);
}

/**
 * Which date to count 30-day windows from. Shopify reports the start of the current billing cycle each time it is asked;
 * when that is a whole number of windows after the saved date (give or take a day), the saved date is kept, so every
 * order of one cycle gets one period key however often the plan is read. A cycle that no longer lines up
 * (a plan change) starts a new count.
 */
export function stableAnchor(stored: Date | null, fresh: Date | null): Date | null {
  if (!fresh) return stored;
  if (!stored) return fresh;
  const days = (fresh.getTime() - stored.getTime()) / DAY_MS;
  const windows = Math.round(days / PERIOD_DAYS);
  return Math.abs(days - windows * PERIOD_DAYS) <= 1 ? stored : fresh;
}
