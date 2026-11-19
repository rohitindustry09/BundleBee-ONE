import { describe, expect, test } from "vitest";
import { softOf } from "./colour";

describe("a tint of the accent for the highlighted row", () => {
  test("mixes the colour with white", () => {
    expect(softOf("#000000", 0.1)).toBe("#e6e6e6");
    expect(softOf("#ffffff")).toBe("#ffffff");
  });

  test("gives nothing for anything that is not #rrggbb", () => {
    expect(softOf("nonsense")).toBe("");
  });
});
