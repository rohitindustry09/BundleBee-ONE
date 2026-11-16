import { describe, expect, test } from "vitest";
import { detectBlock } from "./theme-status";

const template = (blocks: Record<string, unknown>) =>
  JSON.stringify({ sections: { main: { type: "main-product", blocks } }, order: ["main"] });

describe("detectBlock", () => {
  test("finds the block when it is on the product template", () => {
    const text = template({ a: { type: "shopify://apps/bundlebee/blocks/bundle_offer/abc-123" } });
    expect(detectBlock(text, "bundle_offer")).toBe("added");
  });

  test("reports a block switched off in the theme editor as disabled", () => {
    const text = template({ a: { type: "shopify://apps/bundlebee/blocks/bundle_offer/abc", disabled: true } });
    expect(detectBlock(text, "bundle_offer")).toBe("disabled");
  });

  test("is enabled when one copy is on even if another is off", () => {
    const text = template({
      a: { type: "shopify://apps/bundlebee/blocks/bundle_offer/abc", disabled: true },
      b: { type: "shopify://apps/bundlebee/blocks/bundle_offer/def" },
    });
    expect(detectBlock(text, "bundle_offer")).toBe("added");
  });

  test("reports missing when only other blocks are there", () => {
    const text = template({ a: { type: "shopify://apps/other/blocks/size_chart/abc" } });
    expect(detectBlock(text, "bundle_offer")).toBe("missing");
  });

  test("reads a template that starts with a block comment", () => {
    const text = `/* auto-generated */\n${template({ a: { type: "shopify://apps/x/blocks/bundle_offer/1" } })}`;
    expect(detectBlock(text, "bundle_offer")).toBe("added");
  });

  test("reports unreadable for text that is not JSON (a Liquid template)", () => {
    expect(detectBlock("{% section 'main-product' %}", "bundle_offer")).toBe("unreadable");
  });
});
