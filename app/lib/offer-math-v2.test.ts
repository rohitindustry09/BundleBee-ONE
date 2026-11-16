import { describe, expect, test } from "vitest";
import { calcDiscounts, cartInfoOf, isActive } from "./offer-math";
import type { CartLine } from "./offer-math";
import { cleanOffer, cleanOffers } from "./offers";
import type { Offer } from "./offers";

const P = (n: number) => `gid://shopify/Product/${n}`;

const line = (id: string, productId: string, quantity: number, unit: number, ref?: string): CartLine => ({
  id,
  productId,
  quantity,
  unit,
  ...(ref ? { ref } : {}),
});

const config = (...offers: Record<string, unknown>[]) => cleanOffers({ offers });

/** What the customer saves in total: a quick way to check the money adds up. */
function savedBy(lines: CartLine[], candidates: ReturnType<typeof calcDiscounts>): number {
  return candidates.reduce((sum, candidate) => {
    const found = lines.find((item) => item.id === candidate.lineId)!;
    if (candidate.kind === "percent") return sum + (found.unit * candidate.quantity * candidate.value) / 100;
    return sum + (candidate.each ? candidate.value * candidate.quantity : candidate.value);
  }, 0);
}

const bogo = (extra: Record<string, unknown> = {}) => ({
  id: "g1",
  type: "bogo",
  title: "Buy 1 get 1",
  buyProductIds: [P(1)],
  buyQuantity: 1,
  getProductIds: [],
  getQuantity: 1,
  reward: { kind: "free", value: 0 },
  ...extra,
});

describe("BOGO", () => {
  test("buy 1 get 1 free on one product: every second item is free", () => {
    const lines = [line("a", P(1), 4, 10)];
    expect(savedBy(lines, calcDiscounts(lines, config(bogo())))).toBe(20);
  });

  test("an odd item is left at full price", () => {
    const lines = [line("a", P(1), 3, 10)];
    expect(savedBy(lines, calcDiscounts(lines, config(bogo())))).toBe(10);
  });

  test("the cheapest items are the free ones", () => {
    const lines = [line("a", P(1), 1, 30), line("b", P(1), 1, 10)];
    const result = calcDiscounts(lines, config(bogo()));
    expect(result).toEqual([
      { lineId: "b", quantity: 1, kind: "percent", value: 100, each: false, message: "Buy 1 get 1", offerId: "g1" },
    ]);
  });

  test("buy 2 get 3 free needs five items", () => {
    const offer = config(bogo({ buyQuantity: 2, getQuantity: 3 }));
    expect(calcDiscounts([line("a", P(1), 4, 10)], offer)).toEqual([]);
    const five = [line("a", P(1), 5, 10)];
    expect(savedBy(five, calcDiscounts(five, offer))).toBe(30);
  });

  test("the limit caps how many times the deal applies in one order", () => {
    const lines = [line("a", P(1), 10, 10)];
    expect(savedBy(lines, calcDiscounts(lines, config(bogo({ limit: 2 }))))).toBe(20);
  });

  test("a different product as the reward: buy a shirt, get a hat half off", () => {
    const offer = config(bogo({ getProductIds: [P(2)], reward: { kind: "percent", value: 50 } }));
    const lines = [line("s", P(1), 2, 40), line("h", P(2), 1, 20)];
    expect(calcDiscounts(lines, offer)).toEqual([
      { lineId: "h", quantity: 1, kind: "percent", value: 50, each: false, message: "Buy 1 get 1", offerId: "g1" },
    ]);
  });

  test("no discount for the reward without the purchase", () => {
    const offer = config(bogo({ getProductIds: [P(2)] }));
    expect(calcDiscounts([line("h", P(2), 1, 20)], offer)).toEqual([]);
  });

  test("a fixed reward price is the price of each reward item", () => {
    const offer = config(bogo({ reward: { kind: "fixed_price", value: 5 } }));
    const lines = [line("a", P(1), 2, 20)];
    expect(savedBy(lines, calcDiscounts(lines, offer))).toBe(15);
  });
});

