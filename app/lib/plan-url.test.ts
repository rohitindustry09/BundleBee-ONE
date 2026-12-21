import { describe, expect, test } from "vitest";
import { APP_HANDLE, planSelectionUrl } from "./plan-url";

describe("planSelectionUrl", () => {
  test("is Shopify's hosted plan page for this app in the store's admin", () => {
    expect(planSelectionUrl("cool-shop.myshopify.com")).toBe("https://admin.shopify.com/store/cool-shop/charges/bundlebee-deals/pricing_plans");
  });

  test("uses the handle in shopify.app.toml", () => {
    expect(APP_HANDLE).toBe("bundlebee-deals");
  });

  test("accepts the store domain in any letter case", () => {
    expect(planSelectionUrl("Cool-Shop.myshopify.com")).toBe("https://admin.shopify.com/store/cool-shop/charges/bundlebee-deals/pricing_plans");
  });

  test("returns null for anything that is not a myshopify.com store, so the link can never point elsewhere", () => {
    expect(planSelectionUrl("evil.com")).toBeNull();
    expect(planSelectionUrl("cool-shop.myshopify.com.evil.com")).toBeNull();
    expect(planSelectionUrl("../x.myshopify.com")).toBeNull();
    expect(planSelectionUrl("")).toBeNull();
  });
});
