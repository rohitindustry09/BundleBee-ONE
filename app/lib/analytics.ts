/**
 * The maths behind the Analytics page: date ranges, comparison periods, the numbers per time slice
 * and the tables. Everything runs in UTC days, from the recorded orders (see BillingEvent) and the
 * anonymous daily offer counters (see OfferStat).
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// ---- date ranges ------------------------------------------------------------------------------

export type RangePreset = "today" | "yesterday" | "7d" | "30d" | "90d" | "365d" | "last_month" | "12m" | "last_year" | "custom";

export const PRESETS: { id: Exclude<RangePreset, "custom">; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7d" },
  { id: "30d", label: "Last 30d" },
  { id: "90d", label: "Last 90d" },
  { id: "365d", label: "Last 365d" },
  { id: "last_month", label: "Last month" },
  { id: "12m", label: "Last 12 months" },
  { id: "last_year", label: "Last year" },
];

/** From the start of its first day up to, but not including, the end. */
export interface DateRange {
  start: Date;
  end: Date;
}

export const startOfDay = (date: Date): Date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY);
const monthStart = (year: number, month: number): Date => new Date(Date.UTC(year, month, 1));

/** The range a preset means today. A custom range runs from its first day to its last, both included. */
export function resolveRange(preset: RangePreset, now: Date, custom?: { start: Date; end: Date }): DateRange {
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  switch (preset) {
    case "today":
      return { start: today, end: tomorrow };
    case "yesterday":
      return { start: addDays(today, -1), end: today };
    case "7d":
      return { start: addDays(today, -6), end: tomorrow };
    case "30d":
      return { start: addDays(today, -29), end: tomorrow };
    case "90d":
      return { start: addDays(today, -89), end: tomorrow };
    case "365d":
      return { start: addDays(today, -364), end: tomorrow };
    case "last_month":
      return { start: monthStart(today.getUTCFullYear(), today.getUTCMonth() - 1), end: monthStart(today.getUTCFullYear(), today.getUTCMonth()) };
    case "12m":
      return { start: monthStart(today.getUTCFullYear(), today.getUTCMonth() - 11), end: tomorrow };
    case "last_year":
      return { start: monthStart(today.getUTCFullYear() - 1, 0), end: monthStart(today.getUTCFullYear(), 0) };
    case "custom": {
      const first = startOfDay(custom?.start ?? today);
      const last = startOfDay(custom?.end ?? first);
      const [from, to] = first <= last ? [first, last] : [last, first];
      return { start: from, end: addDays(to, 1) };
    }
  }
}

export type Comparison = "none" | "previous" | "year" | "year_weekday";

export const COMPARISONS: { id: Comparison; label: string }[] = [
  { id: "none", label: "No comparison" },
  { id: "previous", label: "Previous period" },
  { id: "year", label: "Previous year" },
  { id: "year_weekday", label: "Previous year (match day of week)" },
];

const shiftYear = (date: Date, years: number): Date => new Date(Date.UTC(date.getUTCFullYear() + years, date.getUTCMonth(), date.getUTCDate()));

/** The range to compare with, or null for none. */
export function comparisonRange(range: DateRange, comparison: Comparison): DateRange | null {
  switch (comparison) {
    case "none":
      return null;
    case "previous": {
      const length = range.end.getTime() - range.start.getTime();
      return { start: new Date(range.start.getTime() - length), end: range.start };
    }
    case "year":
      return { start: shiftYear(range.start, -1), end: shiftYear(range.end, -1) };
    case "year_weekday":
      return { start: addDays(range.start, -364), end: addDays(range.end, -364) };
  }
}

export const daysIn = (range: DateRange): number => Math.max(1, Math.round((range.end.getTime() - range.start.getTime()) / DAY));

/** Calendar dates for the date picker: weeks starting on Sunday, with null for days outside the month. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = monthStart(year, month);
  const lead = first.getUTCDay();
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (Date | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length }, (_, index) => new Date(Date.UTC(year, month, index + 1)))];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

// ---- the recorded orders ----------------------------------------------------------------------

export interface RawEvent {
  createdAt: Date | string;
  bundleCents: number;
  orderCents: number;
  feeCents: number;
  creditedCents: number;
  /** JSON: {"<offer id>": cents}. */
  byOffer: string;
  /** The currency the order was placed in. Orders recorded before other currencies existed have none, and are dollars. */
  currency?: string;
  /** How many US dollars one unit of that currency was worth when the order came in. */
  rateToUsd?: number;
}

