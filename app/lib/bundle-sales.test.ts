import { describe, expect, test } from "vitest";
import { bundleSales, isUsd } from "./bundle-sales";

const apps = [{ title: "BundleBee offers" }, { title: "SUMMER10" }];

describe("bundleSales", () => {
  test("counts what was paid for lines the BundleBee discount reduced", () => {
    const sales = bundleSales({
      discount_applications: apps,
      line_items: [
        { price: "50.00", quantity: 2, discount_allocations: [{ amount: "20.00", discount_application_index: 0 }] },
        { price: "30.00", quantity: 1 },
      ],
    });
    expect(sales.cents).toBe(8000);
    expect(sales.byOffer).toEqual({ other: 8000 });
    expect(sales.byLine).toEqual({});
  });

  test("records what was paid per line id", () => {
    const sales = bundleSales({
      discount_applications: apps,
      line_items: [{ id: 77, price: "10.00", quantity: 2, discount_allocations: [{ amount: "4.00", discount_application_index: 0 }] }],
    });
    expect(sales.byLine).toEqual({ "77": 1600 });
  });

  test("ignores a discount that is not BundleBee's", () => {
    expect(
      bundleSales({
        discount_applications: apps,
        line_items: [{ price: "40.00", quantity: 1, discount_allocations: [{ amount: "4.00", discount_application_index: 1 }] }],
      }).cents,
    ).toBe(0);
  });

  test("counts an offer's own line and splits by offer", () => {
    const sales = bundleSales({
      discount_applications: apps,
      line_items: [
        { price: "10.00", quantity: 1, properties: [{ name: "_bb", value: "offer-a" }] },
        { price: "25.00", quantity: 2, properties: [{ name: "_bb", value: "offer-b" }], discount_allocations: [{ amount: "5.00", discount_application_index: 0 }] },
      ],
    });
    expect(sales.cents).toBe(1000 + 4500);
    expect(sales.byOffer).toEqual({ "offer-a": 1000, "offer-b": 4500 });
  });

  test("prefers shop-currency amounts when both are present", () => {
    const sales = bundleSales({
      discount_applications: apps,
      line_items: [{ price: "999", price_set: { shop_money: { amount: "20.00" } }, quantity: 1, properties: [{ name: "_bb", value: "o" }] }],
    });
    expect(sales.cents).toBe(2000);
  });

  test("a fully free gift adds nothing", () => {
    expect(
      bundleSales({
        discount_applications: apps,
        line_items: [{ price: "15.00", quantity: 1, properties: [{ name: "_bb", value: "g" }], discount_allocations: [{ amount: "15.00", discount_application_index: 0 }] }],
      }).cents,
    ).toBe(0);
  });

  test("an order with nothing from BundleBee is worth 0", () => {
    expect(bundleSales({ line_items: [{ price: "10.00", quantity: 3 }] }).cents).toBe(0);
    expect(bundleSales({}).cents).toBe(0);
  });
});

describe("isUsd", () => {
  test("treats a missing currency as USD and others as not", () => {
    expect(isUsd({})).toBe(true);
    expect(isUsd({ currency: "usd" })).toBe(true);
    expect(isUsd({ currency: "INR" })).toBe(false);
  });
});

describe("an order's discount named by the offer's own text", () => {
  // As Shopify sends it for a 4 pack at 20% off: the discount is titled with the offer's text, not "BundleBee".
  const fourPack = {
    discount_applications: [{ title: "BUY 4, SAVE 20%", type: "automatic" }],
    line_items: [{ id: 1, price: "799.00", quantity: 4, discount_allocations: [{ amount: "639.20", discount_application_index: 0 }] }],
  };
  const known = { "buy 4, save 20%": "o1" };

  test("is counted and attributed to its offer when the title is one of the shop's offer texts", () => {
    const sales = bundleSales(fourPack, known);
    expect(sales.cents).toBe(255_680);
    expect(sales.byOffer).toEqual({ o1: 255_680 });
    expect(sales.byLine).toEqual({ "1": 255_680 });
  });

  test("is not counted when the shop has no such offer text, so another app's discount is never billed", () => {
    expect(bundleSales(fourPack).cents).toBe(0);
    expect(bundleSales(fourPack, { "buy 2, save 10%": "o2" }).cents).toBe(0);
  });

  test("a title that is only close to an offer text does not match", () => {
    const order = { ...fourPack, discount_applications: [{ title: "BUY 4, SAVE 20% EXTRA" }] };
    expect(bundleSales(order, known).cents).toBe(0);
  });

  test("matching ignores case and surrounding spaces", () => {
    const order = { ...fourPack, discount_applications: [{ title: "  Buy 4, Save 20%  " }] };
    expect(bundleSales(order, known).cents).toBe(255_680);
  });

  test("a title that is a built-in object key is not mistaken for an offer", () => {
    for (const title of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(bundleSales({ ...fourPack, discount_applications: [{ title }] }, known).cents).toBe(0);
    }
  });

  test("a line with two of BundleBee's discounts goes to the offer with the bigger saving", () => {
    const order = {
      discount_applications: [{ title: "Pair" }, { title: "Buy 4, save 20%" }],
      line_items: [
        {
          price: "100.00",
          quantity: 4,
          discount_allocations: [
            { amount: "10.00", discount_application_index: 0 },
            { amount: "60.00", discount_application_index: 1 },
          ],
        },
      ],
    };
    const sales = bundleSales(order, { pair: "b1", "buy 4, save 20%": "q1" });
    expect(sales.cents).toBe(33_000);
    expect(sales.byOffer).toEqual({ q1: 33_000 });
  });

  test("a discount named BundleBee still counts, under 'other', with no offers known", () => {
    const order = { ...fourPack, discount_applications: [{ title: "BundleBee offers" }] };
    expect(bundleSales(order).byOffer).toEqual({ other: 255_680 });
  });

  test("an offer's own _bb tag still decides which offer a line belongs to", () => {
    const order = {
      ...fourPack,
      line_items: [{ ...fourPack.line_items[0]!, properties: [{ name: "_bb", value: "q9" }] }],
    };
    expect(bundleSales(order, known).byOffer).toEqual({ q9: 255_680 });
  });
});
