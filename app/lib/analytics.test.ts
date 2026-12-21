import { describe, expect, test } from "vitest";
import {
  addUp,
  analyticsCsv,
  bucketCount,
  bucketUnit,
  change,
  comparisonRange,
  featureRows,
  funnelSteps,
  inStoreCurrency,
  metricValue,
  monthGrid,
  offerRows,
  prepareOrders,
  prepareTraffic,
  resolveRange,
  series,
  singleCurrency,
  trafficIn,
} from "./analytics";
import type { RawEvent, TrafficRow } from "./analytics";

const NOW = new Date("2026-12-09T15:30:00Z");
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

const traffic = (day: string, offerId: string, views: number, interacts = 0, adds = 0): TrafficRow => ({ day, offerId, views, interacts, adds });

const raw = (over: Partial<RawEvent> & { at: string }): RawEvent => ({
  createdAt: new Date(over.at),
  bundleCents: 0,
  orderCents: 10_000,
  feeCents: 0,
  creditedCents: 0,
  byOffer: "{}",
  ...over,
});

describe("resolveRange", () => {
  test("today and yesterday", () => {
    expect(resolveRange("today", NOW)).toEqual({ start: day("2026-12-09"), end: day("2026-12-10") });
    expect(resolveRange("yesterday", NOW)).toEqual({ start: day("2026-12-08"), end: day("2026-12-09") });
  });

  test("the last N days include today", () => {
    expect(resolveRange("7d", NOW)).toEqual({ start: day("2026-12-03"), end: day("2026-12-10") });
    expect(resolveRange("30d", NOW).start).toEqual(day("2026-11-10"));
  });

  test("last month is the whole previous month, across a year end too", () => {
    expect(resolveRange("last_month", NOW)).toEqual({ start: day("2026-11-01"), end: day("2026-12-01") });
    expect(resolveRange("last_month", new Date("2027-01-15T00:00:00Z"))).toEqual({ start: day("2026-12-01"), end: day("2027-01-01") });
  });

  test("last 12 months starts on the first of the month eleven months back", () => {
    expect(resolveRange("12m", NOW)).toEqual({ start: day("2026-01-01"), end: day("2026-12-10") });
  });

  test("last year is the whole previous calendar year", () => {
    expect(resolveRange("last_year", NOW)).toEqual({ start: day("2025-01-01"), end: day("2026-01-01") });
  });

  test("a custom range includes both of its days, whichever order they were picked in", () => {
    expect(resolveRange("custom", NOW, { start: day("2026-11-10"), end: day("2026-11-12") })).toEqual({ start: day("2026-11-10"), end: day("2026-11-13") });
    expect(resolveRange("custom", NOW, { start: day("2026-11-12"), end: day("2026-11-10") })).toEqual({ start: day("2026-11-10"), end: day("2026-11-13") });
  });
});

describe("comparisonRange", () => {
  const range = resolveRange("7d", NOW);

  test("none gives nothing", () => {
    expect(comparisonRange(range, "none")).toBeNull();
  });

  test("the previous period is the same length right before", () => {
    expect(comparisonRange(range, "previous")).toEqual({ start: day("2026-11-26"), end: day("2026-12-03") });
  });

  test("the previous year shifts by a calendar year", () => {
    expect(comparisonRange(range, "year")).toEqual({ start: day("2025-12-03"), end: day("2025-12-10") });
  });

  test("matching the day of week shifts by 52 weeks", () => {
    const shifted = comparisonRange(range, "year_weekday");
    expect(shifted?.start).toEqual(day("2025-12-04"));
    expect(shifted?.start.getUTCDay()).toBe(range.start.getUTCDay());
  });
});

describe("monthGrid", () => {
  test("December 2026 starts on a Tuesday and has 31 days", () => {
    const grid = monthGrid(2026, 11);
    expect(grid[0]?.slice(0, 2)).toEqual([null, null]);
    expect(grid[0]?.[2]).toEqual(day("2026-12-01"));
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((week) => week.length === 7)).toBe(true);
  });
});

