import { describe, expect, test } from "vitest";
import { ESTIMATE_MAX, niceStep, stepEstimate } from "./estimate-step";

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

describe("stepEstimate in another currency", () => {
  test("moves by the step it is given, and stops at the maximum it is given", () => {
    expect(stepEstimate("200000", 1, 50_000, 900_000)).toBe(250_000);
    expect(stepEstimate("230000", -1, 50_000, 900_000)).toBe(200_000);
    expect(stepEstimate("900000", 1, 50_000, 900_000)).toBe(900_000);
  });
});

describe("niceStep", () => {
  test("rounds an amount to the nearest 1, 2 or 5 times a power of ten, so the buttons step by round numbers", () => {
    // $500 is about 46,296 rupees, 78,125 yen and 460 euros.
    expect(niceStep(46_296)).toBe(50_000);
    expect(niceStep(78_125)).toBe(100_000);
    expect(niceStep(460)).toBe(500);
    expect(niceStep(500)).toBe(500);
    expect(niceStep(2.6)).toBe(2);
    expect(niceStep(2_777_778)).toBe(2_000_000);
  });

  test("falls back to the dollar step when the amount is not a usable number", () => {
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) expect(niceStep(bad)).toBe(500);
  });
});
