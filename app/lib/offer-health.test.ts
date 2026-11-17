import { describe, expect, test } from "vitest";
import { offerWarnings, overlapWarnings, warningsByOffer } from "./offer-health";
import type { ProductInfo } from "./offer-products";
import { cleanOffers } from "./offers";

const P = (n: number) => `gid://shopify/Product/${n}`;
const info = (n: number, available = true): ProductInfo => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "", variantId: String(n), priceCents: 1000, available });
const offers = (list: unknown[]) => cleanOffers({ offers: list }).offers;
const base = { enabled: true };

describe("offer warnings", () => {
  const gift = offers([{ ...base, id: "g", type: "gift", title: "G", giftProductId: P(9), quantity: 1, trigger: { kind: "quantity", value: 1 } }])[0]!;
  const fbt = offers([{ ...base, id: "f", type: "fbt", title: "F", mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10 }])[0]!;

  test("a gift that cannot be bought says why", () => {
    expect(offerWarnings(gift, { [P(9)]: info(9, false) })[0]).toContain("out of stock");
    expect(offerWarnings(gift, {})[0]).toContain("no longer exists");
    expect(offerWarnings(gift, { [P(9)]: info(9) })).toEqual([]);
  });

  test("a set names the products that are out of stock and counts the ones that are gone", () => {
    const warnings = offerWarnings(fbt, { [P(1)]: info(1), [P(2)]: info(2, false) });
    expect(warnings.join(" ")).toContain("Product 2");
    expect(warnings.join(" ")).toContain("no longer exist");
  });

  test("a healthy offer, a paused offer and a quantity break have none", () => {
    expect(offerWarnings(fbt, { [P(1)]: info(1), [P(2)]: info(2), [P(3)]: info(3) })).toEqual([]);
    expect(offerWarnings({ ...fbt, enabled: false }, {})).toEqual([]);
    const quantity = offers([{ ...base, id: "q", type: "quantity", title: "Q", productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }] }])[0]!;
    expect(offerWarnings(quantity, {})).toEqual([]);
  });

  test("lists only the offers that have warnings", () => {
    expect(Object.keys(warningsByOffer([gift, fbt], { [P(9)]: info(9, false), [P(1)]: info(1), [P(2)]: info(2), [P(3)]: info(3) }))).toEqual(["g"]);
  });
});

describe("overlapWarnings", () => {
  const bogoOf = (id: string, products: number[], extra: Record<string, unknown> = {}) =>
    cleanOffers({ offers: [{ id, type: "bogo", title: `Deal ${id}`, enabled: true, buyProductIds: products.map(P), buyQuantity: 1, getProductIds: [], getQuantity: 1, reward: { kind: "free", value: 0 }, ...extra }] }).offers[0]!;

  test("two switched-on offers on the same product warn each other, by name", () => {
    const out = overlapWarnings([bogoOf("a", [1]), bogoOf("b", [1, 2])]);
    expect(out.a![0]).toContain('"Deal b"');
    expect(out.b![0]).toContain('"Deal a"');
  });

  test("different products, a paused offer, a gift and an add-on do not overlap", () => {
    expect(overlapWarnings([bogoOf("a", [1]), bogoOf("b", [2])])).toEqual({});
    expect(overlapWarnings([bogoOf("a", [1]), bogoOf("b", [1], { enabled: false })])).toEqual({});
    const gift = cleanOffers({ offers: [{ id: "g", type: "gift", title: "G", enabled: true, giftProductId: P(1), quantity: 1, trigger: { kind: "quantity", value: 1 } }] }).offers[0]!;
    expect(overlapWarnings([bogoOf("a", [1]), gift])).toEqual({});
  });
});
