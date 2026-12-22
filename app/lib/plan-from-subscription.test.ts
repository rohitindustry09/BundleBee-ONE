import { describe, expect, test } from "vitest";
import { planFromSubscription } from "./plan-from-subscription";
import type { PartnerSubscription } from "./plan-from-subscription";

const cycle = { startTime: "2026-12-01T00:00:00Z", endTime: "2026-12-31T00:00:00Z" };
const flat = (amount: string, active = true) => ({ handle: "plan", price: { __typename: "FlatRatePrice", active, amount } });
const tiered = (active = true) => ({ handle: "bundle_fee", price: { __typename: "TieredPrice", active } });

describe("planFromSubscription", () => {
  test("a store with no subscription is on the free plan", () => {
    expect(planFromSubscription(null)).toEqual({ plan: "free", cycleStart: null, cancelsAtEnd: false });
  });

  test("a free plan with no charge is still the free plan", () => {
    const subscription: PartnerSubscription = { currentBillingCycle: cycle, items: [flat("0.00")] };
    expect(planFromSubscription(subscription).plan).toBe("free");
  });

  test("a flat monthly charge is the unlimited plan", () => {
    const subscription: PartnerSubscription = { currentBillingCycle: cycle, items: [flat("49.00")] };
    expect(planFromSubscription(subscription)).toEqual({ plan: "unlimited", cycleStart: new Date("2026-12-01T00:00:00Z"), cancelsAtEnd: false });
  });

  test("a usage meter is the performance plan", () => {
    const subscription: PartnerSubscription = { currentBillingCycle: cycle, items: [tiered()] };
    expect(planFromSubscription(subscription).plan).toBe("performance");
  });

  test("usage wins when a plan has both a flat charge and a meter", () => {
    const subscription: PartnerSubscription = { currentBillingCycle: cycle, items: [flat("5.00"), tiered()] };
    expect(planFromSubscription(subscription).plan).toBe("performance");
  });

  test("a price that was replaced is ignored when an active one is next to it", () => {
    const subscription: PartnerSubscription = { currentBillingCycle: cycle, items: [flat("49.00", false), { handle: "free", price: { __typename: "FlatRatePrice", active: true, amount: "0.0" } }] };
    expect(planFromSubscription(subscription).plan).toBe("free");
  });

  // What Shopify really sent for the three plans on a store that is testing them (read from the production log):
  // the paid plans came back with every item flagged inactive, and Unlimited with a price of 0.0.
  describe("the answers a store testing each plan really gets", () => {
    test("Performance: a plan item and the usage meter, both flagged inactive", () => {
      const items = [
        { handle: "performance", price: { __typename: "FlatRatePrice", active: false, amount: "0.0" } },
        { handle: "bundle_fee", price: { __typename: "TieredPrice", active: false } },
      ];
      expect(planFromSubscription({ billingPeriod: "EVERY_30_DAYS", currentBillingCycle: cycle, items }).plan).toBe("performance");
    });

    test("Unlimited: one plan item at 0.0, flagged inactive", () => {
      const items = [{ handle: "unlimited", price: { __typename: "FlatRatePrice", active: false, amount: "0.0" } }];
      expect(planFromSubscription({ billingPeriod: "EVERY_30_DAYS", currentBillingCycle: cycle, items }).plan).toBe("unlimited");
    });

    test("Free: one plan item at 0.0, active", () => {
      const items = [{ handle: "free", price: { __typename: "FlatRatePrice", active: true, amount: "0.0" } }];
      expect(planFromSubscription({ billingPeriod: "EVERY_30_DAYS", currentBillingCycle: cycle, items }).plan).toBe("free");
    });
  });

  test("with every item flagged inactive, the items still name the plan by their price: a meter is Performance, a charge is Unlimited", () => {
    expect(planFromSubscription({ currentBillingCycle: cycle, items: [tiered(false)] }).plan).toBe("performance");
    expect(planFromSubscription({ currentBillingCycle: cycle, items: [flat("49.00", false)] }).plan).toBe("unlimited");
  });

  test("a plan item named after the plan counts even when its price is 0", () => {
    expect(planFromSubscription({ items: [{ handle: "unlimited", price: { __typename: "FlatRatePrice", active: true, amount: "0.0" } }] }).plan).toBe("unlimited");
    expect(planFromSubscription({ items: [{ handle: "performance", price: { __typename: "FlatRatePrice", active: true, amount: "0.0" } }] }).plan).toBe("performance");
  });

  test("a plan the app does not know, at no charge, is the free plan", () => {
    expect(planFromSubscription({ items: [{ handle: "shopify-test", price: { __typename: "FlatRatePrice", active: true, amount: "0.0" } }] }).plan).toBe("free");
  });

  test("reads a scheduled cancellation", () => {
    const subscription: PartnerSubscription = { cancelAtEndOfCycle: true, currentBillingCycle: cycle, items: [flat("49.00")] };
    expect(planFromSubscription(subscription).cancelsAtEnd).toBe(true);
  });

  test("has no cycle start during a trial or when the date cannot be read", () => {
    expect(planFromSubscription({ currentBillingCycle: null, items: [flat("49.00")] }).cycleStart).toBeNull();
    expect(planFromSubscription({ currentBillingCycle: { startTime: "not a date", endTime: "" }, items: [flat("49.00")] }).cycleStart).toBeNull();
  });

  test("a subscription whose items cannot be read is treated as free, never as a paid plan", () => {
    expect(planFromSubscription({ currentBillingCycle: cycle }).plan).toBe("free");
    expect(planFromSubscription({ currentBillingCycle: cycle, items: [{ handle: "x" }] }).plan).toBe("free");
    expect(planFromSubscription({ currentBillingCycle: cycle, items: [flat("not a number")] }).plan).toBe("free");
  });
});
