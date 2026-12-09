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
