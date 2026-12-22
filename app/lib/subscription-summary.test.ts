import { describe, expect, test } from "vitest";
import { summariseSubscription } from "./subscription-summary";

describe("summariseSubscription", () => {
  test("no subscription reads as none", () => {
    expect(summariseSubscription(null)).toBe("no subscription");
  });

  test("names the plan read, the period, the cancellation flag and each item's handle, price type and flags", () => {
    const text = summariseSubscription({
      billingPeriod: "EVERY_30_DAYS",
      cancelAtEndOfCycle: false,
      items: [
        { handle: "bundle_fee", price: { __typename: "TieredPrice", active: true } },
        { handle: "unlimited", price: { __typename: "FlatRatePrice", active: false, amount: "49.0" } },
      ],
    });
    expect(text).toBe("plan read as performance; period EVERY_30_DAYS; cancels at end of cycle: no; items: bundle_fee TieredPrice active; unlimited FlatRatePrice inactive 49.0");
  });

  test("says so when there are no items, and when a cancellation is scheduled", () => {
    const text = summariseSubscription({ cancelAtEndOfCycle: true, items: [] });
    expect(text).toBe("plan read as free; period unknown; cancels at end of cycle: yes; items: none");
  });

  test("copes with items that have no handle or price", () => {
    expect(summariseSubscription({ items: [{}] })).toContain("items: (no handle) (no price)");
  });
});
