import { describe, expect, test } from "vitest";
import { calcDiscounts, offersForProduct } from "./offer-math";
import type { CartLine } from "./offer-math";
import { cleanOffers } from "./offers";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";
const P3 = "gid://shopify/Product/3";

const line = (id: string, productId: string, quantity: number, unit: number): CartLine => ({
  id,
  productId,
  quantity,
  unit,
});

const config = (...offers: Record<string, unknown>[]) => cleanOffers({ offers });

const quantity = (extra: Record<string, unknown> = {}) => ({
  id: "q1",
  type: "quantity",
  title: "Buy more",
  productIds: [P1],
  tiers: [
    { quantity: 2, kind: "percent", value: 10 },
    { quantity: 4, kind: "percent", value: 20 },
  ],
  ...extra,
});

const bundle = (extra: Record<string, unknown> = {}) => ({
  id: "b1",
  type: "bundle",
  title: "Pair",
  items: [
    { productId: P1, quantity: 1 },
    { productId: P2, quantity: 1 },
  ],
  kind: "percent",
  value: 15,
  ...extra,
});

describe("quantity breaks", () => {
  test("the highest tier reached gives its discount on every item", () => {
    const result = calcDiscounts([line("a", P1, 4, 10)], config(quantity()));
    expect(result).toEqual([
      { lineId: "a", quantity: 4, kind: "percent", value: 20, each: true, message: "Buy more: Buy 4, save 20%", offerId: "q1" },
    ]);
  });

  test("nothing below the first tier", () => {
    expect(calcDiscounts([line("a", P1, 1, 10)], config(quantity()))).toEqual([]);
  });

  test("counts the quantity across the product's variants together", () => {
    const result = calcDiscounts([line("a", P1, 1, 10), line("b", P1, 1, 12)], config(quantity()));
    expect(result.map((entry) => [entry.lineId, entry.value])).toEqual([["a", 10], ["b", 10]]);
  });

  test("an amount off each item is never more than the item costs", () => {
    const offer = quantity({ tiers: [{ quantity: 2, kind: "amount", value: 50 }] });
    const result = calcDiscounts([line("a", P1, 2, 8)], config(offer));
    expect(result[0]).toMatchObject({ kind: "amount", value: 8, each: true });
  });

  test("products that are not in the offer are left alone", () => {
    expect(calcDiscounts([line("a", P3, 9, 10)], config(quantity()))).toEqual([]);
  });

  test("an offer switched off does nothing", () => {
    expect(calcDiscounts([line("a", P1, 4, 10)], config(quantity({ enabled: false })))).toEqual([]);
  });

  test("a line gets only the first quantity offer that reaches it", () => {
    const second = quantity({ id: "q2", title: "Other", tiers: [{ quantity: 2, kind: "percent", value: 50 }] });
    const result = calcDiscounts([line("a", P1, 2, 10)], config(quantity(), second));
    expect(result).toHaveLength(1);
    expect(result[0]!.offerId).toBe("q1");
  });
});

describe("bundles", () => {
  test("a bundle in the cart is discounted on its products", () => {
    const result = calcDiscounts([line("a", P1, 1, 10), line("b", P2, 1, 20)], config(bundle()));
    expect(result.map((entry) => [entry.lineId, entry.quantity, entry.kind, entry.value])).toEqual([
      ["a", 1, "percent", 15],
      ["b", 1, "percent", 15],
    ]);
  });

  test("nothing when a product of the bundle is missing", () => {
    expect(calcDiscounts([line("a", P1, 3, 10)], config(bundle()))).toEqual([]);
  });

  test("two bundles in the cart discount two of each product, and the rest stay full price", () => {
    const result = calcDiscounts([line("a", P1, 3, 10), line("b", P2, 2, 20)], config(bundle()));
    expect(result.map((entry) => [entry.lineId, entry.quantity])).toEqual([["a", 2], ["b", 2]]);
  });

  test("a bundle that needs two of a product uses them in each set", () => {
    const offer = bundle({ items: [{ productId: P1, quantity: 2 }, { productId: P2, quantity: 1 }] });
    expect(calcDiscounts([line("a", P1, 3, 10), line("b", P2, 5, 20)], config(offer)).map((e) => [e.lineId, e.quantity])).toEqual([["a", 2], ["b", 1]]);
  });

  test("an amount off each bundle is shared out and adds up exactly", () => {
    const offer = bundle({ kind: "amount", value: 10 });
    const result = calcDiscounts([line("a", P1, 1, 10), line("b", P2, 1, 20)], config(offer));
    expect(result.every((entry) => entry.kind === "amount" && entry.each === false)).toBe(true);
    expect(result.reduce((sum, entry) => sum + entry.value, 0)).toBeCloseTo(10, 2);
    expect(result.map((entry) => entry.value)).toEqual([3.33, 6.67]);
  });

  test("an amount off is never more than the bundle is worth", () => {
    const offer = bundle({ kind: "amount", value: 500 });
    const result = calcDiscounts([line("a", P1, 1, 10), line("b", P2, 1, 20)], config(offer));
    expect(result.reduce((sum, entry) => sum + entry.value, 0)).toBeCloseTo(30, 2);
  });

  test("the bundle that saves the most goes first, and shares nothing with the other", () => {
    const cheap = bundle({ id: "b1", value: 5 });
    const rich = bundle({ id: "b2", title: "Big", value: 40 });
    const result = calcDiscounts([line("a", P1, 1, 10), line("b", P2, 1, 20)], config(cheap, rich));
    expect(new Set(result.map((entry) => entry.offerId))).toEqual(new Set(["b2"]));
  });

  test("a bundle takes its items before a quantity break, which then counts what is left", () => {
    const result = calcDiscounts(
      [line("a", P1, 3, 10), line("b", P2, 1, 20)],
      config(bundle(), quantity()),
    );
    const bundled = result.filter((entry) => entry.offerId === "b1");
    const broken = result.filter((entry) => entry.offerId === "q1");
    expect(bundled.map((entry) => [entry.lineId, entry.quantity])).toEqual([["a", 1], ["b", 1]]);
    // Two of P1 are left, which reaches the first tier.
    expect(broken).toMatchObject([{ lineId: "a", quantity: 2, value: 10 }]);
  });
});

describe("offersForProduct", () => {
  test("the enabled offers that include a product", () => {
    const set = config(quantity(), bundle({ id: "b2" }), quantity({ id: "q3", productIds: [P3] }), quantity({ id: "q4", enabled: false }));
    expect(offersForProduct(set, P1).map((offer) => offer.id)).toEqual(["q1", "b2"]);
    expect(offersForProduct(set, P3).map((offer) => offer.id)).toEqual(["q3"]);
  });
});
