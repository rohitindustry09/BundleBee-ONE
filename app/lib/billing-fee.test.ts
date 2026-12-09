import { describe, expect, test } from "vitest";
import { addOrder, estimateMonth, feeForOrder, formatUsd, toCents } from "./billing-fee";
import type { PeriodState } from "./billing-fee";

const fresh: PeriodState = { salesCents: 0, feeCents: 0, orders: 0 };
const afterFree: PeriodState = { salesCents: 0, feeCents: 0, orders: 10 };

describe("the sheet's example bills", () => {
  test.each([
    [500, 500, 500],
    [1_000, 1_000, 1_000],
    [2_000, 2_000, 2_000],
    [3_000, 2_500, 2_500],
    [5_000, 3_500, 3_500],
    [7_000, 4_500, 4_500],
    [10_000, 6_000, 4_900],
    [30_000, 16_000, 4_900],
  ])("$%i of sales", (dollars, beforeCap, final) => {
    expect(estimateMonth(dollars * 100)).toEqual({ beforeCap, final });
  });
});

describe("feeForOrder", () => {
  test("the first ten orders are free", () => {
    let state = fresh;
    for (let i = 0; i < 10; i += 1) {
      const fee = feeForOrder(state, 10_000);
      expect(fee).toEqual({ feeCents: 0, free: true, capped: false });
      state = addOrder(state, 10_000, fee);
    }
    expect(feeForOrder(state, 10_000).free).toBe(false);
  });

  test("an order is charged 1% of its bundle value", () => {
    expect(feeForOrder(afterFree, 20_000).feeCents).toBe(200);
  });

  test("an order that crosses the $2,000 line is charged at both rates", () => {
    const state = { salesCents: 199_000, feeCents: 0, orders: 10 };
    // $10 at 1% + $90 at 0.5%
    expect(feeForOrder(state, 10_000).feeCents).toBe(10 + 45);
  });

  test("above the line the rate is 0.5%", () => {
    const state = { salesCents: 300_000, feeCents: 0, orders: 10 };
    expect(feeForOrder(state, 20_000).feeCents).toBe(100);
  });

  test("no order costs more than $5", () => {
    const fee = feeForOrder(afterFree, 1_000_000);
    expect(fee.feeCents).toBe(500);
    expect(fee.capped).toBe(true);
  });

  test("the period never costs more than $49", () => {
    const state = { salesCents: 900_000, feeCents: 4_700, orders: 40 };
    expect(feeForOrder(state, 100_000)).toEqual({ feeCents: 200, free: false, capped: true });
    expect(feeForOrder({ ...state, feeCents: 4_900 }, 100_000).feeCents).toBe(0);
  });

  test("an order with no bundle value costs nothing and is not counted", () => {
    expect(feeForOrder(afterFree, 0)).toEqual({ feeCents: 0, free: false, capped: false });
    expect(addOrder(afterFree, 0, { feeCents: 0, free: false, capped: false }).orders).toBe(10);
  });
});

describe("money helpers", () => {
  test("toCents", () => {
    expect(toCents("12.50")).toBe(1250);
    expect(toCents("0.1")).toBe(10);
    expect(toCents("nope")).toBe(0);
    expect(toCents(null)).toBe(0);
  });

  test("formatUsd", () => {
    expect(formatUsd(4900)).toBe("$49.00");
    expect(formatUsd(123456)).toBe("$1,234.56");
  });
});
