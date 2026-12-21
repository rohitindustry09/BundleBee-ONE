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
  return { started, open, gate, syncArgs: [] as unknown[][], planResult: { value: "pending" }, currencyResult: { value: "USD" }, rateResult: { value: 1 as number | null }, rateAsked: [] as string[], billingRead: vi.fn(), usageRead: vi.fn(), eventsRead: vi.fn() };
});

vi.mock("../app/shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: "a.myshopify.com" } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../app/db.server", () => ({
  default: { billingShop: { findUnique: mocks.billingRead }, billingUsage: { findUnique: mocks.usageRead }, billingEvent: { findMany: mocks.eventsRead } },
}));
vi.mock("../app/services/billing-status.server", () => ({
  DEV_STORES_FREE: false,
  syncBilling: (...args: unknown[]) => {
    mocks.syncArgs.push(args);
    return mocks.gate("plan", mocks.planResult.value);
  },
  shopCurrency: () => mocks.gate("currency", mocks.currencyResult.value),
}));
vi.mock("../app/services/exchange-rate.server", () => ({
  tryRateToUsd: async (code: string) => {
    mocks.rateAsked.push(code);
    return mocks.rateResult.value;
  },
}));
vi.mock("../app/services/offers.server", () => ({ getOffers: () => mocks.gate("offers", { v: 2, offers: [] }) }));

import { loader } from "../app/routes/app.plans";

const run = (url = "https://app.test/app/plans") => loader({ request: new Request(url), params: {}, context: {} } as never);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  mocks.started.length = 0;
  mocks.syncArgs.length = 0;
  mocks.planResult.value = "pending";
  mocks.currencyResult.value = "USD";
  mocks.rateResult.value = 1;
  mocks.rateAsked.length = 0;
  mocks.open.clear();
  mocks.billingRead.mockReset().mockResolvedValue({ status: "pending", plan: "free", periodStart: null });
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
    expect(data).toMatchObject({ currency: "USD", rate: 1 });
    expect(mocks.rateAsked).toEqual([]);
  });

  test("for a store that sells in rupees, hands the page the currency and today's rate", async () => {
    mocks.currencyResult.value = "inr";
    mocks.rateResult.value = 0.0108;
    const result = run();
    await settle();
    mocks.open.forEach((finish) => finish());
    expect(await result).toMatchObject({ currency: "INR", rate: 0.0108 });
    expect(mocks.rateAsked).toEqual(["INR"]);
  });

  test("still loads, with no rate, when the rate cannot be had", async () => {
    mocks.currencyResult.value = "INR";
    mocks.rateResult.value = null;
    const result = run();
    await settle();
    mocks.open.forEach((finish) => finish());
    expect(await result).toMatchObject({ currency: "INR", rate: null, status: "pending" });
  });

  test("reads the plan fresh only when the merchant has just come back from Shopify's plan page", async () => {
    for (const [url, fresh] of [["https://app.test/app/plans", false], ["https://app.test/app/plans?plan_handle=unlimited", true]] as const) {
      mocks.syncArgs.length = 0;
      const result = run(url);
      await settle();
      mocks.open.forEach((finish) => finish());
      await result;
      expect(mocks.syncArgs[0]?.[2]).toEqual({ fresh });
    }
  });

  test("tells the page which paid plan the store is on", async () => {
    mocks.planResult.value = "active";
    mocks.billingRead.mockResolvedValue({ status: "active", plan: "unlimited", periodStart: null });
    const result = run();
    await settle();
    mocks.open.forEach((finish) => finish());
    const data = await result;
    expect(data).toMatchObject({ status: "active", plan: "unlimited", free: null });
  });

  test("a store that is not on a paid plan is shown as free even if an old row says otherwise", async () => {
    mocks.billingRead.mockResolvedValue({ status: "pending", plan: "performance", periodStart: null });
    const result = run();
    await settle();
    mocks.open.forEach((finish) => finish());
    expect((await result).plan).toBe("free");
  });
});