export interface Order {
  at: number;
  /** All amounts are in US cents. */
  bundle: number;
  total: number;
  /** The fee after refund credits. */
  fee: number;
  /** Bundle sales per offer id. */
  offers: Record<string, number>;
  /** The currency the order was placed in, in capitals. */
  currency: string;
  /** US dollars per unit of that currency at the time of the order: 1 for dollars. */
  rate: number;
}

/**
 * The currency and rate an order was recorded with. A rate that cannot be used leaves the order in dollars, which is what its
 * amounts are either way: they were already turned into dollars when it was recorded.
 */
function currencyOfEvent(event: RawEvent): { currency: string; rate: number } {
  const code = (event.currency ?? "").trim().toUpperCase();
  const rate = event.rateToUsd;
  if (code === "" || code === "USD" || typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return { currency: "USD", rate: 1 };
  return { currency: code, rate };
}

/** The orders in a shape that is quick to add up. Unreadable offer data counts as no offers. */
export function prepareOrders(raw: readonly RawEvent[]): Order[] {
  return raw.map((event) => {
    let offers: Record<string, number> = {};
    try {
      const parsed: unknown = JSON.parse(event.byOffer);
      if (parsed && typeof parsed === "object") {
        offers = Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([, cents]) => typeof cents === "number" && Number.isFinite(cents))) as Record<string, number>;
      }
    } catch {
      offers = {};
    }
    return {
      at: new Date(event.createdAt).getTime(),
      bundle: event.bundleCents,
      total: event.orderCents,
      fee: Math.max(0, event.feeCents - Math.min(event.creditedCents, event.feeCents)),
      offers,
      ...currencyOfEvent(event),
    };
  });
}

/**
 * The orders with every amount back in the currency they were sold in: each one at the rate it was billed at, so these are the
 * figures the store itself saw (up to a cent of rounding), not a conversion at today's rate. Nothing is changed in the input.
 */
export function inStoreCurrency(orders: readonly Order[]): Order[] {
  return orders.map((order) => {
    if (order.currency === "USD" || order.rate === 1) return order;
    const back = (cents: number) => Math.round(cents / order.rate);
    return { ...order, bundle: back(order.bundle), total: back(order.total), fee: back(order.fee), offers: Object.fromEntries(Object.entries(order.offers).map(([id, cents]) => [id, back(cents)])) };
  });
}

/**
 * The one currency every order was placed in, the store's own when there are no orders yet, or null when they were placed in more
 * than one, because amounts in different currencies cannot be added up.
 */
export function singleCurrency(orders: readonly Order[], storeCurrency: string): string | null {
  const first = orders[0];
  if (!first) return storeCurrency;
  return orders.every((order) => order.currency === first.currency) ? first.currency : null;
}

// ---- the storefront counters ------------------------------------------------------------------

export interface TrafficRow {
  offerId: string;
  /** The UTC day, "YYYY-MM-DD". */
  day: string;
  views: number;
  interacts: number;
  adds: number;
}

export interface TrafficCounts {
  views: number;
  interacts: number;
  adds: number;
}

/** One UTC day of counters, per offer. */
export interface TrafficDay {
  at: number;
  offers: Record<string, TrafficCounts>;
}

/** The counters grouped by day. Rows with an unreadable day are left out. */
export function prepareTraffic(rows: readonly TrafficRow[]): TrafficDay[] {
  const days = new Map<number, TrafficDay>();
  for (const row of rows) {
    const at = Date.parse(`${row.day}T00:00:00Z`);
    if (!Number.isFinite(at)) continue;
    const day = days.get(at) ?? { at, offers: {} };
    const counts = day.offers[row.offerId] ?? { views: 0, interacts: 0, adds: 0 };
    day.offers[row.offerId] = { views: counts.views + row.views, interacts: counts.interacts + row.interacts, adds: counts.adds + row.adds };
    days.set(at, day);
  }
  return [...days.values()].sort((a, b) => a.at - b.at);
}

