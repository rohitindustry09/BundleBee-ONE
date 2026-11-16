import { describe, expect, test } from "vitest";
import { findBundleTemplate, findQuantityTemplate } from "./offer-templates";

describe("findQuantityTemplate", () => {
  test("finds a template by id", () => {
    expect(findQuantityTemplate("bogo1")?.tiers).toEqual([{ quantity: "2", kind: "percent", value: "50" }]);
  });

  test("gives nothing for an unknown or missing id", () => {
    expect(findQuantityTemplate("nope")).toBeNull();
    expect(findQuantityTemplate(null)).toBeNull();
  });
});

describe("findBundleTemplate", () => {
  test("finds an available template", () => {
    expect(findBundleTemplate("complete")?.name).toBe("Complete the bundle");
  });

  test("refuses a template that is only shown as coming soon", () => {
    expect(findBundleTemplate("build-a-box")).toBeNull();
  });

  test("gives nothing for an unknown or missing id", () => {
    expect(findBundleTemplate("nope")).toBeNull();
    expect(findBundleTemplate(null)).toBeNull();
  });
});