describe("fixed prices", () => {
  test("a quantity tier can be a price for a group: 3 for $50", () => {
    const offer = config({
      id: "q",
      type: "quantity",
      title: "Three for 50",
      productIds: [P(1)],
      tiers: [{ quantity: 3, kind: "fixed_price", value: 50 }],
    });
    const three = [line("a", P(1), 3, 20)];
    expect(savedBy(three, calcDiscounts(three, offer))).toBe(10);
    const seven = [line("a", P(1), 7, 20)];
    // Two groups of three are $50 each; the seventh item stays at $20.
    expect(savedBy(seven, calcDiscounts(seven, offer))).toBe(20);
  });

  test("a bundle can be a set price, and never raises the price", () => {
    const offer = config({
      id: "b",
      type: "bundle",
      title: "Set",
      items: [
        { productId: P(1), quantity: 1 },
        { productId: P(2), quantity: 1 },
      ],
      kind: "fixed_price",
      value: 25,
    });
    const lines = [line("a", P(1), 1, 20), line("b", P(2), 1, 20)];
    expect(savedBy(lines, calcDiscounts(lines, offer))).toBe(15);
    const cheap = [line("a", P(1), 1, 5), line("b", P(2), 1, 5)];
    expect(calcDiscounts(cheap, offer)).toEqual([]);
  });

  test("a none discount shows the offer but takes nothing off, and leaves the items for other offers", () => {
    const none = {
      id: "n",
      type: "quantity",
      title: "Display only",
      productIds: [P(1)],
      tiers: [{ quantity: 2, kind: "none", value: 0 }],
      priority: 1,
    };
    const lines = [line("a", P(1), 2, 10)];
    expect(savedBy(lines, calcDiscounts(lines, config(none, bogo())))).toBe(10);
  });
});

describe("mix and match and frequently bought together", () => {
  test("any 3 of the pool at 20% off, in whole groups of 3", () => {
    const offer = config({
      id: "m",
      type: "mix_match",
      title: "Mix 3",
      productIds: [P(1), P(2), P(3)],
      choose: 3,
      kind: "percent",
      value: 20,
    });
    const lines = [line("a", P(1), 2, 10), line("b", P(2), 2, 10), line("c", P(3), 1, 10)];
    // Five items: one group of three gets 20% off, two are left at full price.
    expect(savedBy(lines, calcDiscounts(lines, offer))).toBe(6);
  });

  test("a frequently-bought-together set is discounted only when the whole set is in the cart", () => {
    const offer = config({
      id: "f",
      type: "fbt",
      title: "Together",
      mainProductId: P(1),
      productIds: [P(2), P(3)],
      kind: "percent",
      value: 10,
    });
    expect(calcDiscounts([line("a", P(1), 1, 10), line("b", P(2), 1, 10)], offer)).toEqual([]);
    const full = [line("a", P(1), 1, 10), line("b", P(2), 1, 10), line("c", P(3), 1, 10)];
    expect(savedBy(full, calcDiscounts(full, offer))).toBe(3);
  });
});

describe("free gifts and checkbox upsells", () => {
  const gift = {
    id: "gift",
    type: "gift",
    title: "Free tote",
    giftProductId: P(9),
    quantity: 1,
    trigger: { kind: "subtotal", value: 50 },
  };

  test("the gift is free once the cart reaches the amount", () => {
    const lines = [line("a", P(1), 2, 30), line("g", P(9), 1, 12, "gift")];
    expect(calcDiscounts(lines, config(gift))).toEqual([
      { lineId: "g", quantity: 1, kind: "percent", value: 100, each: false, message: "Free tote", offerId: "gift" },
    ]);
  });

  test("the gift is not free below the amount", () => {
    const lines = [line("a", P(1), 1, 30), line("g", P(9), 1, 12, "gift")];
    expect(calcDiscounts(lines, config(gift))).toEqual([]);
  });

  test("a gift product added by hand, without the offer's reference, is never free", () => {
    const lines = [line("a", P(1), 2, 30), line("g", P(9), 1, 12)];
    expect(calcDiscounts(lines, config(gift))).toEqual([]);
  });

  test("the gift itself does not count toward the amount that unlocks it", () => {
    const lines = [line("a", P(1), 1, 40), line("g", P(9), 1, 20, "gift")];
    expect(calcDiscounts(lines, config(gift))).toEqual([]);
  });

  test("only the offered quantity of the gift is free", () => {
    const lines = [line("a", P(1), 2, 30), line("g", P(9), 3, 12, "gift")];
    expect(calcDiscounts(lines, config(gift))[0]?.quantity).toBe(1);
  });

  const upsell = {
    id: "up",
    type: "checkbox_upsell",
    title: "Gift box",
    hostProductIds: [P(1)],
    productId: P(8),
    reward: { kind: "percent", value: 50 },
  };

  test("an upsell gets its price only with its reference and a host product in the cart", () => {
    expect(calcDiscounts([line("a", P(1), 1, 20), line("u", P(8), 1, 10, "up")], config(upsell))).toHaveLength(1);
    expect(calcDiscounts([line("u", P(8), 1, 10, "up")], config(upsell))).toEqual([]);
    expect(calcDiscounts([line("a", P(1), 1, 20), line("u", P(8), 1, 10)], config(upsell))).toEqual([]);
  });
});

