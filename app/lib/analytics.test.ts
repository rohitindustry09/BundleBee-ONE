import { describe, expect, test } from "vitest";
import { offerForTitle, summarizeOrders } from "./analytics";
import type { OrderRow } from "./analytics";
import { cleanOffers } from "./offers";

const P = (n: number) => `gid://shopify/Product/${n}`;
const { offers } = cleanOffers({
  offers: [
    { id: "q1", type: "quantity", title: "Buy more", productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10 }, { quantity: 4, kind: "percent", value: 20 }] },
    { id: "g1", type: "bogo", title: "Buy 1, get 1 free", buyProductIds: [P(1)], buyQuantity: 1, getQuantity: 1, reward: { kind: "free", value: 0 } },
  ],
});

const order = (id: string, total: number, ...discounts: [string, number][]): OrderRow => ({
  id,
  total,
  discounts: discounts.map(([title, amount]) => ({ title, amount })),
});

describe("offerForTitle", () => {
  test("finds the offer by its title or by the words of one of its tiers", () => {
    expect(offerForTitle("Buy 1, get 1 free", offers)?.id).toBe("g1");
    expect(offerForTitle("Buy 4, save 20%", offers)?.id).toBe("q1");
    expect(offerForTitle("Summer sale", offers)).toBeNull();
  });
});

describe("summarizeOrders", () => {
  test("counts orders that used an offer and ones that did not, with each average", () => {
    const result = summarizeOrders(
      [order("1", 100, ["Buy 2, save 10%", 10]), order("2", 80, ["Buy 1, get 1 free", 20]), order("3", 40), order("4", 60, ["SUMMER10", 6])],
      offers,
    );
    expect(result.orders).toBe(4);
    expect(result.ordersWithOffers).toBe(2);
    expect(result.revenueWithOffers).toBe(180);
    expect(result.discountGiven).toBe(30);
    expect(result.aovWith).toBe(90);
    expect(result.aovWithout).toBe(50);
    expect(result.liftPercent).toBe(80);
  });

  test("a discount code or another app's discount is not counted as an offer", () => {
    const result = summarizeOrders([order("1", 50, ["SUMMER10", 5], ["Free shipping", 4])], offers);
    expect(result.ordersWithOffers).toBe(0);
    expect(result.discountGiven).toBe(0);
  });

  test("BundleBee's own discount name counts even when no offer wording matches", () => {
    const result = summarizeOrders([order("1", 50, ["BundleBee offers", 5])], offers);
    expect(result.ordersWithOffers).toBe(1);
    expect(result.topOffers[0]).toMatchObject({ offerId: null, title: "Other BundleBee discounts", orders: 1, discount: 5 });
  });

  test("an order with two lines from one offer counts once for that offer, and adds up its discount", () => {
    const result = summarizeOrders([order("1", 100, ["Buy 2, save 10%", 4], ["Buy 2, save 10%", 6])], offers);
    expect(result.topOffers).toEqual([{ offerId: "q1", title: "Buy more", orders: 1, discount: 10 }]);
  });

  test("top offers are ranked by orders, then by discount given", () => {
    const result = summarizeOrders(
      [order("1", 10, ["Buy 1, get 1 free", 5]), order("2", 10, ["Buy 1, get 1 free", 5]), order("3", 10, ["Buy 2, save 10%", 50])],
      offers,
    );
    expect(result.topOffers.map((offer) => offer.offerId)).toEqual(["g1", "q1"]);
  });

  test("no orders, or no orders of one kind, gives empty numbers instead of nonsense", () => {
    expect(summarizeOrders([], offers)).toMatchObject({ orders: 0, ordersWithOffers: 0, aovWith: null, aovWithout: null, liftPercent: null, topOffers: [] });
    const onlyOffers = summarizeOrders([order("1", 50, ["Buy 2, save 10%", 5])], offers);
    expect(onlyOffers.aovWithout).toBeNull();
    expect(onlyOffers.liftPercent).toBeNull();
  });
});
