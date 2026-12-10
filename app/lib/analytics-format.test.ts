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
});

describe("formatAxis", () => {
  test("keeps the side numbers short", () => {
    expect(formatAxis("money", 100)).toBe("$1");
    expect(formatAxis("money", 120_000)).toBe("$1.2k");
    expect(formatAxis("money", 2_500_000)).toBe("$25k");
    expect(formatAxis("count", 7)).toBe("7");
    expect(formatAxis("percent", 0.5)).toBe("50%");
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
  test("rounds up to a tidy number", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(3)).toBe(5);
    expect(niceMax(730)).toBe(1000);
    expect(niceMax(1800)).toBe(2000);
  });
});
