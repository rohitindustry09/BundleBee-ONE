import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";

// Renders the real Quantity offer block with stand-ins for Shopify's objects.
const root = resolve(__dirname, "../extensions/bundle-picker");
const source = readFileSync(resolve(root, "snippets/bb_quantity.liquid"), "utf8").replace(
  /\{% schema %\}[\s\S]*\{% endschema %\}/,
  "",
);

const engine = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
engine.registerFilter("t", (key: string) => key);
engine.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);

const P1 = "gid://shopify/Product/1";

const quantityOffer = (overrides: Record<string, unknown> = {}) => ({
  id: "q1",
  type: "quantity",
  title: "Buy more, save more",
  enabled: true,
  productIds: [P1],
  tiers: [
    { quantity: 2, kind: "percent", value: 10 },
    { quantity: 3, kind: "percent", value: 20 },
  ],
  badge: "Most popular",
  ...overrides,
});

const singleVariantProduct = {
  id: 1,
  selected_or_first_available_variant: { id: 11, price: 2000 },
  variants: [{ id: 11, title: "Default Title", available: true }],
};

const multiVariantProduct = {
  id: 1,
  selected_or_first_available_variant: { id: 11, price: 2000 },
  variants: [
    { id: 11, title: "S", available: true },
    { id: 12, title: "M", available: true },
    { id: 13, title: "L", available: false },
  ],
};

async function render(product: unknown, offers: unknown) {
  return engine.parseAndRender(source, {
    product,
    offers,
    products: {},
    uid: "blk1",
  });
}

