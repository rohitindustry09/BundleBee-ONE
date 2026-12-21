import { describe, expect, test } from "vitest";
import { BUNDLE_FEE_METER, feeEvent, reversalEvent } from "./billing-events";

const at = new Date("2026-12-21T10:00:00Z");
const shopGid = "gid://shopify/Shop/123";
const orderId = "gid://shopify/Order/456";

describe("feeEvent", () => {
  test("reports the fee in cents against the fee meter", () => {
    const event = feeEvent({ shopGid, orderId, cents: 237, at });
    expect(event).toMatchObject({
      shop_id: shopGid,
      event_handle: BUNDLE_FEE_METER,
      timestamp: "2026-12-21T10:00:00.000Z",
      attributes: { value: 237 },
    });
  });

  test("sends nothing for a free order", () => {
    expect(feeEvent({ shopGid, orderId, cents: 0, at })).toBeNull();
    expect(feeEvent({ shopGid, orderId, cents: -5, at })).toBeNull();
  });

  test("the key is the same for the same order, so a retried webhook is never charged twice", () => {
    const first = feeEvent({ shopGid, orderId, cents: 237, at });
    const retry = feeEvent({ shopGid, orderId, cents: 237, at: new Date("2026-12-21T10:05:00Z") });
    expect(retry?.idempotency_key).toBe(first?.idempotency_key);
  });

  test("the key differs between orders and between shops", () => {
    const base = feeEvent({ shopGid, orderId, cents: 100, at });
    expect(feeEvent({ shopGid, orderId: "gid://shopify/Order/457", cents: 100, at })?.idempotency_key).not.toBe(base?.idempotency_key);
    expect(feeEvent({ shopGid: "gid://shopify/Shop/124", orderId, cents: 100, at })?.idempotency_key).not.toBe(base?.idempotency_key);
  });

  test("the key stays within Shopify's 64 characters even for very long ids", () => {
    const long = feeEvent({ shopGid, orderId: `gid://shopify/Order/${"9".repeat(200)}`, cents: 100, at });
    expect(long?.idempotency_key.length).toBeLessThanOrEqual(64);
  });

  test("the handle only uses characters Shopify allows", () => {
    expect(BUNDLE_FEE_METER).toMatch(/^[A-Za-z0-9_.\-/]{1,128}$/);
  });
});

describe("reversalEvent", () => {
  test("reports a negative value to take the credited fee back off the meter", () => {
    const event = reversalEvent({ shopGid, orderId, cents: 150, creditedBefore: 0, at });
    expect(event).toMatchObject({ event_handle: BUNDLE_FEE_METER, attributes: { value: -150 } });
  });

  test("sends nothing when there is nothing to credit", () => {
    expect(reversalEvent({ shopGid, orderId, cents: 0, creditedBefore: 0, at })).toBeNull();
  });

  test("two credits on one order get different keys, one credit retried keeps its key", () => {
    const first = reversalEvent({ shopGid, orderId, cents: 100, creditedBefore: 0, at });
    const second = reversalEvent({ shopGid, orderId, cents: 50, creditedBefore: 100, at });
    const retry = reversalEvent({ shopGid, orderId, cents: 100, creditedBefore: 0, at: new Date("2026-12-21T11:00:00Z") });
    expect(second?.idempotency_key).not.toBe(first?.idempotency_key);
    expect(retry?.idempotency_key).toBe(first?.idempotency_key);
  });

  test("a credit never shares a key with the fee it reverses", () => {
    const fee = feeEvent({ shopGid, orderId, cents: 100, at });
    const credit = reversalEvent({ shopGid, orderId, cents: 100, creditedBefore: 0, at });
    expect(credit?.idempotency_key).not.toBe(fee?.idempotency_key);
    expect(credit?.idempotency_key.length).toBeLessThanOrEqual(64);
  });
});
