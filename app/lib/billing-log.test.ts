import { describe, expect, test } from "vitest";
import { billingLogRows, logTotals, orderRef } from "./billing-log";

const event = (over: Partial<Parameters<typeof billingLogRows>[0][number]> = {}) => ({
  orderId: "gid://shopify/Order/1001",
  createdAt: new Date("2026-12-05T10:00:00Z"),
  bundleCents: 10_000,
  feeCents: 100,
  creditedCents: 0,
  free: false,
  ...over,
});

describe("orderRef", () => {
  test("keeps the last part of the id", () => {
    expect(orderRef("gid://shopify/Order/1001")).toBe("1001");
    expect(orderRef("1001")).toBe("1001");
  });
});

describe("billingLogRows", () => {
  test("leaves out orders with no bundle items", () => {
    expect(billingLogRows([event({ bundleCents: 0, feeCents: 0 })])).toEqual([]);
  });

  test("lists the newest order first", () => {
    const rows = billingLogRows([event({ orderId: "a/1" }), event({ orderId: "a/2", createdAt: new Date("2026-12-08T10:00:00Z") })]);
    expect(rows.map((row) => row.orderRef)).toEqual(["2", "1"]);
  });

  test("shows the credit for a refund and the fee left after it", () => {
    const [row] = billingLogRows([event({ creditedCents: 40 })]);
    expect(row).toMatchObject({ feeCents: 100, creditCents: 40, netFeeCents: 60 });
  });

  test("never credits more than the fee", () => {
    const [row] = billingLogRows([event({ creditedCents: 500 })]);
    expect(row).toMatchObject({ creditCents: 100, netFeeCents: 0 });
  });

  test("a free order has no fee", () => {
    const [row] = billingLogRows([event({ feeCents: 0, free: true })]);
    expect(row).toMatchObject({ free: true, netFeeCents: 0 });
  });
});

describe("logTotals", () => {
  test("adds up the rows", () => {
    const rows = billingLogRows([event({ creditedCents: 40 }), event({ orderId: "a/2", bundleCents: 5_000, feeCents: 50 })]);
    expect(logTotals(rows)).toEqual({ bundleCents: 15_000, feeCents: 150, creditCents: 40, netFeeCents: 110 });
  });

  test("is zero with no rows", () => {
    expect(logTotals([])).toEqual({ bundleCents: 0, feeCents: 0, creditCents: 0, netFeeCents: 0 });
  });
});

describe("an order in another currency", () => {
  test("carries the currency and the rate it was billed at, so its own amount can be shown", () => {
    const [row] = billingLogRows([event({ currency: "INR", rateToUsd: 0.0108 })]);
    expect(row).toMatchObject({ currency: "INR", rate: 0.0108, bundleCents: 10_000 });
  });

  test("an order saved before currencies were kept is a dollar order", () => {
    const [row] = billingLogRows([event()]);
    expect(row).toMatchObject({ currency: "USD", rate: 1 });
  });

  test("a rate that cannot be used counts as dollars, so no amount is ever shown at a wrong rate", () => {
    const [row] = billingLogRows([event({ currency: "INR", rateToUsd: 0 })]);
    expect(row).toMatchObject({ currency: "USD", rate: 1 });
  });
});
