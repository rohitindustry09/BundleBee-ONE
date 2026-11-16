import { describe, expect, test } from "vitest";
import { bundleForAnchor, bundlePartners, productIdsOf } from "./offer-products";
import { cleanOffers } from "./offers";
import type { BundleOffer } from "./offers";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";
const P3 = "gid://shopify/Product/3";

describe("productIdsOf", () => {
  test("lists every product the offers name, once each", () => {
    const { offers } = cleanOffers({
      offers: [
        { id: "q", type: "quantity", title: "Q", productIds: [P1, P2], tiers: [{ quantity: 2, kind: "percent", value: 5 }] },
        { id: "b", type: "bundle", title: "B", items: [{ productId: P2, quantity: 1 }, { productId: P3, quantity: 1 }], kind: "percent", value: 5 },
      ],
    });
    expect(productIdsOf(offers)).toEqual([P1, P2, P3]);
  });
});

describe("bundlePartners", () => {
  test("every item except the anchor", () => {
    const offer = cleanOffers({
      offers: [{ id: "b", type: "bundle", title: "B", items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 2 }], anchorProductId: P1, kind: "percent", value: 10 }],
    }).offers[0] as BundleOffer;
    expect(bundlePartners(offer)).toEqual([{ productId: P2, quantity: 2 }]);
  });
});

describe("bundleForAnchor", () => {
  test("the enabled bundle whose page is this product", () => {
    const { offers } = cleanOffers({
      offers: [
        { id: "b1", type: "bundle", title: "B1", items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }], anchorProductId: P1, kind: "percent", value: 10 },
        { id: "b2", type: "bundle", title: "B2", items: [{ productId: P2, quantity: 1 }, { productId: P3, quantity: 1 }], anchorProductId: P3, kind: "percent", value: 10, enabled: false },
      ],
    });
    expect(bundleForAnchor(offers, P1)?.id).toBe("b1");
    expect(bundleForAnchor(offers, P3)).toBeNull();
    expect(bundleForAnchor(offers, P2)).toBeNull();
  });
});
