// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

const shop = vi.hoisted(() => ({ value: "cool-shop.myshopify.com" }));

vi.mock("../app/shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: shop.value } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../app/db.server", () => ({ default: {} }));
vi.mock("../app/services/billing-status.server", () => ({ DEV_STORES_FREE: false, syncBilling: async () => "pending", shopCurrency: async () => "USD" }));
vi.mock("../app/services/offers.server", () => ({ getOffers: async () => ({ v: 2, offers: [] }) }));

import { action } from "../app/routes/app.plans";

const send = (intent: string) => {
  const body = new FormData();
  body.set("intent", intent);
  return action({ request: new Request("https://app.test/app/plans", { method: "POST", body }), params: {}, context: {} } as never);
};

beforeEach(() => {
  shop.value = "cool-shop.myshopify.com";
});

describe("the Plans page action", () => {
  test("sends the merchant to Shopify's own plan page for this store", async () => {
    expect(await send("subscribe")).toEqual({ url: "https://admin.shopify.com/store/cool-shop/charges/bundlebee-deals/pricing_plans", error: "" });
  });

  test("the old in-app cancel is gone: cancelling happens on Shopify's page", async () => {
    expect(await send("cancel")).toEqual({ url: null, error: "" });
  });

  test("never builds a link for a shop that is not a myshopify.com store", async () => {
    shop.value = "evil.example.com";
    const result = (await send("subscribe")) as { url: string | null; error: string };
    expect(result.url).toBeNull();
    expect(result.error).not.toBe("");
  });
});
