import { describe, expect, test } from "vitest";
import { pruneProduct } from "./offer-prune";
import { cleanOffers } from "./offers";

const P = (n: number) => `gid://shopify/Product/${n}`;

const config = (...offers: Record<string, unknown>[]) => cleanOffers({ offers });

describe("pruneProduct", () => {
  test("an offer that does not name the product is left exactly as it was", () => {
    const before = config({ id: "q", type: "quantity", title: "Q", productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10 }] });
    const { config: after, paused, trimmed } = pruneProduct(before, P(9));
    expect(after).toEqual(before);
    expect(paused).toEqual([]);
    expect(trimmed).toEqual([]);
  });

  test("a quantity break with other products left just loses the product", () => {
    const before = config({ id: "q", type: "quantity", title: "Q", productIds: [P(1), P(2)], tiers: [{ quantity: 2, kind: "percent", value: 10 }] });
    const { config: after, trimmed } = pruneProduct(before, P(1));
    expect(after.offers[0]).toMatchObject({ productIds: [P(2)], enabled: true });
    expect(trimmed).toEqual(["Q"]);
  });

  test("a quantity break with no products left is paused, not deleted", () => {
    const before = config({ id: "q", type: "quantity", title: "Q", productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10 }] });
    const { config: after, paused } = pruneProduct(before, P(1));
    expect(after.offers).toHaveLength(1);
    expect(after.offers[0]!.enabled).toBe(false);
    expect(paused).toEqual(["Q"]);
  });

  test("a bundle that drops below two products is paused", () => {
    const before = config({
      id: "b",
      type: "bundle",
      title: "Pair",
      items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }],
      anchorProductId: P(1),
      kind: "percent",
      value: 10,
    });
    expect(pruneProduct(before, P(2)).paused).toEqual(["Pair"]);
  });

  test("a bundle of three keeps working without one partner, and its anchor moves if needed", () => {
    const before = config({
      id: "b",
      type: "bundle",
      title: "Trio",
      items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }, { productId: P(3), quantity: 1 }],
      anchorProductId: P(1),
      kind: "percent",
      value: 10,
    });
    const { config: after } = pruneProduct(before, P(1));
    expect(after.offers[0]).toMatchObject({ enabled: true, anchorProductId: P(2) });
  });

  test("a gift whose product is deleted is paused", () => {
    const before = config({ id: "g", type: "gift", title: "Tote", giftProductId: P(9), quantity: 1, trigger: { kind: "subtotal", value: 50 } });
    expect(pruneProduct(before, P(9)).config.offers[0]!.enabled).toBe(false);
  });

  test("a frequently-bought-together set loses a suggestion but pauses if its main product goes", () => {
    const before = config({ id: "f", type: "fbt", title: "F", mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10 });
    expect(pruneProduct(before, P(2)).config.offers[0]).toMatchObject({ productIds: [P(3)], enabled: true });
    expect(pruneProduct(before, P(1)).config.offers[0]!.enabled).toBe(false);
  });

  test("a buy-X-get-Y whose different reward product is deleted is paused, not turned into a same-product deal", () => {
    const before = config({ id: "g", type: "bogo", title: "B", buyProductIds: [P(1)], buyQuantity: 1, getProductIds: [P(2)], getQuantity: 1, reward: { kind: "free", value: 0 } });
    expect(pruneProduct(before, P(2)).config.offers[0]!.enabled).toBe(false);
  });

  test("an upsell pauses when the offered product is deleted but only trims a host product", () => {
    const before = config({ id: "u", type: "checkbox_upsell", title: "U", hostProductIds: [P(1), P(2)], productId: P(3), reward: { kind: "free", value: 0 } });
    expect(pruneProduct(before, P(1)).config.offers[0]).toMatchObject({ hostProductIds: [P(2)], enabled: true });
    expect(pruneProduct(before, P(3)).config.offers[0]!.enabled).toBe(false);
  });

  test("an offer that was already off is not reported as newly paused", () => {
    const before = config({ id: "g", type: "gift", title: "Tote", enabled: false, giftProductId: P(9), quantity: 1, trigger: { kind: "subtotal", value: 50 } });
    expect(pruneProduct(before, P(9)).paused).toEqual([]);
  });
});
