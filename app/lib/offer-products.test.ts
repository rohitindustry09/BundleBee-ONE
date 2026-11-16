import { describe, expect, test } from "vitest";
import { productIdsOf } from "./offer-products";
import { cleanOffers } from "./offers";

describe("productIdsOf", () => {
  test("lists every product the offers name, once each", () => {
    const { offers } = cleanOffers({
      offers: [
        { id: "q", type: "quantity", title: "Q", productIds: ["gid://shopify/Product/1", "gid://shopify/Product/2"], tiers: [{ quantity: 2, kind: "percent", value: 5 }] },
        { id: "b", type: "bundle", title: "B", items: [{ productId: "gid://shopify/Product/2", quantity: 1 }, { productId: "gid://shopify/Product/3", quantity: 1 }], kind: "percent", value: 5 },
      ],
    });
    expect(productIdsOf(offers)).toEqual([
      "gid://shopify/Product/1",
      "gid://shopify/Product/2",
      "gid://shopify/Product/3",
    ]);
  });
});
