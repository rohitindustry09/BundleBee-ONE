import { describe, expect, test } from "vitest";
import { formatAxis, formatBucket, formatChange, formatMetric, niceMax } from "./analytics-format";

describe("formatMetric", () => {
  test("money, counts and percentages", () => {
    expect(formatMetric("money", 12_345)).toBe("$123.45");
    expect(formatMetric("count", 1_234)).toBe("1,234");
    expect(formatMetric("percent", 0.256)).toBe("26%");
    expect(formatMetric("percent", 0.034)).toBe("3.4%");
    expect(formatMetric("percent", 0)).toBe("0%");
  });

  test("a missing number is a dash", () => {
    expect(formatMetric("money", null)).toBe("–");
  });

  test("money in the store's currency, written the way its country writes it", () => {
    expect(formatMetric("money", 45_370_400, "INR")).toBe("₹4,53,704.00");
    expect(formatMetric("money", 12_345, "EUR")).toBe("€123.45");
    expect(formatMetric("money", 1_500_000, "JPY")).toBe("¥15,000");
    expect(formatMetric("money", 12_345, "USD")).toBe("$123.45");
  });

  test("counts and percentages do not change with the currency", () => {
    expect(formatMetric("count", 1_234, "INR")).toBe("1,234");
    expect(formatMetric("percent", 0.256, "INR")).toBe("26%");
  });
});

describe("formatAxis", () => {
  test("keeps the side numbers short", () => {
    expect(formatAxis("money", 100)).toBe("$1");
    expect(formatAxis("money", 120_000)).toBe("$1.2k");
    expect(formatAxis("money", 2_500_000)).toBe("$25k");
    expect(formatAxis("count", 7)).toBe("7");
    expect(formatAxis("percent", 0.5)).toBe("50%");
  });

  test("puts the store currency's own sign in front of money", () => {
    expect(formatAxis("money", 100, "INR")).toBe("₹1");
    expect(formatAxis("money", 120_000, "INR")).toBe("₹1.2k");
    expect(formatAxis("money", 250_000, "EUR")).toBe("€2.5k");
    expect(formatAxis("count", 7, "INR")).toBe("7");
  });
});

describe("formatChange", () => {
  test("shows the direction and size", () => {
    expect(formatChange(150, 100)).toEqual({ text: "+50%", direction: "up" });
    expect(formatChange(50, 100)).toEqual({ text: "-50%", direction: "down" });
    expect(formatChange(100, 100)).toEqual({ text: "0%", direction: "flat" });
  });

  test("is null without an earlier number to compare with", () => {
    expect(formatChange(5, 0)).toBeNull();
  });
});

describe("formatBucket", () => {
  test("labels days and hours", () => {
    expect(formatBucket(new Date("2026-11-09T00:00:00Z"), "day")).toBe("Nov 9");
    expect(formatBucket(new Date("2026-11-09T07:00:00Z"), "hour")).toBe("07:00");
  });
});

describe("niceMax", () => {
  test("rounds up to four round steps", () => {
    expect(niceMax(3, "count")).toBe(4);
    expect(niceMax(5, "count")).toBe(8);
    expect(niceMax(10, "count")).toBe(20);
    expect(niceMax(730)).toBe(800);
    expect(niceMax(1800)).toBe(2000);
    expect(niceMax(0.37, "percent")).toBeCloseTo(0.4);
  });

  test("is never below the value, and its gridlines are whole numbers for counts", () => {
    for (const value of [1, 2, 3, 4, 5, 7, 9, 13, 26, 99, 101, 640]) {
      const top = niceMax(value, "count");
      expect(top).toBeGreaterThanOrEqual(value);
      expect(Number.isInteger(top / 4)).toBe(true);
    }
  });

  test("with nothing to show it is a sensible empty scale, not a few cents", () => {
    expect(niceMax(0)).toBe(10_000);
    expect(niceMax(0, "money")).toBe(10_000);
    expect(niceMax(0, "count")).toBe(4);
    expect(niceMax(0, "percent")).toBe(1);
    expect(niceMax(Number.NaN, "count")).toBe(4);
  });
});
