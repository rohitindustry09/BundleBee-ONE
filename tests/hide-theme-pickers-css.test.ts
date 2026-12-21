import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

const css = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundle-picker.css"), "utf8");
const rule = css.split("}").find((block) => block.includes("data-bundlebee-hide-theme-pickers"));

describe("hiding the theme's own size and quantity pickers", () => {
  test("only inside the product section that holds the offer that asked for it", () => {
    expect(rule).toBeDefined();
    expect(rule).toMatch(/\.shopify-section:has\(\s*\.bundlebee-offer\[data-bundlebee-hide-theme-pickers\]\s*\)/);
  });

  test("the size pickers and the quantity box of the common themes are hidden, and nothing else", () => {
    for (const name of ["variant-radios", "variant-selects", "variant-picker", ".product-form__quantity", "quantity-input", "quantity-selector-component", ".quantity-selector-wrapper"]) {
      expect(rule).toContain(name);
    }
    expect(rule).toMatch(/display:\s*none\s*!important/);
    expect(rule).not.toMatch(/product-form__buttons|add-to-cart|\.price/);
  });

  test("hidden, not removed, so the theme's own scripts keep finding them", () => {
    expect(rule).not.toMatch(/visibility|position:\s*absolute/);
  });
});