describe("addUp and metricValue", () => {
  const orders = prepareOrders([
    raw({ at: "2026-12-05T10:00:00Z", bundleCents: 4_000, orderCents: 12_000, feeCents: 40, byOffer: '{"a":3000,"b":1000}' }),
    raw({ at: "2026-12-06T10:00:00Z", bundleCents: 0, orderCents: 8_000 }),
    raw({ at: "2026-12-07T10:00:00Z", bundleCents: 6_000, orderCents: 18_000, feeCents: 60, creditedCents: 20, byOffer: '{"a":6000}' }),
  ]);

  test("totals across all orders", () => {
    expect(addUp(orders, null)).toEqual({ bundleSales: 10_000, orderValue: 38_000, orders: 3, bundleOrders: 2, bundleOrderValue: 30_000, fees: 80, views: 0, interacts: 0, adds: 0 });
  });

  test("fees are what is left after refund credits", () => {
    expect(orders[2]?.fee).toBe(40);
  });

  test("with an offer chosen only its share counts, and orders stay all orders", () => {
    const totals = addUp(orders, "b");
    expect(totals).toMatchObject({ bundleSales: 1_000, bundleOrders: 1, orders: 3, fees: 10 });
  });

  test("the metrics", () => {
    const totals = addUp(orders, null);
    expect(metricValue("bundleSales", totals)).toBe(10_000);
    expect(metricValue("aov", totals)).toBe(15_000);
    expect(metricValue("orderShare", totals)).toBeCloseTo(2 / 3);
    expect(metricValue("revenueShare", totals)).toBeCloseTo(10_000 / 38_000);
    expect(metricValue("fees", totals)).toBe(80);
  });

  test("an average of nothing is null, and shares of nothing are 0", () => {
    const empty = addUp([], null);
    expect(metricValue("aov", empty)).toBeNull();
    expect(metricValue("orderShare", empty)).toBe(0);
    expect(metricValue("revenueShare", empty)).toBe(0);
  });
});

describe("prepareOrders", () => {
  test("unreadable offer data counts as no offers", () => {
    expect(prepareOrders([raw({ at: "2026-12-05T10:00:00Z", byOffer: "not json" })])[0]?.offers).toEqual({});
    expect(prepareOrders([raw({ at: "2026-12-05T10:00:00Z", byOffer: '{"a":"x","b":5}' })])[0]?.offers).toEqual({ b: 5 });
  });

  test("a credit larger than the fee never makes the fee negative", () => {
    expect(prepareOrders([raw({ at: "2026-12-05T10:00:00Z", feeCents: 10, creditedCents: 50 })])[0]?.fee).toBe(0);
  });
});

describe("an order's currency", () => {
  // One rupee is $0.0108, so $49.00 of bundle sales was ₹4,537.04 when the order came in.
  const inr = (over: Partial<RawEvent> = {}) => raw({ at: "2026-12-05T10:00:00Z", currency: "inr", rateToUsd: 0.0108, bundleCents: 4_900, orderCents: 10_800, feeCents: 49, byOffer: '{"a":4900}', ...over });

  test("is kept with the order, in capitals, with the rate it was billed at", () => {
    const [order] = prepareOrders([inr()]);
    expect(order?.currency).toBe("INR");
    expect(order?.rate).toBe(0.0108);
  });

  test("is dollars when the order names none, which is how every order was recorded before other currencies", () => {
    const [order] = prepareOrders([raw({ at: "2026-12-05T10:00:00Z" })]);
    expect(order?.currency).toBe("USD");
    expect(order?.rate).toBe(1);
  });

  test("is dollars when its rate cannot be used, because the amounts are dollars either way", () => {
    for (const rateToUsd of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const [order] = prepareOrders([inr({ rateToUsd })]);
      expect(order?.currency).toBe("USD");
      expect(order?.rate).toBe(1);
    }
  });
});