export const trafficIn = (days: readonly TrafficDay[], range: DateRange): TrafficDay[] => days.filter((day) => day.at >= range.start.getTime() && day.at < range.end.getTime());

export interface Totals {
  bundleSales: number;
  orderValue: number;
  orders: number;
  bundleOrders: number;
  bundleOrderValue: number;
  fees: number;
  /** From the storefront counters: times an offer was seen, used, and added to the cart. */
  views: number;
  interacts: number;
  adds: number;
}

const ZERO: Totals = { bundleSales: 0, orderValue: 0, orders: 0, bundleOrders: 0, bundleOrderValue: 0, fees: 0, views: 0, interacts: 0, adds: 0 };

/**
 * Adds up orders. With an offer chosen, bundle sales and fees are that offer's share, and only the
 * orders that held the offer count as bundle orders; `orders` stays all orders so shares make sense.
 * The storefront counters, when given, are that offer's (or every offer's) views, uses and adds.
 */
export function addUp(orders: readonly Order[], offerId: string | null, traffic: readonly TrafficDay[] = []): Totals {
  const totals = { ...ZERO };
  for (const day of traffic) {
    for (const [id, counts] of Object.entries(day.offers)) {
      if (offerId !== null && id !== offerId) continue;
      totals.views += counts.views;
      totals.interacts += counts.interacts;
      totals.adds += counts.adds;
    }
  }
  for (const order of orders) {
    totals.orders += 1;
    totals.orderValue += order.total;
    const offerCents = offerId === null ? order.bundle : (order.offers[offerId] ?? 0);
    if (offerCents <= 0) continue;
    totals.bundleOrders += 1;
    totals.bundleOrderValue += order.total;
    totals.bundleSales += offerCents;
    totals.fees += offerId === null || order.bundle <= 0 ? order.fee : Math.round((order.fee * offerCents) / order.bundle);
  }
  return totals;
}

export const ordersIn = (orders: readonly Order[], range: DateRange): Order[] => orders.filter((order) => order.at >= range.start.getTime() && order.at < range.end.getTime());

// ---- metrics ----------------------------------------------------------------------------------

export type MetricId = "bundleSales" | "views" | "adds" | "addRate" | "conversion" | "salesPerView" | "orders" | "bundleOrders" | "aov" | "orderShare" | "revenueShare" | "fees";
export type MetricKind = "money" | "count" | "percent";

export interface MetricInfo {
  id: MetricId;
  label: string;
  kind: MetricKind;
  hint: string;
}

export const METRICS: MetricInfo[] = [
  { id: "bundleSales", label: "Bundle sales", kind: "money", hint: "What shoppers paid for the items in your offers, after the discount." },
  { id: "views", label: "Offer views", kind: "count", hint: "Times an offer was on screen for a shopper. Counted once per page view, with no visitor identity kept." },
  { id: "adds", label: "Added to cart", kind: "count", hint: "Times a shopper added to the cart while an offer they used, or had selected, was on the page." },
  { id: "addRate", label: "Add-to-cart rate", kind: "percent", hint: "Added to cart divided by offer views." },
  { id: "conversion", label: "Conversion", kind: "percent", hint: "Paid orders with an offer divided by offer views." },
  { id: "salesPerView", label: "Sales per view", kind: "money", hint: "Bundle sales divided by offer views: what each time an offer is seen is worth." },
  { id: "orders", label: "Orders", kind: "count", hint: "All paid orders in the period, with or without an offer." },
  { id: "bundleOrders", label: "Bundle orders", kind: "count", hint: "Paid orders that had at least one offer item." },
  { id: "aov", label: "AOV", kind: "money", hint: "Average order value: the average total of the orders that had an offer." },
  { id: "orderShare", label: "Orders with bundles", kind: "percent", hint: "The share of all paid orders that had an offer." },
  { id: "revenueShare", label: "Share of revenue", kind: "percent", hint: "The share of everything the store sold that came from offer items." },
  { id: "fees", label: "Fees", kind: "money", hint: "What BundleBee charged for these orders, after refund credits." },
];

/** The metrics that need the storefront counters, which are kept per day. */
export const TRAFFIC_METRICS: readonly MetricId[] = ["views", "adds", "addRate", "conversion", "salesPerView"];

