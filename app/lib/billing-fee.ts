/**
 * BundleBee's usage pricing (the "My Plan" sheet). All money is in whole cents so no rounding
 * error builds up over many orders.
 *
 *  - The first 10 bundle orders of each billing period are free.
 *  - 1% of bundle sales up to $2,000 for the period, 0.5% above that.
 *  - No more than $5 for any one order and $49 for the whole period.
 *  - Only the value of the bundle items counts, not the whole cart.
 */
export const FREE_ORDERS = 10;
export const SLAB_CENTS = 200_000;
export const RATE_LOW_BP = 100; // basis points: 100 = 1%
export const RATE_HIGH_BP = 50; // 50 = 0.5%
export const ORDER_CAP_CENTS = 500;
export const PERIOD_CAP_CENTS = 4_900;
/** The Unlimited plan: a flat monthly charge. Must match the plan's price in the Partner Dashboard. */
export const UNLIMITED_PRICE_CENTS = 4_900;

/** Where a billing period stands before an order is added. */
export interface PeriodState {
  /** Bundle sales so far this period, in cents. */
  salesCents: number;
  /** Fees charged so far this period, in cents. */
  feeCents: number;
  /** Paid bundle orders so far this period. */
  orders: number;
}

export interface OrderFee {
  /** What to charge for this order, in cents (0 for a free order). */
  feeCents: number;
  /** True when this order was one of the free ones. */
  free: boolean;
  /** True when the period cap stopped (or cut) this order's fee. */
  capped: boolean;
}

/** Percentage of an amount in basis points, rounded to the nearest cent. */
const share = (cents: number, basisPoints: number) => Math.round((cents * basisPoints) / 10_000);

/** The fee on a stretch of sales that starts at `startCents` into the period, before any cap. */
export function rawFee(startCents: number, orderCents: number): number {
  const lowPart = Math.max(0, Math.min(orderCents, SLAB_CENTS - startCents));
  const highPart = orderCents - lowPart;
  return share(lowPart, RATE_LOW_BP) + share(highPart, RATE_HIGH_BP);
}

/** What one paid bundle order costs, given where the period stands. */
export function feeForOrder(state: PeriodState, orderCents: number): OrderFee {
  if (orderCents <= 0) return { feeCents: 0, free: false, capped: false };
  if (state.orders < FREE_ORDERS) return { feeCents: 0, free: true, capped: false };
  const wanted = Math.min(rawFee(state.salesCents, orderCents), ORDER_CAP_CENTS);
  const room = Math.max(0, PERIOD_CAP_CENTS - state.feeCents);
  const feeCents = Math.min(wanted, room);
  return { feeCents, free: false, capped: feeCents < rawFee(state.salesCents, orderCents) };
}

/** The period after an order is added. */
export function addOrder(state: PeriodState, orderCents: number, fee: OrderFee): PeriodState {
  return {
    salesCents: state.salesCents + Math.max(0, orderCents),
    feeCents: state.feeCents + fee.feeCents,
    orders: state.orders + (orderCents > 0 ? 1 : 0),
  };
}

/**
 * The bill for a month of bundle sales as the sheet's example table shows it: ignoring the free
 * orders and the per-order cap, which depend on order counts. For the estimator on the Plans page.
 */
export function estimateMonth(salesCents: number): { beforeCap: number; final: number } {
  const beforeCap = rawFee(0, Math.max(0, salesCents));
  return { beforeCap, final: Math.min(beforeCap, PERIOD_CAP_CENTS) };
}

/** Whole cents from a money string such as "12.50"; 0 when it cannot be read. */
export function toCents(amount: string | number | null | undefined): number {
  const value = typeof amount === "number" ? amount : Number.parseFloat(String(amount ?? ""));
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

/** "$12.50" from cents. */
export function formatUsd(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
