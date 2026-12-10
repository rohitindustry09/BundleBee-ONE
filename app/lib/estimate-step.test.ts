import { describe, expect, test } from "vitest";
import { ESTIMATE_MAX, stepEstimate } from "./estimate-step";

describe("stepEstimate", () => {
  test("up and down move by one step", () => {
    expect(stepEstimate("3000", 1)).toBe(3500);
    expect(stepEstimate("3000", -1)).toBe(2500);
  });

  test("an amount between steps snaps to the next step in that direction", () => {
    expect(stepEstimate("3200", 1)).toBe(3500);
    expect(stepEstimate("3200", -1)).toBe(3000);
  });

  test("never goes below zero", () => {
    expect(stepEstimate("0", -1)).toBe(0);
    expect(stepEstimate("200", -1)).toBe(0);
    expect(stepEstimate("-50", -1)).toBe(0);
  });

  test("never goes above the maximum", () => {
    expect(stepEstimate(String(ESTIMATE_MAX), 1)).toBe(ESTIMATE_MAX);
  });

  test("an empty or invalid box counts as zero", () => {
    expect(stepEstimate("", 1)).toBe(500);
    expect(stepEstimate("abc", 1)).toBe(500);
  });
});
