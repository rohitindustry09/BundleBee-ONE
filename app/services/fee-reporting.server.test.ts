import { beforeEach, describe, expect, test, vi } from "vitest";

const sent = vi.hoisted(() => ({ events: [] as { shop_id: string; idempotency_key: string; attributes: { value: number } }[], fail: false }));

vi.mock("./app-events.server", () => ({
  sendBillingEvent: async (event: (typeof sent.events)[number]) => {
    if (sent.fail) throw new Error("Shopify refused the billing event (status 500).");
    sent.events.push(event);
    return event.idempotency_key;
  },
}));
vi.mock("./shop-id.server", () => ({ shopGid: async () => "gid://shopify/Shop/1" }));

import { reportCredit, reportFee } from "./fee-reporting.server";

const admin = {} as never;
const ORDER = "gid://shopify/Order/9";

beforeEach(() => {
  sent.events = [];
  sent.fail = false;
});

describe("reportFee", () => {
  test("sends the fee in cents for the shop, and returns the event's key", async () => {
    const key = await reportFee(admin)("demo.myshopify.com", ORDER, 237);
    expect(sent.events).toHaveLength(1);
    expect(sent.events[0]).toMatchObject({ shop_id: "gid://shopify/Shop/1", attributes: { value: 237 } });
    expect(key).toBe(sent.events[0]?.idempotency_key);
  });

  test("the same order gives the same key each time, so Shopify counts it once", async () => {
    await reportFee(admin)("demo.myshopify.com", ORDER, 237);
    await reportFee(admin)("demo.myshopify.com", ORDER, 237);
    expect(sent.events[0]?.idempotency_key).toBe(sent.events[1]?.idempotency_key);
  });

  test("sends nothing for a free order", async () => {
    expect(await reportFee(admin)("demo.myshopify.com", ORDER, 0)).toBe("");
    expect(sent.events).toHaveLength(0);
  });

  test("lets a refusal through, so the webhook is retried", async () => {
    sent.fail = true;
    await expect(reportFee(admin)("demo.myshopify.com", ORDER, 237)).rejects.toThrow("500");
  });
});

describe("reportCredit", () => {
  test("sends the credited fee as a negative amount", async () => {
    await reportCredit(admin)("demo.myshopify.com", ORDER, 150, 0);
    expect(sent.events[0]).toMatchObject({ shop_id: "gid://shopify/Shop/1", attributes: { value: -150 } });
  });

  test("a second credit on the same order has its own key", async () => {
    await reportCredit(admin)("demo.myshopify.com", ORDER, 100, 0);
    await reportCredit(admin)("demo.myshopify.com", ORDER, 50, 100);
    expect(sent.events[0]?.idempotency_key).not.toBe(sent.events[1]?.idempotency_key);
  });

  test("sends nothing when there is nothing to credit", async () => {
    expect(await reportCredit(admin)("demo.myshopify.com", ORDER, 0, 0)).toBe("");
    expect(sent.events).toHaveLength(0);
  });
});
