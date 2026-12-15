// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

/** The Plans page needs the plan, the store's currency and the offers from Shopify: none of them needs another. */
const mocks = vi.hoisted(() => {
  const started: string[] = [];
  const open = new Map<string, () => void>();
  const gate = <T>(name: string, value: T) => {
    started.push(name);
    return new Promise<T>((resolve) => open.set(name, () => resolve(value)));
  };
  return { started, open, gate, billingRead: vi.fn(), usageRead: vi.fn(), eventsRead: vi.fn() };
});

vi.mock("../app/shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: "a.myshopify.com" } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../app/db.server", () => ({
  default: { billingShop: { findUnique: mocks.billingRead }, billingUsage: { findUnique: mocks.usageRead }, billingEvent: { findMany: mocks.eventsRead } },
}));
vi.mock("../app/services/billing-status.server", () => ({
  DEV_STORES_FREE: false,
  isTestBilling: () => true,
  syncBilling: () => mocks.gate("plan", "pending"),
  shopCurrency: () => mocks.gate("currency", "USD"),
}));
vi.mock("../app/services/billing-shopify.server", () => ({ cancelSubscription: async () => undefined, createSubscription: async () => "", getActiveSubscription: async () => null }));
vi.mock("../app/services/offers.server", () => ({ getOffers: () => mocks.gate("offers", { v: 2, offers: [] }) }));

import { loader } from "../app/routes/app.plans";

const run = () => loader({ request: new Request("https://app.test/app/plans"), params: {}, context: {} } as never);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  mocks.started.length = 0;
  mocks.open.clear();
  mocks.billingRead.mockReset().mockResolvedValue({ status: "pending", periodStart: null });
  mocks.usageRead.mockReset().mockResolvedValue({ orders: 2 });
  mocks.eventsRead.mockReset().mockResolvedValue([]);
});

describe("the Plans page loader", () => {
  test("asks Shopify for the plan, the currency and the offers at the same time", async () => {
    const result = run();
    await settle();
    expect(mocks.started.sort()).toEqual(["currency", "offers", "plan"]);
    mocks.open.forEach((finish) => finish());
    await result;
  });

  test("reads the saved plan once, after the sync, and shows the free plan's count", async () => {
    const result = run();
    await settle();
    expect(mocks.billingRead).not.toHaveBeenCalled();
    mocks.open.forEach((finish) => finish());
    const data = await result;
    expect(mocks.billingRead).toHaveBeenCalledTimes(1);
    expect(data.status).toBe("pending");
    expect(data.free).not.toBeNull();
    expect(data.otherCurrency).toBeNull();
  });
});
