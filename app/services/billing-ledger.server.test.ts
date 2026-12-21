import { beforeEach, describe, expect, test, vi } from "vitest";

interface Event { id: number; shop: string; orderId: string; feeCents: number; bundleCents: number; creditedCents: number; lines: string; [k: string]: unknown }
interface Usage { shop: string; periodKey: string; salesCents: number; feeCents: number; orders: number; freeOrdersUsed: number; capHit: boolean }

const store = vi.hoisted(() => ({
  shopRow: null as null | { status: string; plan: string; periodStart: Date | null },
  events: [] as Event[],
  usage: [] as Usage[],
}));

vi.mock("../db.server", () => {
  const key = (shop: string, other: string) => `${shop}|${other}`;
  const db = {
    billingShop: { findUnique: async () => store.shopRow },
    billingEvent: {
      findUnique: async ({ where }: { where: { shop_orderId: { shop: string; orderId: string } } }) =>
        store.events.find((e) => key(e.shop, e.orderId) === key(where.shop_orderId.shop, where.shop_orderId.orderId)) ?? null,
      create: async ({ data }: { data: Omit<Event, "id" | "creditedCents"> }) => {
        const event = { id: store.events.length + 1, creditedCents: 0, ...data } as Event;
        store.events.push(event);
        return event;
      },
      update: async ({ where, data }: { where: { id: number }; data: { creditedCents: { increment: number } } }) => {
        const event = store.events.find((e) => e.id === where.id)!;
        event.creditedCents += data.creditedCents.increment;
        return event;
      },
    },
    billingUsage: {
      findUnique: async ({ where }: { where: { shop_periodKey: { shop: string; periodKey: string } } }) =>
        store.usage.find((u) => u.shop === where.shop_periodKey.shop && u.periodKey === where.shop_periodKey.periodKey) ?? null,
      upsert: async ({ where, create, update }: { where: { shop_periodKey: { shop: string; periodKey: string } }; create: Usage; update: Partial<Usage> & { freeOrdersUsed: { increment: number } } }) => {
        const row = store.usage.find((u) => u.shop === where.shop_periodKey.shop && u.periodKey === where.shop_periodKey.periodKey);
        if (!row) { store.usage.push({ ...create }); return create; }
        Object.assign(row, { salesCents: update.salesCents, feeCents: update.feeCents, orders: update.orders });
        row.freeOrdersUsed += update.freeOrdersUsed.increment;
        if (update.capHit) row.capHit = true;
        return row;
      },
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  };
  return { default: db };
});

import { retentionCutoff, RETENTION_MONTHS, recordOrder, recordRefund } from "./billing-ledger.server";
import type { ChargeFn, CreditFn } from "./billing-ledger.server";

const SHOP = "demo.myshopify.com";
const NOW = new Date("2026-12-09T10:00:00Z");
const order = (id: number, price: string, quantity = 1) => ({
  admin_graphql_api_id: `gid://shopify/Order/${id}`,
  currency: "USD",
  discount_applications: [{ title: "BundleBee offers" }],
  line_items: [{ id: id * 10, price, quantity, discount_allocations: [{ amount: "0.00", discount_application_index: 0 }] }],
});
const charge = vi.fn<ChargeFn>(async () => "fee_key_1");
const active = { status: "active", plan: "performance", periodStart: new Date("2026-12-01T00:00:00Z") };

beforeEach(() => {
  store.shopRow = active;
  store.events = [];
  store.usage = [];
  charge.mockClear();
});

describe("recordOrder", () => {
  test("the first ten orders are free and not charged", async () => {
    for (let i = 1; i <= 10; i += 1) {
      const result = await recordOrder(SHOP, order(i, "100.00"), charge, NOW);
      expect(result).toMatchObject({ kind: "recorded", feeCents: 0, free: true });
    }
    expect(charge).not.toHaveBeenCalled();
    expect(store.usage[0]).toMatchObject({ orders: 10, freeOrdersUsed: 10, salesCents: 100_000 });
  });

  test("the eleventh order is charged 1%, for the order it came from", async () => {
    for (let i = 1; i <= 10; i += 1) await recordOrder(SHOP, order(i, "100.00"), charge, NOW);
    const result = await recordOrder(SHOP, order(11, "200.00"), charge, NOW);
    expect(result).toMatchObject({ kind: "recorded", feeCents: 200, free: false });
    expect(charge).toHaveBeenCalledWith(SHOP, "gid://shopify/Order/11", 200);
    expect(store.events.at(-1)?.usageRecordId).toBe("fee_key_1");
  });

  test("the same order twice is counted and charged once", async () => {
    store.usage.push({ shop: SHOP, periodKey: "2026-12-01+0", salesCents: 0, feeCents: 0, orders: 10, freeOrdersUsed: 10, capHit: false });
    await recordOrder(SHOP, order(5, "100.00"), charge, NOW);
    expect(await recordOrder(SHOP, order(5, "100.00"), charge, NOW)).toEqual({ kind: "skipped", reason: "duplicate" });
    expect(charge).toHaveBeenCalledTimes(1);
    expect(store.events).toHaveLength(1);
  });

  test("a development store is never charged and its orders do not use up free ones", async () => {
    store.shopRow = { status: "dev_free", plan: "free", periodStart: null };
    for (let i = 1; i <= 15; i += 1) await recordOrder(SHOP, order(i, "100.00"), charge, NOW);
    expect(charge).not.toHaveBeenCalled();
    expect(store.usage[0]).toMatchObject({ orders: 0, freeOrdersUsed: 0, salesCents: 150_000 });
  });

  test("never counts or charges a test order, and keeps no record of it", async () => {
    store.shopRow = { status: "active", plan: "performance", periodStart: null };
    expect(await recordOrder(SHOP, { ...order(1, "100.00"), test: true }, charge, NOW)).toEqual({ kind: "skipped", reason: "test-order" });
    expect(charge).not.toHaveBeenCalled();
    expect(store.events).toHaveLength(0);
    expect(store.usage).toHaveLength(0);
  });

  test("skips other currencies and orders without an id, and keeps only the total of an order with no bundle items", async () => {
    expect(await recordOrder(SHOP, { ...order(1, "10.00"), currency: "INR" }, charge, NOW)).toEqual({ kind: "skipped", reason: "not-usd" });
    expect(await recordOrder(SHOP, { currency: "USD", total_price: "5.00", line_items: [{ price: "5.00", quantity: 1 }], admin_graphql_api_id: "gid://shopify/Order/9" }, charge, NOW)).toMatchObject({ kind: "recorded", bundleCents: 0, feeCents: 0 });
    // MySQL text columns have no default, so the plain-order row must carry both, as empty JSON.
    expect(store.events.at(-1)).toMatchObject({ orderId: "gid://shopify/Order/9", bundleCents: 0, orderCents: 500, byOffer: "{}", lines: "{}" });
    expect(store.usage).toHaveLength(0);
    expect(await recordOrder(SHOP, { currency: "USD" }, charge, NOW)).toEqual({ kind: "skipped", reason: "no-order-id" });
  });

  test("a failed charge saves nothing, so Shopify's retry charges once", async () => {
    store.usage.push({ shop: SHOP, periodKey: "2026-12-01+0", salesCents: 0, feeCents: 0, orders: 10, freeOrdersUsed: 10, capHit: false });
    charge.mockRejectedValueOnce(new Error("boom"));
    await expect(recordOrder(SHOP, order(7, "100.00"), charge, NOW)).rejects.toThrow("boom");
    expect(store.events).toHaveLength(0);
    await recordOrder(SHOP, order(7, "100.00"), charge, NOW);
    expect(store.events).toHaveLength(1);
  });
});

describe("recordRefund", () => {
  const credit = vi.fn<CreditFn>(async () => "credit_key_1");

  beforeEach(() => credit.mockClear());

  async function chargedOrder() {
    store.usage.push({ shop: SHOP, periodKey: "2026-12-01+0", salesCents: 0, feeCents: 0, orders: 10, freeOrdersUsed: 10, capHit: false });
    await recordOrder(SHOP, order(3, "400.00"), charge, NOW); // fee $4.00
  }

  test("credits the matching share of the fee, once", async () => {
    await chargedOrder();
    const refund = { order_id: 3, refund_line_items: [{ line_item_id: 30, subtotal: "100.00" }] };
    expect(await recordRefund(SHOP, refund, credit)).toBe(100);
    expect(await recordRefund(SHOP, refund, credit)).toBe(0);
    expect(credit).toHaveBeenCalledTimes(1);
    expect(credit).toHaveBeenCalledWith(SHOP, "gid://shopify/Order/3", 100, 0);
  });

  test("a second partial refund is told how much was already credited, so it gets its own event", async () => {
    await chargedOrder();
    await recordRefund(SHOP, { order_id: 3, refund_line_items: [{ line_item_id: 30, subtotal: "100.00" }] }, credit);
    await recordRefund(SHOP, { order_id: 3, refund_line_items: [{ line_item_id: 30, subtotal: "200.00" }] }, credit);
    expect(credit).toHaveBeenLastCalledWith(SHOP, "gid://shopify/Order/3", 100, 100);
  });

  test("nothing is credited, and nothing recorded as credited, when Shopify refuses the credit", async () => {
    await chargedOrder();
    credit.mockRejectedValueOnce(new Error("refused"));
    await expect(recordRefund(SHOP, { order_id: 3, refund_line_items: [{ line_item_id: 30, subtotal: "100.00" }] }, credit)).rejects.toThrow("refused");
    expect(store.events[0]?.creditedCents).toBe(0);
  });

  test("a cancelled order is credited in full", async () => {
    await chargedOrder();
    expect(await recordRefund(SHOP, {}, credit, { orderGid: "gid://shopify/Order/3", full: true })).toBe(400);
  });

  test("a refund of an order with no fee, or an unknown order, credits nothing", async () => {
    expect(await recordRefund(SHOP, { order_id: 99 }, credit)).toBe(0);
    expect(credit).not.toHaveBeenCalled();
  });
});

describe("recordOrder on the unlimited plan (a flat monthly charge)", () => {
  beforeEach(() => {
    store.shopRow = { status: "active", plan: "unlimited", periodStart: new Date("2026-12-01T00:00:00Z") };
  });

  test("counts every bundle order and never charges a fee, however many there are", async () => {
    for (let i = 1; i <= 15; i += 1) {
      expect(await recordOrder(SHOP, order(i, "100.00"), charge, NOW)).toMatchObject({ kind: "recorded", feeCents: 0, free: false });
    }
    expect(charge).not.toHaveBeenCalled();
    expect(store.usage[0]).toMatchObject({ periodKey: "2026-12-01+0", orders: 15, feeCents: 0, salesCents: 150_000, freeOrdersUsed: 0 });
  });
});

describe("recordOrder when the plan row says active but the plan is not a paid one", () => {
  test("is never charged: only the performance plan is billed per order", async () => {
    store.shopRow = { status: "active", plan: "free", periodStart: null };
    for (let i = 1; i <= 12; i += 1) await recordOrder(SHOP, order(i, "100.00"), charge, NOW);
    expect(charge).not.toHaveBeenCalled();
  });
});

describe("retention", () => {
  test("keeps records for 24 months", () => {
    expect(RETENTION_MONTHS).toBe(24);
    expect(retentionCutoff(new Date("2026-12-09T10:00:00Z")).toISOString().slice(0, 10)).toBe("2024-12-09");
  });
});

describe("recordOrder with the offer's own discount text", () => {
  // The discount on a real order is titled with the offer's text ("BUY 4, SAVE 20%"), never "BundleBee".
  const fourPack = {
    admin_graphql_api_id: "gid://shopify/Order/900",
    currency: "USD",
    discount_applications: [{ title: "BUY 4, SAVE 20%", type: "automatic" }],
    line_items: [{ id: 9000, price: "100.00", quantity: 4, discount_allocations: [{ amount: "80.00", discount_application_index: 0 }] }],
  };

  test("counts the order as a bundle order, split by offer, when the shop's offer has that text", async () => {
    const result = await recordOrder(SHOP, fourPack, charge, NOW, { "buy 4, save 20%": "q1" });
    expect(result).toMatchObject({ kind: "recorded", bundleCents: 32_000 });
    expect(JSON.parse(String(store.events.at(-1)?.byOffer ?? "{}"))).toEqual({ q1: 32_000 });
  });

  test("records it as a plain order, with no fee, when the text is not one of the shop's", async () => {
    const result = await recordOrder(SHOP, fourPack, charge, NOW, {});
    expect(result).toEqual({ kind: "recorded", feeCents: 0, bundleCents: 0, free: false });
    expect(charge).not.toHaveBeenCalled();
  });
});

describe("recordOrder on the free plan (no approved subscription)", () => {
  beforeEach(() => {
    store.shopRow = { status: "pending", plan: "free", periodStart: null };
  });

  test("uses up the 10 free orders of the calendar month and never charges", async () => {
    for (let i = 1; i <= 12; i += 1) {
      expect(await recordOrder(SHOP, order(i, "100.00"), charge, NOW)).toMatchObject({ kind: "recorded", feeCents: 0, free: true });
    }
    expect(charge).not.toHaveBeenCalled();
    expect(store.usage).toHaveLength(1);
    expect(store.usage[0]).toMatchObject({ periodKey: "2026-12", orders: 12, freeOrdersUsed: 12, feeCents: 0, salesCents: 120_000 });
  });

  test("a new month starts again at none used", async () => {
    await recordOrder(SHOP, order(1, "100.00"), charge, NOW);
    await recordOrder(SHOP, order(2, "100.00"), charge, new Date("2027-01-02T10:00:00Z"));
    expect(store.usage.map((row) => [row.periodKey, row.orders])).toEqual([["2026-12", 1], ["2027-01", 1]]);
  });

  test("a store the app has not seen yet is on the free plan too", async () => {
    store.shopRow = null;
    await recordOrder(SHOP, order(1, "100.00"), charge, NOW);
    expect(store.usage[0]).toMatchObject({ orders: 1, freeOrdersUsed: 1 });
  });
});
