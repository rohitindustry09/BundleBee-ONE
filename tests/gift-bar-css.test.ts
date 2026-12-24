// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

// Comments are dropped, so a rule is found even when one sits right above it.
const css = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundle-picker.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (selector: string) => {
  const found = css.split("}").find((block) => block.trim().startsWith(selector + " {") || block.trim().startsWith(selector + "{"));
  if (!found) throw new Error(`no rule for ${selector}`);
  return found;
};

describe("the gift bar stylesheet", () => {
  test("the bar's colours come from the app's setting, with the standard look as the fallback", () => {
    expect(rule(".bundlebee-gift-bar")).toContain("background: var(--bb-bar-bg, #111827)");
    expect(rule(".bundlebee-gift-bar")).toContain("color: var(--bb-bar-fg, #fff");
    expect(rule(".bundlebee-gift-bar.is-done")).toContain("background: var(--bb-bar-done, #1a7f37)");
  });

  test("the progress fill follows the text colour, so it shows on a light bar as well as a dark one", () => {
    const fill = rule(".bundlebee-gift-bar__fill");
    expect(fill).toContain("currentColor");
    expect(fill).not.toContain("rgba(255, 255, 255");
  });

  test("once the gift is earned the bar shows the chosen colour exactly, not tinted by the progress fill", () => {
    expect(rule(".bundlebee-gift-bar.is-done .bundlebee-gift-bar__fill")).toMatch(/opacity: 0|display: none/);
  });

  test("the pill shape floats in the middle, rounded, without a transform that would fight the slide-in", () => {
    const pill = rule(".bundlebee-gift-bar--pill");
    expect(pill).toContain("border-radius: 999px");
    expect(pill).toContain("margin");
    expect(pill).toContain("width: max-content");
    expect(pill).not.toContain("translateX");
  });

  test("the pill keeps its gap from the edge at the top and at the bottom", () => {
    expect(rule(".bundlebee-gift-bar--pill.bundlebee-gift-bar--bottom")).toContain("bottom:");
    expect(rule(".bundlebee-gift-bar--pill.bundlebee-gift-bar--top")).toContain("top:");
  });

  test("the earned message fades out: it turns see-through and stops catching clicks", () => {
    const fading = rule(".bundlebee-gift-bar.is-away");
    expect(fading).toContain("opacity: 0");
    expect(fading).toContain("pointer-events: none");
    expect(fading).toContain("transition: opacity");
  });
});
