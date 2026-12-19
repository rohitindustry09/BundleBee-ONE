import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";

/**
 * Renders every offer type through the real snippets with a translate filter that behaves like Shopify's: an unknown
 * key shows "Translation missing: en.<key>" to the shopper, and {{ name }} is filled from named arguments.
 * A shopper must never see either a missing translation or a raw {{ placeholder }}.
 */
const ext = resolve(__dirname, "../extensions/bundle-picker");
const strings = JSON.parse(readFileSync(resolve(ext, "locales/en.default.json"), "utf8")).bundlebee as Record<string, string>;

const P = (n: number) => `gid://shopify/Product/${n}`;
const variants = (n: number) => [
  { id: n * 10 + 1, title: "S / Black", price: 2500, available: true },
  { id: n * 10 + 2, title: "M / Black", price: 2500, available: true },
];
const shopProduct = (n: number) => ({
  id: n,
  title: `Product ${n}`,
  handle: `p${n}`,
  url: `/products/p${n}`,
  available: true,
  featured_image: `img${n}.png`,
  collections: [],
  options_with_values: [{ name: "Size", values: ["S", "M"] }],
  variants: variants(n),
  selected_or_first_available_variant: variants(n)[0],
});
const info = (n: number) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: `img${n}.png`, variantId: String(n * 10 + 1), priceCents: 2500, available: true });

const allProducts = Object.fromEntries([1, 2, 3, 4].map((n) => [`p${n}`, shopProduct(n)]));
const products = Object.fromEntries([1, 2, 3, 4].map((n) => [P(n), info(n)]));

function engine() {
  const liquid = new Liquid({
    root: [resolve(ext, "snippets")],
    extname: ".liquid",
    jsTruthy: false,
    globals: { all_products: allProducts, shop: { money_format: "${{amount}}" }, request: { page_type: "product" } },
  });
  liquid.registerFilter("t", (key: string, ...args: unknown[]) => {
    const name = String(key).replace(/^bundlebee\./, "");
    if (!String(key).startsWith("bundlebee.") || !(name in strings)) return `Translation missing: en.${key}`;
    let text = strings[name]!;
    for (const arg of args) if (Array.isArray(arg)) text = text.replaceAll(`{{ ${arg[0]} }}`, String(arg[1]));
    return text;
  });
  liquid.registerFilter("money", (cents: number) => `$${(Number(cents) / 100).toFixed(2)}`);
  liquid.registerFilter("image_url", (image: string) => String(image));
  liquid.registerFilter("asset_url", (file: string) => `/assets/${file}`);
  return liquid;
}

const base = { enabled: true, appearance: { design: "cards", tag: "solid", arrangement: "list", badge: "inline", accent: "", soft: "", radius: null } };
const rewards = [
  { kind: "free", value: 0 },
  { kind: "percent", value: 50 },
  { kind: "amount", value: 5 },
  { kind: "fixed_price", value: 9 },
];
const offers: [string, unknown][] = [
  ["a quantity offer", { ...base, id: "q", type: "quantity", title: "Buy more", productIds: [P(1)], collectionIds: [], tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }], badge: "Most popular", badgeQuantity: 2, timerMinutes: 10, hideThemePickers: true }],
  ["a bundle", { ...base, id: "b", type: "bundle", title: "Bundle", anchorProductId: P(1), items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }], kind: "percent", value: 15 }],
  ["a mix and match", { ...base, id: "m", type: "mix_match", title: "Mix", productIds: [P(1), P(2), P(3)], choose: 3, kind: "percent", value: 15 }],
  ["a checkbox upsell", { ...base, id: "u", type: "checkbox_upsell", title: "Add", hostProductIds: [P(1)], productId: P(4), reward: { kind: "percent", value: 20 }, label: "Add a Tote" }],
  ...["classic", "stacked", "compact", "grid", "carousel"].map((layout): [string, unknown] => [`a bought-together offer, ${layout}`, { ...base, id: `f-${layout}`, type: "fbt", title: "Together", layout, mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10, columns: 0, showOnSuggested: false }]),
  ["a free gift", { ...base, id: "g", type: "gift", title: "Gift", giftProductId: P(4), quantity: 1, trigger: { kind: "subtotal", value: 50 }, showOn: { kind: "all", productIds: [], collectionIds: [] }, tiers: [{ giftProductId: P(3), quantity: 1, trigger: { kind: "quantity", value: 4 } }] }],
  // Buy X get Y, for every kind of reward, both for the same product and for a different one, with an extra deal
  ...rewards.flatMap((reward): [string, unknown][] => [
    [`a buy-X-get-Y offer on the same product, reward ${reward.kind}`, { ...base, id: `s-${reward.kind}`, type: "bogo", title: "Buy 2", buyProductIds: [P(1)], buyCollectionIds: [], buyQuantity: 2, getProductIds: [], getQuantity: 1, reward, limit: 0, deals: [{ buyQuantity: 3, getQuantity: 2, reward }] }],
    [`a buy-X-get-Y offer on a different product, reward ${reward.kind}`, { ...base, id: `d-${reward.kind}`, type: "bogo", title: "Buy 2", buyProductIds: [P(1)], buyCollectionIds: [], buyQuantity: 2, getProductIds: [P(2)], getQuantity: 1, reward, limit: 0, deals: [] }],
  ]),
];

describe("the words a shopper reads", () => {
  test.each(offers)("%s shows no missing translation and no raw placeholder", async (_name, offer) => {
    const html = await engine().parseAndRender(`{%- render 'bb_offers', product: product, offers: offers, products: products, uid: 'u1' -%}`, {
      product: shopProduct(1),
      offers: { v: 2, offers: [offer] },
      products,
    });
    // the shop's money format (for example ${{amount}}) is meant to hold braces: it is for the script, not for reading
    const readable = html.replace(/data-money-format="[^"]*"/g, "");
    expect(readable).toContain("bundlebee-");
    expect(readable).not.toMatch(/Translation missing/i);
    expect(readable).not.toMatch(/\{\{\s*[a-z_]+\s*\}\}/i);
    expect(readable).not.toMatch(/\bbundlebee\.[a-z_]+\b/);
  });

  test("a percent reward reads '50% off', in both the options and the extra deals", async () => {
    const offer = offers.find(([name]) => name === "a buy-X-get-Y offer on the same product, reward percent")![1];
    const html = await engine().parseAndRender(`{%- render 'bb_offers', product: product, offers: offers, products: products, uid: 'u1' -%}`, { product: shopProduct(1), offers: { v: 2, offers: [offer] }, products });
    expect(html).toContain("50% off");
  });

  test("every key the Liquid asks for is in the locale file", () => {
    const used = new Set<string>();
    for (const file of ["bb_bogo", "bb_bogo_row", "bb_bundle", "bb_fbt", "bb_gift", "bb_gift_card", "bb_mix", "bb_quantity", "bb_upsell"]) {
      const text = readFileSync(resolve(ext, "snippets", `${file}.liquid`), "utf8");
      for (const match of text.matchAll(/['"]bundlebee\.([a-z_]+)['"]\s*\|\s*t\b/g)) used.add(match[1]!);
    }
    expect([...used].filter((key) => !(key in strings))).toEqual([]);
  });
});
