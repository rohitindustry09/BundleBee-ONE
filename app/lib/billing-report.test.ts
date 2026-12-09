import { describe, expect, test } from "vitest";
import { offerSales, periodSummary } from "./billing-report";

describe("periodSummary", () => {
  test("a store with no orders has all its free orders and cap left", () => {
    expect(periodSummary(null)).toMatchObject({ salesCents: 0, freeLeft: 10, capLeftCents: 4900, capHit: false });
  });

  test("counts down the free orders and the cap", () => {
    expect(periodSummary({ salesCents: 50_000, feeCents: 1_200, orders: 14, capHit: false })).toMatchObject({ freeLeft: 0, capLeftCents: 3_700 });
    expect(periodSummary({ salesCents: 1, feeCents: 0, orders: 3, capHit: false }).freeLeft).toBe(7);
  });
});

describe("offerSales", () => {
  const titles = { a: "Buy 2 save 10%", b: "Free gift" };

  test("adds up per offer, biggest first, with shares", () => {
    const result = offerSales([{ byOffer: '{"a":3000,"b":1000}' }, { byOffer: '{"a":1000,"other":1000}' }], titles);
    expect(result.map((row) => [row.title, row.cents])).toEqual([
      ["Buy 2 save 10%", 4000],
      ["Free gift", 1000],
      ["Discounted bundle items", 1000],
    ]);
    expect(result[0]?.share).toBeCloseTo(4 / 6);
  });

  test("names a deleted offer and survives bad data", () => {
    const result = offerSales([{ byOffer: '{"gone":500}' }, { byOffer: "not json" }], titles);
    expect(result).toEqual([{ id: "gone", title: "A deleted offer", cents: 500, share: 1 }]);
  });

  test("no events means no rows", () => {
    expect(offerSales([], titles)).toEqual([]);
  });
});
