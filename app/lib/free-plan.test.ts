import { describe, expect, it } from "vitest";
import { freePlan, shouldPauseOffers } from "./free-plan";

describe("freePlan", () => {
  it("starts fresh at 0 of 10", () => {
    expect(freePlan(0)).toEqual({ used: 0, limit: 10, left: 10, percent: 0, stage: "fresh" });
  });

  it("counts up as orders come in", () => {
    expect(freePlan(3)).toMatchObject({ used: 3, left: 7, percent: 30, stage: "using" });
  });

  it("warns from the eighth order", () => {
    expect(freePlan(7).stage).toBe("using");
    expect(freePlan(8)).toMatchObject({ left: 2, stage: "low" });
    expect(freePlan(9).stage).toBe("low");
  });

  it("is used up at ten and never goes past it", () => {
    expect(freePlan(10)).toMatchObject({ used: 10, left: 0, percent: 100, stage: "used-up" });
    expect(freePlan(14)).toMatchObject({ used: 10, left: 0, stage: "used-up" });
  });

  it("treats a bad count as none", () => {
    expect(freePlan(Number.NaN).used).toBe(0);
    expect(freePlan(-3).used).toBe(0);
  });
});

describe("shouldPauseOffers", () => {
  it("pauses an unapproved or cancelled store once its free orders are used", () => {
    expect(shouldPauseOffers("pending", 10)).toBe(true);
    expect(shouldPauseOffers("inactive", 12)).toBe(true);
  });

  it("keeps offers on before the limit", () => {
    expect(shouldPauseOffers("pending", 9)).toBe(false);
    expect(shouldPauseOffers("pending", 0)).toBe(false);
  });

  it("never pauses an approved plan or a free development store", () => {
    expect(shouldPauseOffers("active", 50)).toBe(false);
    expect(shouldPauseOffers("dev_free", 50)).toBe(false);
  });
});