describe("inStoreCurrency", () => {
  const dollars = prepareOrders([
    raw({ at: "2026-12-05T10:00:00Z", currency: "INR", rateToUsd: 0.0108, bundleCents: 4_900, orderCents: 10_800, feeCents: 49, creditedCents: 9, byOffer: '{"a":3000,"b":1900}' }),
  ]);

  test("turns every amount of an order back into the currency it was sold in, at the rate it was billed at", () => {
    const [order] = inStoreCurrency(dollars);
    expect(order?.bundle).toBe(453_704);
    expect(order?.total).toBe(1_000_000);
    expect(order?.offers).toEqual({ a: 277_778, b: 175_926 });
    // The fee after its refund credit, 40 cents, at the same rate.
    expect(order?.fee).toBe(3_704);
  });

  test("leaves the dollar orders as they were and changes nothing in them", () => {
    const before = JSON.stringify(dollars);
    const converted = inStoreCurrency(dollars);
    expect(JSON.stringify(dollars)).toBe(before);
    expect(converted[0]).not.toBe(dollars[0]);
    expect(dollars[0]?.bundle).toBe(4_900);
  });

  test("leaves a dollar order exactly as it is", () => {
    const orders = prepareOrders([raw({ at: "2026-12-05T10:00:00Z", bundleCents: 2_500, orderCents: 10_000, feeCents: 25, byOffer: '{"a":2500}' })]);
    expect(inStoreCurrency(orders)).toEqual(orders);
  });

  test("feeds the same totals and chart as dollars would, in the store's currency", () => {
    const range = resolveRange("30d", NOW);
    const totals = addUp(inStoreCurrency(dollars), null);
    expect(totals.bundleSales).toBe(453_704);
    expect(totals.orderValue).toBe(1_000_000);
    expect(metricValue("aov", totals)).toBe(1_000_000);
    expect(series(inStoreCurrency(dollars), range, "bundleSales", null).reduce((sum, value) => sum + value, 0)).toBe(453_704);
  });
});

describe("singleCurrency", () => {
  const order = (currency: string) => prepareOrders([raw({ at: "2026-12-05T10:00:00Z", currency, rateToUsd: currency === "USD" ? 1 : 0.0108 })])[0]!;

  test("is the store's own currency when there are no orders yet", () => {
    expect(singleCurrency([], "INR")).toBe("INR");
  });

  test("is the one currency every order shares", () => {
    expect(singleCurrency([order("INR"), order("INR")], "INR")).toBe("INR");
    expect(singleCurrency([order("USD")], "INR")).toBe("USD");
  });

  test("is null when orders were placed in more than one currency, so nothing is added up across them", () => {
    expect(singleCurrency([order("INR"), order("USD")], "INR")).toBeNull();
    expect(singleCurrency([order("INR"), order("EUR")], "INR")).toBeNull();
  });
});

describe("change", () => {
  test("is the fraction the number moved", () => {
    expect(change(150, 100)).toBeCloseTo(0.5);
    expect(change(50, 100)).toBeCloseTo(-0.5);
  });

  test("is null when there is nothing to compare with", () => {
    expect(change(5, 0)).toBeNull();
    expect(change(null, 5)).toBeNull();
    expect(change(5, null)).toBeNull();
  });
});

describe("series", () => {
  const orders = prepareOrders([
    raw({ at: "2026-12-07T10:00:00Z", bundleCents: 1_000, orderCents: 5_000 }),
    raw({ at: "2026-12-07T18:00:00Z", bundleCents: 2_000, orderCents: 5_000 }),
    raw({ at: "2026-12-09T09:00:00Z", bundleCents: 500, orderCents: 5_000 }),
    raw({ at: "2026-11-01T09:00:00Z", bundleCents: 9_999, orderCents: 5_000 }),
  ]);

  test("one point per day for a week, with the days' totals", () => {
    const range = resolveRange("7d", NOW);
    expect(bucketUnit(range)).toBe("day");
    expect(series(orders, range, "bundleSales", null)).toEqual([0, 0, 0, 0, 3_000, 0, 500]);
  });

  test("one point per hour for today", () => {
    const range = resolveRange("today", NOW);
    const points = series(orders, range, "bundleSales", null);
    expect(points).toHaveLength(24);
    expect(points[9]).toBe(500);
  });

  test("long ranges are grouped by week", () => {
    const range = resolveRange("365d", NOW);
    expect(bucketUnit(range)).toBe("week");
    expect(bucketCount(range)).toBe(53);
  });

  test("orders outside the range are left out", () => {
    const range = resolveRange("7d", NOW);
    expect(series(orders, range, "bundleSales", null).reduce((a, b) => a + b, 0)).toBe(3_500);
  });
});

