import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PartnerSubscription } from "../lib/plan-from-subscription";

interface Row { shop: string; status: string; plan: string; periodStart: Date | null }

const state = vi.hoisted(() => ({
  row: null as Row | null,
  saved: [] as Row[],
  configured: true,
  subscription: null as unknown,
  fail: false,
  partnerDevelopment: false,
  reconciled: 0,
  forgotten: [] as string[],
}));

vi.mock("../db.server", () => ({
  default: {
    billingShop: {
      findUnique: async () => state.row,
      upsert: async ({ create, update }: { create: Row; update: Partial<Row> }) => {
        const next = { ...(state.row ?? create), ...update } as Row;
        state.row = next;
        state.saved.push(next);
        return next;
      },
    },
  },
}));
vi.mock("./admin.server", () => ({
  gql: async (_admin: unknown, query: string) => (query.includes("partnerDevelopment") ? { shop: { plan: { partnerDevelopment: state.partnerDevelopment } } } : { shop: { id: "gid://shopify/Shop/1" } }),
}));
vi.mock("./partner-api.server", () => ({
  partnerConfigured: () => state.configured,
  forgetSubscription: (gid: string) => state.forgotten.push(gid),
  fetchActiveSubscription: async () => {
    if (state.fail) throw new Error("Partner API request failed (status 429).");
    return state.subscription;
  },
}));
vi.mock("./offers-pause.server", () => ({
  reconcilePause: async () => {
    state.reconciled += 1;
    return false;
  },
}));

import { syncBilling } from "./billing-status.server";

const admin = {} as never;
const SHOP = "demo.myshopify.com";
const cycle = (start: string) => ({ startTime: start, endTime: "2027-01-30T00:00:00Z" });
const flat = (amount: string) => ({ handle: "p", price: { __typename: "FlatRatePrice", active: true, amount } });
const tiered = { handle: "bundle_fee", price: { __typename: "TieredPrice", active: true } };
const subscription = (items: unknown[], start = "2026-12-01T00:00:00Z"): PartnerSubscription => ({ currentBillingCycle: cycle(start), items: items as never });

beforeEach(() => {
  state.row = null;
  state.saved = [];
  state.configured = true;
  state.subscription = null;
  state.fail = false;
  state.partnerDevelopment = false;
  state.reconciled = 0;
  state.forgotten = [];
});

describe("syncBilling", () => {
  test("a store with no subscription is on the free plan, waiting for the 10 free orders to run out", async () => {
    expect(await syncBilling(admin, SHOP)).toBe("pending");
    expect(state.row).toMatchObject({ status: "pending", plan: "free", periodStart: null });
  });

  test("the pay-as-you-go plan is active and bills from the start of Shopify's cycle", async () => {
    state.subscription = subscription([tiered]);
    expect(await syncBilling(admin, SHOP)).toBe("active");
    expect(state.row).toMatchObject({ status: "active", plan: "performance", periodStart: new Date("2026-12-01T00:00:00Z") });
  });

  test("the flat plan is active and is not billed per order", async () => {
    state.subscription = subscription([flat("49.00")]);
    expect(await syncBilling(admin, SHOP)).toBe("active");
    expect(state.row).toMatchObject({ status: "active", plan: "unlimited" });
  });

  test("a free plan the merchant picked on Shopify's page counts as free", async () => {
    state.subscription = subscription([flat("0.00")]);
    expect(await syncBilling(admin, SHOP)).toBe("pending");
    expect(state.row).toMatchObject({ plan: "free", periodStart: null });
  });

  test("moving back to the free plan clears the billing cycle", async () => {
    state.row = { shop: SHOP, status: "active", plan: "performance", periodStart: new Date("2026-12-01T00:00:00Z") };
    state.subscription = null;
    await syncBilling(admin, SHOP);
    expect(state.row).toMatchObject({ status: "pending", plan: "free", periodStart: null });
  });

  test("keeps the saved cycle date when the next cycle lines up, so one cycle keeps one period key", async () => {
    state.row = { shop: SHOP, status: "active", plan: "performance", periodStart: new Date("2026-12-01T00:00:00Z") };
    state.subscription = subscription([tiered], "2026-12-31T00:00:00Z");
    await syncBilling(admin, SHOP);
    expect(state.row?.periodStart).toEqual(new Date("2026-12-01T00:00:00Z"));
  });

  test("a failed Partner API call changes nothing, so a paying store is never dropped to free", async () => {
    state.row = { shop: SHOP, status: "active", plan: "performance", periodStart: new Date("2026-12-01T00:00:00Z") };
    state.fail = true;
    await expect(syncBilling(admin, SHOP)).rejects.toThrow("429");
    expect(state.saved).toHaveLength(0);
    expect(state.row.plan).toBe("performance");
  });

  test("without the Partner API settings every store is read as free, and the app still works", async () => {
    state.configured = false;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await syncBilling(admin, SHOP)).toBe("pending");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  test("forgets what was kept for the store first when asked for a fresh read, as after a plan is approved", async () => {
    await syncBilling(admin, SHOP);
    expect(state.forgotten).toEqual([]);
    await syncBilling(admin, SHOP, { fresh: true });
    expect(state.forgotten).toEqual(["gid://shopify/Shop/1"]);
  });

  test("makes the offers match the plan after every read", async () => {
    await syncBilling(admin, SHOP);
    expect(state.reconciled).toBe(1);
  });
});