/** The number for a metric, or null when it cannot be worked out (an average of nothing). */
export function metricValue(id: MetricId, totals: Totals): number | null {
  switch (id) {
    case "views":
      return totals.views;
    case "adds":
      return totals.adds;
    case "addRate":
      return totals.views > 0 ? totals.adds / totals.views : null;
    case "conversion":
      return totals.views > 0 ? totals.bundleOrders / totals.views : null;
    case "salesPerView":
      return totals.views > 0 ? Math.round(totals.bundleSales / totals.views) : null;
    case "bundleSales":
      return totals.bundleSales;
    case "orders":
      return totals.orders;
    case "bundleOrders":
      return totals.bundleOrders;
    case "aov":
      return totals.bundleOrders > 0 ? Math.round(totals.bundleOrderValue / totals.bundleOrders) : null;
    case "orderShare":
      return totals.orders > 0 ? totals.bundleOrders / totals.orders : 0;
    case "revenueShare":
      return totals.orderValue > 0 ? totals.bundleSales / totals.orderValue : 0;
    case "fees":
      return totals.fees;
  }
}

/** How much a number changed, as a fraction of the earlier one; null when there is nothing to compare. */
export function change(current: number | null, earlier: number | null): number | null {
  if (current === null || earlier === null || earlier === 0) return null;
  return (current - earlier) / earlier;
}

// ---- the chart --------------------------------------------------------------------------------

export type BucketUnit = "hour" | "day" | "week";

/** Hours for a day or two, days for up to 120 days, weeks beyond. The counters are daily, so their metrics never go finer than days. */
export function bucketUnit(range: DateRange, metric?: MetricId): BucketUnit {
  const days = daysIn(range);
  const unit: BucketUnit = days <= 2 ? "hour" : days <= 120 ? "day" : "week";
  return unit === "hour" && metric !== undefined && TRAFFIC_METRICS.includes(metric) ? "day" : unit;
}

const UNIT_MS: Record<BucketUnit, number> = { hour: HOUR, day: DAY, week: 7 * DAY };

export function bucketCount(range: DateRange, unit: BucketUnit = bucketUnit(range)): number {
  return Math.ceil((range.end.getTime() - range.start.getTime()) / UNIT_MS[unit]);
}

/** The metric for each slice of the range: one point per hour, day or week. */
export function series(orders: readonly Order[], range: DateRange, metric: MetricId, offerId: string | null, traffic: readonly TrafficDay[] = [], unit: BucketUnit = bucketUnit(range, metric)): number[] {
  const size = UNIT_MS[unit];
  const count = bucketCount(range, unit);
  const slot = (at: number) => Math.min(count - 1, Math.floor((at - range.start.getTime()) / size));
  const groups: { orders: Order[]; traffic: TrafficDay[] }[] = Array.from({ length: count }, () => ({ orders: [], traffic: [] }));
  for (const order of ordersIn(orders, range)) groups[slot(order.at)]?.orders.push(order);
  for (const day of trafficIn(traffic, range)) groups[slot(day.at)]?.traffic.push(day);
  return groups.map((group) => metricValue(metric, addUp(group.orders, offerId, group.traffic)) ?? 0);
}

/** The start of every slice, for labelling the chart. */
export function bucketStarts(range: DateRange, unit: BucketUnit = bucketUnit(range)): Date[] {
  const size = UNIT_MS[unit];
  return Array.from({ length: bucketCount(range, unit) }, (_, index) => new Date(range.start.getTime() + index * size));
}

// ---- tables -----------------------------------------------------------------------------------

export interface OfferRow {
  id: string;
  title: string;
  sales: number;
  bundleOrders: number;
  aov: number | null;
  /** Share of all bundle sales, 0 to 1. */
  share: number;
  views: number;
  adds: number;
  /** Orders with this offer divided by its views; null with no views. */
  conversion: number | null;
}