describe("tables", () => {
  const orders = prepareOrders([
    raw({ at: "2026-12-05T10:00:00Z", bundleCents: 4_000, orderCents: 12_000, byOffer: '{"a":3000,"b":1000}' }),
    raw({ at: "2026-12-06T10:00:00Z", orderCents: 8_000 }),
    raw({ at: "2026-12-07T10:00:00Z", bundleCents: 6_000, orderCents: 18_000, byOffer: '{"a":6000}' }),
  ]);

  test("offer rows list every offer, best first, with their share", () => {
    const rows = offerRows(orders, { a: "Buy 2", b: "Gift", c: "Unused" });
    expect(rows.map((row) => row.id)).toEqual(["a", "b", "c"]);
    expect(rows[0]).toMatchObject({ sales: 9_000, bundleOrders: 2, aov: 15_000 });
    expect(rows[0]?.share).toBeCloseTo(0.9);
    expect(rows[2]).toMatchObject({ sales: 0, bundleOrders: 0, aov: null });
  });

  test("a deleted offer that has sales still shows", () => {
    expect(offerRows(orders, { a: "Buy 2" }).find((row) => row.id === "b")?.title).toBe("A deleted offer");
  });

  test("feature rows group offers by type", () => {
    const rows = featureRows(orders, { a: "quantity", b: "gift" }, { quantity: "Quantity breaks", gift: "Free gift", fbt: "Frequently bought together" });
    expect(rows[0]).toMatchObject({ label: "Quantity breaks", ordersWith: 2, sales: 9_000, aov: 15_000 });
    expect(rows[0]?.shareOfOrders).toBeCloseTo(2 / 3);
    expect(rows[1]).toMatchObject({ label: "Free gift", ordersWith: 1, sales: 1_000 });
    expect(rows[2]).toMatchObject({ ordersWith: 0, aov: null });
  });
});

describe("analyticsCsv", () => {
  test("has a header and a row per day, with money in dollars and shares in percent", () => {
    const orders = prepareOrders([raw({ at: "2026-12-09T09:00:00Z", bundleCents: 2_500, orderCents: 10_000, feeCents: 25 })]);
    const lines = analyticsCsv(orders, resolveRange("7d", NOW), null).trim().split("\n");
    expect(lines).toHaveLength(8);
    expect(lines[0]).toBe(
      "Date (UTC),Bundle sales (USD),Offer views,Added to cart,Add-to-cart rate (%),Conversion (%),Sales per view (USD),Orders,Bundle orders,AOV (USD),Orders with bundles (%),Share of revenue (%),Fees (USD)",
    );
    expect(lines[7]).toBe("2026-12-09,25.00,0,0,0.0,0.0,0.00,1,1,100.00,100.0,25.0,0.25");
    expect(lines[1]).toBe("2026-12-03,0.00,0,0,0.0,0.0,0.00,0,0,0.00,0.0,0.0,0.00");
  });

  test("names the currency in the money columns and writes the amounts in it", () => {
    const orders = inStoreCurrency(prepareOrders([raw({ at: "2026-12-09T09:00:00Z", currency: "INR", rateToUsd: 0.0108, bundleCents: 4_900, orderCents: 10_800, feeCents: 49 })]));
    const lines = analyticsCsv(orders, resolveRange("today", NOW), null, [], "INR").trim().split("\n");
    expect(lines[0]).toBe(
      "Date (UTC),Bundle sales (INR),Offer views,Added to cart,Add-to-cart rate (%),Conversion (%),Sales per view (INR),Orders,Bundle orders,AOV (INR),Orders with bundles (%),Share of revenue (%),Fees (INR)",
    );
    expect(lines[1]).toBe("2026-12-09,4537.04,0,0,0.0,0.0,0.00,1,1,10000.00,100.0,45.4,45.37");
  });

  test("carries the storefront counters, and exports a single day by day, not by hour", () => {
    const orders = prepareOrders([raw({ at: "2026-12-09T09:00:00Z", bundleCents: 2_500, orderCents: 10_000, feeCents: 25 })]);
    const days = prepareTraffic([traffic("2026-12-09", "a", 50, 20, 10)]);
    const lines = analyticsCsv(orders, resolveRange("today", NOW), null, days).trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]?.startsWith("Date (UTC),")).toBe(true);
    expect(lines[1]).toBe("2026-12-09,25.00,50,10,20.0,2.0,0.50,1,1,100.00,100.0,25.0,0.25");
  });
});