describe("schedule, conditions and priority", () => {
  const dated = (schedule: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    cleanOffer({ ...bogo(), schedule, ...extra }) as Offer;
  const info = (date: string | null) => cartInfoOf([line("a", P(1), 2, 10)], { date });

  test("a dated offer runs only inside its dates, by the store's date", () => {
    const offer = dated({ start: "2026-12-01", end: "2026-12-31" });
    expect(isActive(offer, info("2026-11-30"))).toBe(false);
    expect(isActive(offer, info("2026-12-01"))).toBe(true);
    expect(isActive(offer, info("2026-12-31"))).toBe(true);
    expect(isActive(offer, info("2027-01-01"))).toBe(false);
  });

  test("a dated offer does not run when the date is unknown, but an undated one does", () => {
    expect(isActive(dated({ start: "2026-12-01", end: null }), info(null))).toBe(false);
    expect(isActive(dated({ start: null, end: null }), info(null))).toBe(true);
  });

  test("minimum subtotal and quantity", () => {
    const offer = dated({}, { conditions: { minSubtotal: 50, minQuantity: 3 } });
    expect(isActive(offer, cartInfoOf([line("a", P(1), 2, 10)]))).toBe(false);
    expect(isActive(offer, cartInfoOf([line("a", P(1), 5, 10)]))).toBe(true);
  });

  test("first-order-only excludes returning customers but lets guests through", () => {
    const offer = dated({}, { conditions: { firstOrderOnly: true } });
    const cart = (ordersCount: number | null) => cartInfoOf([line("a", P(1), 2, 10)], { ordersCount });
    expect(isActive(offer, cart(0))).toBe(true);
    expect(isActive(offer, cart(null))).toBe(true);
    expect(isActive(offer, cart(3))).toBe(false);
  });

  test("countries limit where the offer runs", () => {
    const offer = dated({}, { conditions: { countries: ["US", "CA"] } });
    const cart = (country: string | null) => cartInfoOf([line("a", P(1), 2, 10)], { country });
    expect(isActive(offer, cart("US"))).toBe(true);
    expect(isActive(offer, cart("GB"))).toBe(false);
    expect(isActive(offer, cart(null))).toBe(false);
  });

  test("a lower priority number gets the items first", () => {
    const lines = [line("a", P(1), 2, 10)];
    const tier = {
      id: "q",
      type: "quantity",
      title: "Tier",
      productIds: [P(1)],
      tiers: [{ quantity: 2, kind: "percent", value: 10 }],
    };
    // BOGO (default 40) beats a plain tier (default 100): the second item is free, not 10% off.
    expect(calcDiscounts(lines, config(tier, bogo())).map((candidate) => candidate.offerId)).toEqual(["g1"]);
    // Giving the tier a lower number reverses it.
    expect(calcDiscounts(lines, config({ ...tier, priority: 1 }, bogo())).map((candidate) => candidate.offerId)).toEqual(["q"]);
  });

  test("an item is never discounted twice across offers", () => {
    const lines = [line("a", P(1), 2, 10)];
    const total = calcDiscounts(lines, config(bogo(), bogo({ id: "g2" })));
    expect(savedBy(lines, total)).toBe(10);
  });
});