describe("the quantity offer block", () => {
  test("shows a standard row plus one row per tier with the right totals", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer()] });
    expect(html).toContain("Buy more, save more");
    expect(html).toContain('data-bundlebee-quantity="1"');
    expect(html).toContain('data-bundlebee-quantity="2"');
    expect(html).toContain('data-bundlebee-quantity="3"');
    // 2 x $20 less 10% = $36.00 (was $40.00); 3 x $20 less 20% = $48.00 (was $60.00)
    expect(html).toContain("$36.00");
    expect(html).toContain("$40.00");
    expect(html).toContain("$48.00");
    expect(html).toContain("$60.00");
  });

  test("the best (last) tier is checked and carries the badge", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer()] });
    const checkedAt = html.indexOf("checked");
    expect(html.slice(checkedAt - 200, checkedAt)).toContain('data-bundlebee-quantity="3"');
    expect(html).toContain("bundlebee-offer__ribbon");
    expect(html).toContain("Most popular");
  });

  describe("the badge pack", () => {
    const threeTiers = [
      { quantity: 2, kind: "percent", value: 10 },
      { quantity: 3, kind: "percent", value: 20 },
      { quantity: 4, kind: "percent", value: 30 },
    ];
    const rowOf = (html: string, quantity: number) => html.split('<label class="bundlebee-offer__option').find((part) => part.includes(`data-bundlebee-quantity="${quantity}"`)) ?? "";

    test("goes on the pack the merchant chose, and that pack is the one chosen when the page opens", async () => {
      const html = await render(singleVariantProduct, { offers: [quantityOffer({ tiers: threeTiers, badgeQuantity: 3 })] });
      expect(rowOf(html, 3)).toContain("bundlebee-offer__ribbon");
      expect(rowOf(html, 3)).toMatch(/data-bundlebee-quantity="3"\s+checked/);
      expect(rowOf(html, 3)).toContain("bundlebee-offer__option--highlight");
      for (const other of [1, 2, 4]) {
        expect(rowOf(html, other)).not.toContain("bundlebee-offer__ribbon");
        expect(rowOf(html, other)).not.toContain("checked");
      }
      expect(html.match(/bundlebee-offer__ribbon"/g)).toHaveLength(1);
    });

    test("stays on the last pack for an offer saved before the choice existed", async () => {
      const html = await render(singleVariantProduct, { offers: [quantityOffer({ tiers: threeTiers })] });
      expect(rowOf(html, 4)).toContain("bundlebee-offer__ribbon");
      expect(rowOf(html, 4)).toMatch(/data-bundlebee-quantity="4"\s+checked/);
    });

    test("a pack's own badge shows on that pack, next to the offer's main badge on its pack", async () => {
      const tiers = [
        { quantity: 2, kind: "percent", value: 10 },
        { quantity: 3, kind: "percent", value: 20 },
        { quantity: 4, kind: "percent", value: 30, badge: "Best value" },
      ];
      const html = await render(singleVariantProduct, { offers: [quantityOffer({ tiers, badge: "Most popular", badgeQuantity: 3 })] });
      expect(rowOf(html, 3)).toContain("Most popular");
      expect(rowOf(html, 4)).toContain("Best value");
      expect(rowOf(html, 4)).not.toContain("Most popular");
      expect(rowOf(html, 3)).not.toContain("Best value");
      expect(html.match(/bundlebee-offer__ribbon"/g)).toHaveLength(2);
      // the main badge's pack is still the one chosen when the page opens
      expect(rowOf(html, 3)).toMatch(/data-bundlebee-quantity="3"\s+checked/);
      expect(rowOf(html, 4)).not.toContain("checked");
    });

    test("a pack's own badge wins over the main badge when both land on that pack", async () => {
      const tiers = [
        { quantity: 2, kind: "percent", value: 10 },
        { quantity: 3, kind: "percent", value: 20, badge: "Best value" },
      ];
      const html = await render(singleVariantProduct, { offers: [quantityOffer({ tiers, badge: "Most popular", badgeQuantity: 3 })] });
      expect(rowOf(html, 3)).toContain("Best value");
      expect(rowOf(html, 3)).not.toContain("Most popular");
      expect(html.match(/bundlebee-offer__ribbon"/g)).toHaveLength(1);
    });

    test("a pack's own badge shows even when the main badge text is empty", async () => {
      const tiers = [
        { quantity: 2, kind: "percent", value: 10, badge: "Starter" },
        { quantity: 3, kind: "percent", value: 20 },
      ];
      const html = await render(singleVariantProduct, { offers: [quantityOffer({ tiers, badge: "" })] });
      expect(rowOf(html, 2)).toContain("Starter");
      expect(html.match(/bundlebee-offer__ribbon"/g)).toHaveLength(1);
    });

    test("falls back to the last pack when the chosen pack no longer exists", async () => {
      const html = await render(singleVariantProduct, { offers: [quantityOffer({ tiers: threeTiers, badgeQuantity: 9 })] });
      expect(rowOf(html, 4)).toContain("bundlebee-offer__ribbon");
    });

    test("sits on a line of its own at the bottom of the pack's text, after the title, the save tag and the size pickers", async () => {
      const html = await render(multiVariantProduct, { offers: [quantityOffer({ tiers: threeTiers, badgeQuantity: 2 })] });
      const row = rowOf(html, 2);
      const at = (needle: string) => row.indexOf(needle);
      expect(at("bundlebee-offer__badge-line")).toBeGreaterThan(at("bundlebee-offer__option-title"));
      expect(at("bundlebee-offer__badge-line")).toBeGreaterThan(at("bundlebee-offer__pill"));
      expect(at("bundlebee-offer__badge-line")).toBeGreaterThan(at("data-bundlebee-units"));
      // inside the pack's text, so it is never laid out beside the title and never floats over the border
      expect(at("bundlebee-offer__badge-line")).toBeLessThan(at("bundlebee-offer__option-price"));
      expect(row.slice(0, at("bundlebee-offer__option-main"))).not.toContain("bundlebee-offer__ribbon");
    });
  });

  test("the offer name can be hidden from the product page, and stays for screen readers", async () => {
    const shown = await render(singleVariantProduct, { offers: [quantityOffer()] });
    expect(shown).toContain("bundlebee-offer__divider");
    const hidden = await render(singleVariantProduct, { offers: [quantityOffer({ hideTitle: true })] });
    expect(hidden).not.toContain("bundlebee-offer__divider");
    expect(hidden).toContain('aria-label="Buy more, save more"');
  });

  test("no badge element when the merchant left it empty", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer({ badge: "" })] });
    expect(html).not.toContain("bundlebee-offer__ribbon");
  });

  test("never shows an expiry countdown, even for an offer saved with one", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer({ timerMinutes: 15 })] });
    expect(html).not.toContain("data-bundlebee-timer");
    expect(html).not.toContain("bundlebee-offer__timer");
    expect(html).not.toContain("bundlebee.timer");
  });

  test("an amount-off tier shows the saved total and never goes below zero", async () => {
    const offers = { offers: [quantityOffer({ tiers: [{ quantity: 2, kind: "amount", value: 500 }] })] };
    const html = await render(singleVariantProduct, offers);
    // Each is capped at its $20 price: 2 x $20 off = $40 saved, price $0.00.
    expect(html).toContain("$0.00");
    expect(html).not.toContain("$-");
  });

  test("no per-unit variant pickers on a single-variant product", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer()] });
    expect(html).not.toContain("data-bundlebee-unit");
  });

  test("the standard 1 pack has no size picker while the theme's own picker is showing, so the theme's choice is kept", async () => {
    const html = await render(multiVariantProduct, { offers: [quantityOffer()] });
    const standard = html.slice(html.indexOf('data-bundlebee-quantity="1"'), html.indexOf('data-bundlebee-quantity="2"'));
    expect(standard).not.toContain("data-bundlebee-unit");
  });

  test("once the theme's pickers are hidden, the standard 1 pack gets a size picker too, so every row lets the shopper choose", async () => {
    const html = await render(multiVariantProduct, { offers: [quantityOffer({ hideThemePickers: true })] });
    const standard = html.slice(html.indexOf('data-bundlebee-quantity="1"'), html.indexOf('data-bundlebee-quantity="2"'));
    expect(standard.match(/data-bundlebee-unit /g)).toHaveLength(1);
    expect(standard).toMatch(/<option\s+value="11"[^>]*selected/);
    expect(html.match(/data-bundlebee-unit /g)).toHaveLength(6);
  });

  test("a single-variant product gets no size pickers at all, even with the theme's pickers hidden", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer({ hideThemePickers: true })] });
    expect(html).not.toContain("data-bundlebee-unit");
  });

  test("an offer that hides the theme's own pickers says so on its card, and one that does not does not", async () => {
    const on = await render(multiVariantProduct, { offers: [quantityOffer({ hideThemePickers: true })] });
    const off = await render(multiVariantProduct, { offers: [quantityOffer()] });
    expect(on).toContain("data-bundlebee-hide-theme-pickers");
    expect(off).not.toContain("data-bundlebee-hide-theme-pickers");
  });

  test("a multi-variant product gets one picker per unit, with sold-out variants disabled", async () => {
    const html = await render(multiVariantProduct, { offers: [quantityOffer()] });
    // Tier 2 has 2 pickers and tier 3 has 3. The 1 pack has none, so the theme's own size picker still decides for it.
    expect(html.match(/data-bundlebee-unit /g)).toHaveLength(5);
    expect(html).toMatch(/<option\s+value="13"[^>]*disabled/);
    expect(html).toMatch(/<option\s+value="11"[^>]*selected/);
  });

  test("shows nothing on a product the offer does not cover, a disabled offer, or a bundle", async () => {
    expect((await render({ ...singleVariantProduct, id: 2 }, { offers: [quantityOffer()] })).trim()).toBe("");
    expect((await render(singleVariantProduct, { offers: [quantityOffer({ enabled: false })] })).trim()).toBe("");
    expect((await render(singleVariantProduct, { offers: [{ ...quantityOffer(), type: "bundle" }] })).trim()).toBe("");
  });


  test("the offer title and badge are escaped", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer({ title: "<b>x</b>", badge: "<i>y</i>" })] });
    expect(html).not.toContain("<b>x</b>");
    expect(html).not.toContain("<i>y</i>");
  });
});
