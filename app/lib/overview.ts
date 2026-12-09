export type OverviewRange = "24h" | "7d" | "30d" | "all";

export const RANGES: { id: OverviewRange; label: string }[] = [
  { id: "24h", label: "24 hours" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "all", label: "All time" },
];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ALL_BUCKETS = 12;

export function parseRange(value: string | null): OverviewRange {
  return RANGES.some((range) => range.id === value) ? (value as OverviewRange) : "7d";
}

/** When a range starts, or null for all time. */
export function rangeStart(range: OverviewRange, now: Date): Date | null {
  if (range === "24h") return new Date(now.getTime() - DAY);
  if (range === "7d") return new Date(now.getTime() - 7 * DAY);
  if (range === "30d") return new Date(now.getTime() - 30 * DAY);
  return null;
}

export interface OverviewEvent {
  createdAt: Date;
  bundleCents: number;
  orderCents: number;
}

export interface Overview {
  /** What shoppers paid for bundle items. */
  bundleSalesCents: number;
  /** Average total of the orders that had bundles; null when there were none. */
  averageBundleOrderCents: number | null;
  /** Orders that had bundle items. */
  bundleOrders: number;
  /** All paid orders. */
  orders: number;
  /** Share of orders that had bundle items, 0 to 1. */
  bundleOrderShare: number;
  /** Share of all order value that was bundle items, 0 to 1. */
  bundleRevenueShare: number;
  /** One number per time slice for the small charts. */
  series: { sales: number[]; averageOrder: number[]; orderShare: number[]; revenueShare: number[] };
}

/** Which slice (0-based) an event falls in. */
function sliceOf(range: OverviewRange, start: Date, end: Date, at: Date): number {
  const [size, count] =
    range === "24h" ? [HOUR, 24] : range === "7d" ? [DAY, 7] : range === "30d" ? [DAY, 30] : [Math.max(1, (end.getTime() - start.getTime()) / ALL_BUCKETS), ALL_BUCKETS];
  return Math.min(count - 1, Math.max(0, Math.floor((at.getTime() - start.getTime()) / size)));
}

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** The Overview numbers for a range, from the recorded orders. */
export function overviewStats(events: readonly OverviewEvent[], range: OverviewRange, now: Date = new Date()): Overview {
  const start = rangeStart(range, now) ?? new Date(Math.min(now.getTime() - 1, ...events.map((event) => event.createdAt.getTime())));
  const inRange = events.filter((event) => event.createdAt >= start && event.createdAt <= now);
  const slices = range === "24h" ? 24 : range === "7d" ? 7 : range === "30d" ? 30 : ALL_BUCKETS;
  const empty = () => Array.from({ length: slices }, () => ({ bundle: 0, orderValue: 0, bundleOrders: 0, bundleOrderValue: 0, orders: 0 }));
  const buckets = empty();

  for (const event of inRange) {
    const bucket = buckets[sliceOf(range, start, now, event.createdAt)];
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.orderValue += event.orderCents;
    if (event.bundleCents > 0) {
      bucket.bundle += event.bundleCents;
      bucket.bundleOrders += 1;
      bucket.bundleOrderValue += event.orderCents;
    }
  }

  const sum = (pick: (bucket: (typeof buckets)[number]) => number) => buckets.reduce((total, bucket) => total + pick(bucket), 0);
  const bundleOrders = sum((b) => b.bundleOrders);
  const orders = sum((b) => b.orders);
  return {
    bundleSalesCents: sum((b) => b.bundle),
    averageBundleOrderCents: bundleOrders > 0 ? Math.round(sum((b) => b.bundleOrderValue) / bundleOrders) : null,
    bundleOrders,
    orders,
    bundleOrderShare: share(bundleOrders, orders),
    bundleRevenueShare: share(sum((b) => b.bundle), sum((b) => b.orderValue)),
    series: {
      sales: buckets.map((b) => b.bundle),
      averageOrder: buckets.map((b) => (b.bundleOrders > 0 ? b.bundleOrderValue / b.bundleOrders : 0)),
      orderShare: buckets.map((b) => share(b.bundleOrders, b.orders)),
      revenueShare: buckets.map((b) => share(b.bundle, b.orderValue)),
    },
  };
}
