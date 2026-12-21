import { describe, expect, test } from "vitest";
import { readableOn, softOf } from "./colour";

describe("a tint of the accent for the highlighted row", () => {
  test("mixes the colour with white", () => {
    expect(softOf("#000000", 0.1)).toBe("#e6e6e6");
    expect(softOf("#ffffff")).toBe("#ffffff");
  });

  test("gives nothing for anything that is not #rrggbb", () => {
    expect(softOf("nonsense")).toBe("");
  });
});

describe("the text colour that stays readable on a colour", () => {
  test("white on a dark colour, near-black on a light one", () => {
    for (const dark of ["#ff0000", "#b87400", "#111111", "#2563eb", "#111827"]) expect(readableOn(dark), dark).toBe("#ffffff");
    for (const light of ["#ffd700", "#ffffff", "#a7f3d0", "#fde047"]) expect(readableOn(light), light).toBe("#161616");
  });

  test("nothing for a value that is not #rrggbb", () => {
    for (const bad of ["", "red", "#fff", "#12345g", "123456"]) expect(readableOn(bad), bad).toBe("");
  });
});