describe("the storefront counters", () => {
  const days = prepareTraffic([traffic("2026-12-07", "a", 100, 40, 20), traffic("2026-12-07", "b", 50, 5, 1), traffic("2026-12-08", "a", 60, 30, 15), traffic("2026-11-01", "a", 999), traffic("bad-day", "a", 7)]);

  test("are grouped by day, oldest first, and a row with an unreadable day is left out", () => {
    expect(days.map((item) => new Date(item.at).toISOString().slice(0, 10))).toEqual(["2026-11-01", "2026-12-07", "2026-12-08"]);
    expect(days[1]?.offers.a).toEqual({ views: 100, interacts: 40, adds: 20 });
  });

  test("trafficIn keeps only the days in the range", () => {
    expect(trafficIn(days, resolveRange("7d", NOW))).toHaveLength(2);
  });

  test("add up for every offer, or for the chosen one", () => {
    const inRange = trafficIn(days, resolveRange("7d", NOW));
    expect(addUp([], null, inRange)).toMatchObject({ views: 210, interacts: 75, adds: 36 });
    expect(addUp([], "a", inRange)).toMatchObject({ views: 160, interacts: 70, adds: 35 });
  });

  test("rates need views, and show nothing without them", () => {
    const orders = prepareOrders([raw({ at: "2026-12-07T10:00:00Z", bundleCents: 4_000, orderCents: 10_000, byOffer: '{"a":4000}' })]);
    const totals = addUp(orders, "a", trafficIn(days, resolveRange("7d", NOW)));
    expect(metricValue("views", totals)).toBe(160);
    expect(metricValue("adds", totals)).toBe(35);
    expect(metricValue("addRate", totals)).toBeCloseTo(35 / 160);
    expect(metricValue("conversion", totals)).toBeCloseTo(1 / 160);
    expect(metricValue("salesPerView", totals)).toBe(25);
    const none = addUp(orders, "a");
    expect(metricValue("addRate", none)).toBeNull();
    expect(metricValue("conversion", none)).toBeNull();
    expect(metricValue("salesPerView", none)).toBeNull();
  });

  test("a chart of views is daily even for today, while orders stay hourly", () => {
    const range = resolveRange("today", NOW);
    expect(bucketUnit(range)).toBe("hour");
    expect(bucketUnit(range, "views")).toBe("day");
    expect(series([], range, "views", null, prepareTraffic([traffic("2026-12-09", "a", 12)]))).toEqual([12]);
    expect(series([], range, "bundleSales", null)).toHaveLength(24);
  });

  test("a week of views has a point per day", () => {
    expect(series([], resolveRange("7d", NOW), "views", null, days)).toEqual([0, 0, 0, 0, 150, 60, 0]);
  });

  test("offer rows carry views, adds and conversion, and an offer with only views still shows", () => {
    const orders = prepareOrders([raw({ at: "2026-12-07T10:00:00Z", bundleCents: 4_000, orderCents: 10_000, byOffer: '{"a":4000}' })]);
    const rows = offerRows(orders, { a: "Buy 2" }, trafficIn(days, resolveRange("7d", NOW)));
    expect(rows.find((row) => row.id === "a")).toMatchObject({ views: 160, adds: 35 });
    expect(rows.find((row) => row.id === "a")?.conversion).toBeCloseTo(1 / 160);
    expect(rows.find((row) => row.id === "b")).toMatchObject({ title: "A deleted offer", views: 50, conversion: 0 });
  });
});

describe("funnelSteps", () => {
  test("lists the four steps with the rate from the step before and a bar against the biggest", () => {
    const steps = funnelSteps({ ...addUp([], null), views: 200, interacts: 80, adds: 40, bundleOrders: 10 });
    expect(steps.map((step) => step.label)).toEqual(["Offer views", "Used an offer", "Added to cart", "Bundle orders"]);
    expect(steps.map((step) => step.rate)).toEqual([null, 0.4, 0.5, 0.25]);
    expect(steps.map((step) => step.width)).toEqual([1, 0.4, 0.2, 0.05]);
  });

  test("an empty funnel has no rates and no bars, and never divides by zero", () => {
    const steps = funnelSteps(addUp([], null));
    expect(steps.every((step) => step.rate === null && step.width === 0)).toBe(true);
  });

  test("a rate never goes above 100% even if a count was missed upstream", () => {
    const steps = funnelSteps({ ...addUp([], null), views: 5, interacts: 9, adds: 0, bundleOrders: 0 });
    expect(steps[1]?.rate).toBe(1);
  });
});
