import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";

// Renders the real Quantity offer block with stand-ins for Shopify's objects.
const root = resolve(__dirname, "../extensions/bundle-picker");
const source = readFileSync(resolve(root, "blocks/quantity_offer.liquid"), "utf8").replace(
  /\{% schema %\}[\s\S]*\{% endschema %\}/,
  "",
);

const engine = new Liquid({ jsTruthy: false });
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
  timerMinutes: 0,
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

async function render(product: unknown, offers: unknown, designMode = false) {
  return engine.parseAndRender(source, {
    product,
    request: { design_mode: designMode },
    app: { metafields: { bundlebee: { offers: { value: offers } } } },
    block: { id: "blk1", shopify_attributes: "" },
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

  test("no badge element when the merchant left it empty", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer({ badge: "" })] });
    expect(html).not.toContain("bundlebee-offer__ribbon");
  });

  test("a countdown only appears when minutes are set", async () => {
    const off = await render(singleVariantProduct, { offers: [quantityOffer({ timerMinutes: 0 })] });
    expect(off).not.toContain("data-bundlebee-timer");
    const on = await render(singleVariantProduct, { offers: [quantityOffer({ timerMinutes: 15 })] });
    expect(on).toContain('data-bundlebee-timer="15"');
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

  test("a multi-variant product gets one picker per unit, with sold-out variants disabled", async () => {
    const html = await render(multiVariantProduct, { offers: [quantityOffer()] });
    // Tier 2 has 2 pickers and tier 3 has 3.
    expect(html.match(/data-bundlebee-unit /g)).toHaveLength(5);
    expect(html).toMatch(/<option\s+value="13"[^>]*disabled/);
    expect(html).toMatch(/<option\s+value="11"[^>]*selected/);
  });

  test("shows nothing on a product the offer does not cover, a disabled offer, or a bundle", async () => {
    expect((await render({ ...singleVariantProduct, id: 2 }, { offers: [quantityOffer()] })).trim()).toBe("");
    expect((await render(singleVariantProduct, { offers: [quantityOffer({ enabled: false })] })).trim()).toBe("");
    expect((await render(singleVariantProduct, { offers: [{ ...quantityOffer(), type: "bundle" }] })).trim()).toBe("");
  });

  test("gives a hint in the theme editor only", async () => {
    expect(await render(singleVariantProduct, null, true)).toContain("bundlebee-offer__hint");
    expect((await render(singleVariantProduct, null, false)).trim()).toBe("");
  });

  test("the offer title and badge are escaped", async () => {
    const html = await render(singleVariantProduct, { offers: [quantityOffer({ title: "<b>x</b>", badge: "<i>y</i>" })] });
    expect(html).not.toContain("<b>x</b>");
    expect(html).not.toContain("<i>y</i>");
  });
});
