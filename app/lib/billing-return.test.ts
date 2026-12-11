import { describe, expect, test } from "vitest";
import { approvalReturnUrl } from "./billing-return";

describe("approvalReturnUrl", () => {
  test("sends the merchant back into the Shopify admin, where the app is embedded", () => {
    expect(approvalReturnUrl("cool-shop.myshopify.com", "abc123", "https://tunnel.example")).toBe(
      "https://admin.shopify.com/store/cool-shop/apps/abc123",
    );
  });

  test("falls back to the app's own address when the shop or key is missing or odd", () => {
    expect(approvalReturnUrl("evil.com", "abc123", "https://tunnel.example")).toBe("https://tunnel.example/app/plans");
    expect(approvalReturnUrl("cool-shop.myshopify.com", "", "https://tunnel.example")).toBe("https://tunnel.example/app/plans");
    expect(approvalReturnUrl("cool-shop.myshopify.com", "bad key/..", "https://tunnel.example")).toBe("https://tunnel.example/app/plans");
  });
});
