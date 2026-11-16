import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";

// Renders the real "Complete the bundle" block with stand-ins for Shopify's objects, so the bundle
// matching and the discount math in the Liquid are checked against what the app actually saves.
const root = resolve(__dirname, "../extensions/bundle-picker");
const source = readFileSync(resolve(root, "blocks/bundle_offer.liquid"), "utf8").replace(
  /\{% schema %\}[\s\S]*\{% endschema %\}/,
  "",
);

const engine = new Liquid({ jsTruthy: false });
engine.registerFilter("t", (key: string) => key);
// A close stand-in for Shopify's `money` filter: cents to a dollar string.
engine.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";
const P3 = "gid://shopify/Product/3";

const productInfo = (overrides: Record<string, unknown> = {}) => ({
  title: "Nutrition bar",
  image: "https://cdn.example/bar.png",
  variantId: "77",
  priceCents: 1000,
  ...overrides,
});

async function render(product: { id: number }, offers: unknown, products: Record<string, unknown>, designMode = false) {
  return engine.parseAndRender(source, {
    product,
    request: { design_mode: designMode },
    app: { metafields: { bundlebee: { offers: { value: offers }, products: { value: products } } } },
    block: { shopify_attributes: "" },
  });
}

describe("the bundle offer block", () => {
  test("shows the bundle when this product is the anchor", async () => {
    const html = await render(
      { id: 1 },
      { offers: [{ id: "b1", type: "bundle", title: "Shake + Bar", enabled: true, anchorProductId: P1, kind: "percent", value: 10, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }] }] },
      { [P1]: productInfo({ title: "Shake", priceCents: 2000 }), [P2]: productInfo() },
    );
    expect(html).toContain("Shake + Bar");
    expect(html).toContain("Nutrition bar");
    // 3000 cents total, 10% off = 2700
    expect(html).toContain("$27.00");
    expect(html).toContain("$30.00");
    expect(html).toContain("data-bundlebee-variant=\"77\"");
  });

  test("shows nothing on a product that is a partner, not the anchor", async () => {
    const offers = { offers: [{ id: "b1", type: "bundle", title: "B", enabled: true, anchorProductId: P1, kind: "percent", value: 10, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }] }] };
    const html = await render({ id: 2 }, offers, { [P1]: productInfo(), [P2]: productInfo() });
    expect(html.trim()).toBe("");
  });

  test("shows nothing for a disabled bundle, or when none is set up", async () => {
    const off = { offers: [{ id: "b1", type: "bundle", title: "B", enabled: false, anchorProductId: P1, kind: "percent", value: 10, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }] }] };
    expect((await render({ id: 1 }, off, {})).trim()).toBe("");
    expect((await render({ id: 1 }, null, {})).trim()).toBe("");
  });

  test("an amount off the whole bundle is never more than the bundle is worth", async () => {
    const offers = { offers: [{ id: "b1", type: "bundle", title: "B", enabled: true, anchorProductId: P1, kind: "amount", value: 500, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }] }] };
    const html = await render({ id: 1 }, offers, { [P1]: productInfo({ priceCents: 1000 }), [P2]: productInfo({ priceCents: 1000 }) });
    // The bundle is worth $20 total; a $500 discount is capped at that, so the price is $0.00, not negative.
    expect(html).toContain("$0.00");
    expect(html).not.toContain("$-");
  });

  test("a multi-quantity partner counts its quantity in the total", async () => {
    const offers = { offers: [{ id: "b1", type: "bundle", title: "B", enabled: true, anchorProductId: P1, kind: "percent", value: 0, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 3 }] }] };
    const html = await render({ id: 1 }, offers, { [P1]: productInfo({ priceCents: 1000 }), [P2]: productInfo({ priceCents: 500 }) });
    // 1000 + 3*500 = 2500, no discount.
    expect(html).toContain("$25.00");
  });

  test("gives a placeholder in the theme editor, and nothing on the live store, when no bundle is set up", async () => {
    const editor = await render({ id: 1 }, null, {}, true);
    expect(editor).toContain("bundlebee-offer__hint");
    const live = await render({ id: 1 }, null, {}, false);
    expect(live.trim()).toBe("");
  });

  test("a product's title is escaped", async () => {
    const offers = { offers: [{ id: "b1", type: "bundle", title: "<b>hi</b>", enabled: true, anchorProductId: P1, kind: "percent", value: 10, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }] }] };
    const html = await render({ id: 1 }, offers, { [P1]: productInfo({ title: "<img onerror=alert(1)>" }), [P2]: productInfo() });
    expect(html).not.toContain("<img onerror");
    expect(html).not.toContain("<b>hi</b>");
  });

  test("picks the first enabled bundle anchored here when more than one is saved", async () => {
    const offers = {
      offers: [
        { id: "b1", type: "bundle", title: "First", enabled: false, anchorProductId: P1, kind: "percent", value: 10, items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 1 }] },
        { id: "b2", type: "bundle", title: "Second", enabled: true, anchorProductId: P1, kind: "percent", value: 10, items: [{ productId: P1, quantity: 1 }, { productId: P3, quantity: 1 }] },
      ],
    };
    const html = await render({ id: 1 }, offers, { [P1]: productInfo(), [P2]: productInfo(), [P3]: productInfo() });
    expect(html).toContain("Second");
    expect(html).not.toContain("First");
  });
});
