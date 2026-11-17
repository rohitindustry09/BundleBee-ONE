import { describe, expect, test } from "vitest";
import { brandVars, cleanBrand, softOf } from "./brand";

describe("the brand colours", () => {
  test("keep valid #rrggbb colours (lower-cased) and a roundness from 0 to 28", () => {
    expect(cleanBrand({ accent: "#7A3DFF", soft: "#F3EEFF", radius: 16 })).toEqual({ accent: "#7a3dff", soft: "#f3eeff", radius: 16 });
  });

  test("drop anything else", () => {
    expect(cleanBrand({ accent: "red; background:url(x)", soft: "#fff", radius: 99 })).toEqual({ accent: "", soft: "", radius: null });
    expect(cleanBrand(null)).toEqual({ accent: "", soft: "", radius: null });
    expect(cleanBrand("not json")).toEqual({ accent: "", soft: "", radius: null });
  });

  test("read what was saved as text", () => {
    expect(cleanBrand(JSON.stringify({ accent: "#112233", radius: 0 }))).toEqual({ accent: "#112233", soft: "", radius: 0 });
  });

  test("a tint of the accent for the highlighted row", () => {
    expect(softOf("#000000", 0.1)).toBe("#e6e6e6");
    expect(softOf("#ffffff")).toBe("#ffffff");
    expect(softOf("nonsense")).toBe("");
  });

  test("only what is set becomes a CSS variable, and the highlight follows the accent", () => {
    expect(brandVars({ accent: "", soft: "", radius: null })).toEqual({});
    expect(brandVars({ accent: "#000000", soft: "", radius: 8 })).toEqual({ "--bb-primary": "#000000", "--bb-soft": "#e6e6e6", "--bb-radius": "8px" });
    expect(brandVars({ accent: "#000000", soft: "#abcdef", radius: null })["--bb-soft"]).toBe("#abcdef");
  });
});