/** One row per offer: what it sold and in how many orders. Offers without sales still show. */
export function offerRows(orders: readonly Order[], titles: Readonly<Record<string, string>>, traffic: readonly TrafficDay[] = []): OfferRow[] {
  const ids = new Set(Object.keys(titles));
  for (const day of traffic) Object.keys(day.offers).forEach((id) => ids.add(id));
  for (const order of orders) Object.keys(order.offers).forEach((id) => id !== "other" && ids.add(id));
  const all = orders.reduce((sum, order) => sum + order.bundle, 0);
  return [...ids]
    .map((id) => {
      const totals = addUp(orders, id, traffic);
      return {
        id,
        title: titles[id] ?? "A deleted offer",
        sales: totals.bundleSales,
        bundleOrders: totals.bundleOrders,
        aov: metricValue("aov", totals),
        share: all > 0 ? totals.bundleSales / all : 0,
        views: totals.views,
        adds: totals.adds,
        conversion: metricValue("conversion", totals),
      };
    })
    .sort((a, b) => b.sales - a.sales || a.title.localeCompare(b.title));
}

export interface FeatureRow {
  type: string;
  label: string;
  ordersWith: number;
  /** Share of all orders, 0 to 1. */
  shareOfOrders: number;
  sales: number;
  aov: number | null;
}

/** One row per offer type: the orders that held an offer of that type. */
export function featureRows(orders: readonly Order[], typeOf: Readonly<Record<string, string>>, labels: Readonly<Record<string, string>>): FeatureRow[] {
  return Object.keys(labels).map((type) => {
    const ids = Object.keys(typeOf).filter((id) => typeOf[id] === type);
    let ordersWith = 0;
    let withValue = 0;
    let sales = 0;
    for (const order of orders) {
      const cents = ids.reduce((sum, id) => sum + (order.offers[id] ?? 0), 0);
      if (cents <= 0) continue;
      ordersWith += 1;
      withValue += order.total;
      sales += cents;
    }
    return { type, label: labels[type] ?? type, ordersWith, shareOfOrders: orders.length > 0 ? ordersWith / orders.length : 0, sales, aov: ordersWith > 0 ? Math.round(withValue / ordersWith) : null };
  });
}

// ---- the funnel -------------------------------------------------------------------------------

export interface FunnelStep {
  label: string;
  value: number;
  /** This step as a share of the one before it; null for the first step or when that one is zero. */
  rate: number | null;
  /** The bar's length, 0 to 1, against the biggest step. */
  width: number;
}

/** Views, then shoppers using an offer, then adds to cart, then paid orders with an offer. */
export function funnelSteps(totals: Totals): FunnelStep[] {
  const steps = [
    { label: "Offer views", value: totals.views },
    { label: "Used an offer", value: totals.interacts },
    { label: "Added to cart", value: totals.adds },
    { label: "Bundle orders", value: totals.bundleOrders },
  ];
  const biggest = Math.max(1, ...steps.map((step) => step.value));
  return steps.map((step, index) => {
    const before = steps[index - 1]?.value ?? 0;
    return { ...step, rate: index > 0 && before > 0 ? Math.min(1, step.value / before) : null, width: step.value / biggest };
  });
}

// ---- export -----------------------------------------------------------------------------------

const csvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * The chart's numbers as a CSV: a date per row and a column for each metric. All values are numbers or dates. The orders are
 * in whatever currency they were given in, and the money columns say which.
 */
export function analyticsCsv(orders: readonly Order[], range: DateRange, offerId: string | null, traffic: readonly TrafficDay[] = [], currency = "USD"): string {
  // The counters are daily, so a one- or two-day range is exported by day rather than by hour.
  const unit = bucketUnit(range) === "hour" ? "day" : bucketUnit(range);
  const starts = bucketStarts(range, unit);
  const columns = METRICS.map((metric) => ({ metric, values: series(orders, range, metric.id, offerId, traffic, unit) }));
  const money = (cents: number) => (cents / 100).toFixed(2);
  const cell = (kind: MetricKind, value: number) => (kind === "money" ? money(value) : kind === "percent" ? (value * 100).toFixed(1) : String(value));
  const header = [unit === "hour" ? "Hour (UTC)" : unit === "week" ? "Week starting (UTC)" : "Date (UTC)", ...METRICS.map((metric) => (metric.kind === "money" ? `${metric.label} (${currency})` : metric.kind === "percent" ? `${metric.label} (%)` : metric.label))];
  const rows = starts.map((start, index) => [unit === "hour" ? start.toISOString().slice(0, 13) + ":00" : start.toISOString().slice(0, 10), ...columns.map((column) => cell(column.metric.kind, column.values[index] ?? 0))]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}
