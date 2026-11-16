import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { calcDiscounts } from "../app/lib/offer-math";
import type { CartLine } from "../app/lib/offer-math";
import { cleanOffers } from "../app/lib/offers";

const liquid = new Liquid({ jsTruthy: false });
liquid.registerFilter("t", (key: string, args?: Record<string, unknown>) => (args?.count !== undefined ? `${key}:${args.count}` : key));
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image: string) => String(image));

const P = (n: number) => `gid://shopify/Product/${n}`;
const info = (n: number, priceCents: number, available = true) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "https://cdn/x.png", variantId: String(n * 10), priceCents, available });
const shopProduct = (n: number, price: number) => ({
  id: n,
  title: `Product ${n}`,
  url: `/products/p${n}`,
  available: true,
  featured_image: null,
  selected_or_first_available_variant: { id: n * 10, price },
  variants: [{ id: n * 10, title: "Default", price, available: true }],
});

const source = (file: string) =>
  readFileSync(resolve(__dirname, "../extensions/bundle-picker/blocks", file), "utf8").replace(/\{% schema %\}[\s\S]*\{% endschema %\}/, "");

async function render(file: string, productId: number, offer: unknown, products: Record<string, unknown> = {}, designMode = false) {
  return liquid.parseAndRender(source(file), {
    product: shopProduct(productId, 2000),
    request: { design_mode: designMode },
    shop: { money_format: "${{amount}}" },
    all_products: { p1: shopProduct(1, 2000), p2: shopProduct(2, 1500), p3: shopProduct(3, 1000) },
    app: { metafields: { bundlebee: { offers: { value: offer ? { v: 2, offers: [offer] } : null }, products: { value: products } } } },
    block: { id: "b", shopify_attributes: "", settings: {} },
  });
}

const prices = (html: string) => [...html.matchAll(/bundlebee-offer__option-price">\s*(\$[\d.]+)/g)].map((match) => Number(match[1]!.slice(1)));

function savedBy(lines: CartLine[], candidates: ReturnType<typeof calcDiscounts>) {
  return candidates.reduce((sum, candidate) => {
    const line = lines.find((item) => item.id === candidate.lineId)!;
    return sum + (candidate.kind === "percent" ? (line.unit * candidate.quantity * candidate.value) / 100 : candidate.each ? candidate.value * candidate.quantity : candidate.value);
  }, 0);
}

const bogo = (extra: Record<string, unknown> = {}) => ({
  id: "g1",
  type: "bogo",
  title: "Buy 1 get 1",
  buyProductIds: [P(1)],
  buyQuantity: 1,
  getProductIds: [],
  getQuantity: 1,
  reward: { kind: "free", value: 0 },
  ...extra,
});

describe("the buy X get Y block", () => {
  test("same product: the deal row's price equals what checkout charges, for every reward kind", async () => {
    for (const reward of [{ kind: "free", value: 0 }, { kind: "percent", value: 50 }, { kind: "amount", value: 6 }, { kind: "fixed_price", value: 5 }]) {
      const offer = bogo({ buyQuantity: 2, getQuantity: 1, reward });
      const html = await render("bogo_offer.liquid", 1, offer);
      const [standard, deal] = prices(html);
      const lines: CartLine[] = [{ id: "a", productId: P(1), quantity: 3, unit: 20 }];
      const checkout = 60 - savedBy(lines, calcDiscounts(lines, cleanOffers({ offers: [offer] })));
      expect(standard, JSON.stringify(reward)).toBe(40);
      expect(deal, JSON.stringify(reward)).toBeCloseTo(checkout, 2);
      expect(html).toContain('data-bundlebee-quantity="3"');
    }
  });

  test("the deal row is the one chosen from the start, and sets the theme's quantity", async () => {
    const html = await render("bogo_offer.liquid", 1, bogo());
    expect(html).toMatch(/data-bundlebee-quantity="2"\s+checked/);
  });

  test("a different reward product is a tick box that adds it alongside, at the reward price", async () => {
    const offer = bogo({ getProductIds: [P(2)], reward: { kind: "percent", value: 50 } });
    const html = await render("bogo_offer.liquid", 1, offer, { [P(2)]: info(2, 1500) });
    expect(html).toContain(`data-bundlebee-add-items='[{"id":"20","quantity":1}]'`);
    expect(prices(html)).toEqual([7.5]);
  });

  test("shows nothing on a product the deal does not buy, and a hint in the theme editor", async () => {
    expect((await render("bogo_offer.liquid", 2, bogo())).trim()).toBe("");
    expect(await render("bogo_offer.liquid", 1, null, {}, true)).toContain("bogo_editor_hint");
  });
});

describe("the checkbox upsell block", () => {
  const upsell = (extra: Record<string, unknown> = {}) => ({
    id: "up",
    type: "checkbox_upsell",
    title: "Gift box",
    hostProductIds: [P(1)],
    productId: P(2),
    reward: { kind: "percent", value: 50 },
    label: "Add a gift box",
    ...extra,
  });

  test("adds its product with the offer's reference when ticked, and shows the special price", async () => {
    const html = await render("upsell_offer.liquid", 1, upsell(), { [P(2)]: info(2, 1500) });
    expect(html).toContain(`data-bundlebee-add-items='[{"id":"20","quantity":1,"properties":{"_bb":"up"}}]'`);
    expect(html).toContain("Add a gift box");
    expect(prices(html)).toEqual([7.5]);
    expect(html).toContain("$15.00");
  });

  test("is not ticked until the shopper ticks it", async () => {
    const html = await render("upsell_offer.liquid", 1, upsell(), { [P(2)]: info(2, 1500) });
    expect(html).not.toMatch(/bundlebee-upsell__check"[^>]*checked/);
  });

  test("is hidden when the offered product is sold out", async () => {
    const html = await render("upsell_offer.liquid", 1, upsell(), { [P(2)]: info(2, 1500, false) });
    expect(html.trim()).toBe("");
  });

  test("the label is escaped", async () => {
    const html = await render("upsell_offer.liquid", 1, upsell({ label: "<b>x</b>" }), { [P(2)]: info(2, 1500) });
    expect(html).not.toContain("<b>x</b>");
  });
});

describe("the mix and match block", () => {
  const mix = { id: "m1", type: "mix_match", title: "Mix 3", productIds: [P(1), P(2), P(3)], choose: 3, kind: "percent", value: 15 };

  test("lists the pool with its size and the products to add", async () => {
    const html = await render("mix_offer.liquid", 1, mix, { [P(1)]: info(1, 2000), [P(2)]: info(2, 1500), [P(3)]: info(3, 1000) });
    expect(html).toContain('data-choose="3"');
    expect(html).toContain('data-pool="1,2,3,"');
    expect(html.match(/data-bundlebee-mix-add/g)).toHaveLength(3);
  });

  test("shows nothing on a product outside the pool", async () => {
    expect((await render("mix_offer.liquid", 9, mix, {})).trim()).toBe("");
  });
});
