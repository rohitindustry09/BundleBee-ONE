import { describe, expect, test } from "vitest";
import { overviewStats, parseRange, rangeStart } from "./overview";

const NOW = new Date("2026-12-09T12:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const event = (hours: number, bundleCents: number, orderCents: number) => ({ createdAt: ago(hours), bundleCents, orderCents });

describe("parseRange", () => {
  test("accepts the four ranges and defaults to 7 days", () => {
    expect(parseRange("24h")).toBe("24h");
    expect(parseRange("all")).toBe("all");
    expect(parseRange("nope")).toBe("7d");
    expect(parseRange(null)).toBe("7d");
  });
});

describe("rangeStart", () => {
  test("is null for all time", () => {
    expect(rangeStart("all", NOW)).toBeNull();
    expect(rangeStart("24h", NOW)?.toISOString()).toBe("2026-12-08T12:00:00.000Z");
  });
});

describe("overviewStats", () => {
  const events = [event(2, 3000, 8000), event(5, 0, 4000), event(30, 2000, 6000), event(200, 9999, 9999)];

  test("7 days counts the events inside it", () => {
    const stats = overviewStats(events, "7d", NOW);
    expect(stats.orders).toBe(3);
    expect(stats.bundleOrders).toBe(2);
    expect(stats.bundleSalesCents).toBe(5000);
    expect(stats.averageBundleOrderCents).toBe(7000);
    expect(stats.bundleOrderShare).toBeCloseTo(2 / 3);
    expect(stats.bundleRevenueShare).toBeCloseTo(5000 / 18_000);
  });

  test("24 hours leaves out older orders", () => {
    const stats = overviewStats(events, "24h", NOW);
    expect(stats).toMatchObject({ orders: 2, bundleOrders: 1, bundleSalesCents: 3000, averageBundleOrderCents: 8000 });
    expect(stats.series.sales).toHaveLength(24);
    expect(stats.series.sales.reduce((a, b) => a + b, 0)).toBe(3000);
  });

  test("all time includes everything, in 12 slices", () => {
    const stats = overviewStats(events, "all", NOW);
    expect(stats.orders).toBe(4);
    expect(stats.series.sales).toHaveLength(12);
    expect(stats.bundleSalesCents).toBe(3000 + 2000 + 9999);
  });

  test("no orders gives zeros, not NaN", () => {
    const stats = overviewStats([], "7d", NOW);
    expect(stats).toMatchObject({ bundleSalesCents: 0, averageBundleOrderCents: null, orders: 0, bundleOrderShare: 0, bundleRevenueShare: 0 });
    expect(stats.series.orderShare.every((value) => value === 0)).toBe(true);
    expect(overviewStats([], "all", NOW).series.sales).toHaveLength(12);
  });
});
