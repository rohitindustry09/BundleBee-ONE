import { describe, expect, test } from "vitest";
import { limitProblem, PLANS, planFromSubscriptions } from "./plans";
import { cleanOffers } from "./offers";

const offer = (id: string, enabled = true) => ({
  id,
  type: "quantity",
  title: id,
  enabled,
  productIds: ["gid://shopify/Product/1"],
  tiers: [{ quantity: 2, kind: "percent", value: 10 }],
});
const set = (...offers: Record<string, unknown>[]) => cleanOffers({ offers }).offers;

describe("planFromSubscriptions", () => {
  test("an active subscription means the paid plan; none, or a cancelled one, means free", () => {
    expect(planFromSubscriptions([])).toBe("free");
    expect(planFromSubscriptions([{ name: "Unlimited", status: "ACTIVE" }])).toBe("paid");
    expect(planFromSubscriptions([{ name: "Unlimited", status: "CANCELLED" }])).toBe("free");
  });
});

describe("limitProblem", () => {
  test("the free plan allows its limit and refuses one more", () => {
    const two = set(offer("a"), offer("b"));
    expect(limitProblem("free", set(offer("a")), two)).toBeNull();
    const three = set(offer("a"), offer("b"), offer("c"));
    expect(limitProblem("free", two, three)).toContain("2 offers on at once");
  });

  test("paused offers do not count", () => {
    expect(limitProblem("free", set(offer("a"), offer("b")), set(offer("a"), offer("b"), offer("c", false)))).toBeNull();
  });

  test("a store already over the limit can still pause, delete or edit, but not add", () => {
    const over = set(offer("a"), offer("b"), offer("c"));
    expect(limitProblem("free", over, set(offer("a"), offer("b")))).toBeNull();
    expect(limitProblem("free", over, over)).toBeNull();
    expect(limitProblem("free", over, set(offer("a"), offer("b"), offer("c"), offer("d")))).not.toBeNull();
  });

  test("the paid plan has no limit", () => {
    const many = set(...Array.from({ length: 20 }, (_, i) => offer(`o${i}`)));
    expect(limitProblem("paid", [], many)).toBeNull();
    expect(PLANS.paid.activeOffers).toBeNull();
  });
});
