import { describe, expect, test } from "vitest";
import { periodKeyFor, refundCredit, stableAnchor } from "./billing-period";

describe("periodKeyFor", () => {
  test("uses the calendar month before a subscription", () => {
    expect(periodKeyFor(null, new Date("2026-12-09T10:00:00Z"))).toBe("2026-12");
  });

  test("uses 30-day windows from the subscription start", () => {
    const start = new Date("2026-12-01T00:00:00Z");
    expect(periodKeyFor(start, new Date("2026-12-30T23:59:00Z"))).toBe("2026-12-01+0");
    expect(periodKeyFor(start, new Date("2026-12-31T00:00:00Z"))).toBe("2026-12-01+1");
    expect(periodKeyFor(start, new Date("2026-11-01T00:00:00Z"))).toBe("2026-12-01+0");
  });
});

describe("refundCredit", () => {
  const order = { feeCents: 400, bundleCents: 40_000, creditedCents: 0 };

  test("credits the matching share of the fee", () => {
    expect(refundCredit({ ...order, refundedBundleCents: 10_000 })).toBe(100);
  });

  test("credits everything for a full refund, and never more than the fee", () => {
    expect(refundCredit({ ...order, refundedBundleCents: 40_000 })).toBe(400);
    expect(refundCredit({ ...order, refundedBundleCents: 90_000 })).toBe(400);
  });

  test("does not credit the same part twice", () => {
    expect(refundCredit({ ...order, creditedCents: 100, refundedBundleCents: 10_000 })).toBe(0);
    expect(refundCredit({ ...order, creditedCents: 100, refundedBundleCents: 20_000 })).toBe(100);
  });

  test("a free order or an empty refund credits nothing", () => {
    expect(refundCredit({ feeCents: 0, bundleCents: 5000, creditedCents: 0, refundedBundleCents: 5000 })).toBe(0);
    expect(refundCredit({ ...order, refundedBundleCents: 0 })).toBe(0);
  });
});

describe("stableAnchor", () => {
  const stored = new Date("2026-12-01T00:00:00Z");

  test("takes the cycle start when there is nothing saved yet", () => {
    const fresh = new Date("2026-12-05T00:00:00Z");
    expect(stableAnchor(null, fresh)).toBe(fresh);
  });

  test("keeps what is saved when Shopify gives no cycle (a trial)", () => {
    expect(stableAnchor(stored, null)).toBe(stored);
    expect(stableAnchor(null, null)).toBeNull();
  });

  test("keeps the saved start when the new cycle is a whole number of 30-day windows later, so one cycle keeps one period key", () => {
    expect(stableAnchor(stored, new Date("2026-12-31T00:00:00Z"))).toBe(stored);
    expect(stableAnchor(stored, new Date("2027-01-30T00:00:00Z"))).toBe(stored);
    expect(stableAnchor(stored, new Date("2026-12-31T20:00:00Z"))).toBe(stored);
  });

  test("starts over when the cycle no longer lines up, as after a plan change", () => {
    const fresh = new Date("2026-12-14T00:00:00Z");
    expect(stableAnchor(stored, fresh)).toBe(fresh);
  });
});
