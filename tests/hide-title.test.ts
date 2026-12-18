import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";

/** "Hide the offer name": every kind of offer leaves its name off the product page when the merchant turns that on. */
const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
liquid.registerFilter("t", (key: string) => key);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image: string) => String(image));

const P = (n: number) => `gid://shopify/Product/${n}`;
const info = (n: number, priceCents = 1000) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "https://cdn/x.png", variantId: String(n * 10), priceCents, available: true });
const shopProduct = (n: number, price = 2000) => ({
  id: n,
  title: `Product ${n}`,
  url: `/products/p${n}`,
  available: true,
  featured_image: null,
  selected_or_first_available_variant: { id: n * 10, price },
  variants: [{ id: n * 10, title: "Default", price, available: true }],
});
const source = (file: string) =>
  readFileSync(resolve(__dirname, "../extensions/bundle-picker/snippets", file), "utf8").replace(/\{% schema %\}[\s\S]*\{% endschema %\}/, "");

const NAME = "Weekend deal";

async function render(file: string, productId: number, offer: unknown) {
  return liquid.parseAndRender(source(file), {
    product: { ...shopProduct(productId), collections: [] },
    shop: { money_format: "{{amount}}" },
    all_products: { p1: shopProduct(1), p2: shopProduct(2), p3: shopProduct(3), p9: shopProduct(9) },
    offers: { v: 2, offers: [offer] },
    products: Object.fromEntries([1, 2, 3, 9].map((n) => [P(n), info(n)])),
    uid: "u",
  });
}

const DIVIDER = 'class="bundlebee-offer__divider"';
const TITLE = '<p class="bundlebee-offer__title">';

const offers: { name: string; file: string; productId: number; heading: string; offer: Record<string, unknown> }[] = [
  { name: "a quantity offer", file: "bb_quantity.liquid", productId: 1, heading: DIVIDER, offer: { id: "q1", type: "quantity", enabled: true, productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }], badge: "", timerMinutes: 0 } },
  { name: "a buy X get Y offer", file: "bb_bogo.liquid", productId: 1, heading: DIVIDER, offer: { id: "g1", type: "bogo", enabled: true, buyProductIds: [P(1)], buyQuantity: 1, getProductIds: [], getQuantity: 1, reward: { kind: "free", value: 0 } } },
  { name: "a mix and match offer", file: "bb_mix.liquid", productId: 1, heading: DIVIDER, offer: { id: "m1", type: "mix_match", enabled: true, productIds: [P(1), P(2), P(3)], choose: 3, kind: "percent", value: 15 } },
  { name: "a bundle", file: "bb_bundle.liquid", productId: 1, heading: TITLE, offer: { id: "b1", type: "bundle", enabled: true, anchorProductId: P(1), kind: "percent", value: 10, items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }] } },
  { name: "a frequently bought together offer", file: "bb_fbt.liquid", productId: 1, heading: DIVIDER, offer: { id: "f1", type: "fbt", enabled: true, mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10 } },
  { name: "a free gift", file: "bb_gift.liquid", productId: 1, heading: TITLE, offer: { id: "x1", type: "gift", enabled: true, giftProductId: P(9), quantity: 1, trigger: { kind: "subtotal", value: 50 }, showOn: { kind: "all", productIds: [], collectionIds: [] } } },
];

describe("hiding the offer name on the product page", () => {
  for (const { name, file, productId, heading, offer } of offers) {
    test(`${name}: the heading shows by default and goes when hidden, and the offer still draws`, async () => {
      const shown = await render(file, productId, { ...offer, title: NAME });
      expect(shown, "the heading is on the page when it is not hidden").toContain(heading);
      expect(shown).toContain(NAME);
      const hidden = await render(file, productId, { ...offer, title: NAME, hideTitle: true });
      expect(hidden.trim(), "the offer itself still draws").not.toBe("");
      expect(hidden).not.toContain(heading);
    });
  }

  test("a bundle's own option keeps its name, since that is what tells the shopper the two options apart", async () => {
    const bundle = offers.find((entry) => entry.file === "bb_bundle.liquid")!;
    const hidden = await render(bundle.file, bundle.productId, { ...bundle.offer, title: NAME, hideTitle: true });
    expect(hidden).toContain(NAME);
  });

  test("everywhere else the name is gone from the page, apart from the labels screen readers use", async () => {
    for (const { file, productId, offer } of offers.filter((entry) => entry.file !== "bb_bundle.liquid")) {
      const hidden = await render(file, productId, { ...offer, title: NAME, hideTitle: true });
      expect(hidden.replace(/aria-label="[^"]*"/g, ""), file).not.toContain(NAME);
    }
  });
});
