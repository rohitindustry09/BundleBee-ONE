import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { checkInput } from "../app/lib/offer-form";
import { cleanOffers } from "../app/lib/offers";

const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
// liquidjs hands keyword arguments over as [name, value] pairs
liquid.registerFilter("t", (key: string, pair?: [string, unknown]) => `${key}${pair ? JSON.stringify({ [pair[0]]: pair[1] }) : ""}`);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);

const template = readFileSync(resolve(__dirname, "../extensions/bundle-picker/snippets/bb_gift.liquid"), "utf8");
const P = (n: number) => `gid://shopify/Product/${n}`;
const C = (n: number) => `gid://shopify/Collection/${n}`;
const gift = (extra: Record<string, unknown> = {}) => ({
  id: "g1",
  type: "gift",
  title: "",
  enabled: true,
  giftProductId: P(9),
  quantity: 1,
  trigger: { kind: "quantity", value: 1 },
  showOn: { kind: "all", collectionIds: [], productIds: [] },
  ...extra,
});
const giftInfo = (available = true) => ({ [P(9)]: { id: P(9), title: "Gift Card", handle: "gift-card", image: "https://cdn/g.png", variantId: "90", priceCents: 1000, available } });

async function render(offer: unknown, options: { productId?: number; collections?: number[]; available?: boolean } = {}) {
  return liquid.parseAndRender(template, {
    product: { id: options.productId ?? 1, collections: (options.collections ?? []).map((id) => ({ id })) },
    offers: { v: 2, offers: [offer] },
    products: giftInfo(options.available ?? true),
    all_products: {},
    uid: "u",
  });
}

describe("the free gift card on a product page", () => {
  test("with any purchase it shows the gift, its picture and 'free', with no number to reach", async () => {
    const html = await render(gift());
    expect(html).toContain("Gift Card");
    expect(html).toContain("https://cdn/g.png");
    expect(html).toContain("bundlebee.gift_rule_any");
    expect(html).toContain("bundlebee.gift_heading");
  });

  test("says what the cart must reach for a cart-total or item-count gift", async () => {
    expect(await render(gift({ trigger: { kind: "subtotal", value: 75 } }))).toContain('{"amount":"$75.00"}');
    expect(await render(gift({ trigger: { kind: "quantity", value: 3 } }))).toContain('{"count":3}');
  });

  test("an older gift with no 'show on' shows on every product", async () => {
    const older = { ...gift() } as Record<string, unknown>;
    delete older.showOn;
    expect(await render(older)).toContain("Gift Card");
  });

  test("shows only on the chosen products", async () => {
    const offer = gift({ showOn: { kind: "products", collectionIds: [], productIds: [P(5)] } });
    expect(await render(offer, { productId: 5 })).toContain("Gift Card");
    expect(await render(offer, { productId: 6 })).not.toContain("Gift Card");
  });

  test("shows only on products in the chosen collections", async () => {
    const offer = gift({ showOn: { kind: "collections", collectionIds: [C(7)], productIds: [] } });
    expect(await render(offer, { collections: [3, 7] })).toContain("Gift Card");
    expect(await render(offer, { collections: [3] })).not.toContain("Gift Card");
    expect(await render(offer, { collections: [] })).not.toContain("Gift Card");
  });

  test("shows nothing for a paused gift or one that cannot be bought", async () => {
    expect((await render(gift({ enabled: false }))).trim()).toBe("");
    expect((await render(gift(), { available: false })).trim()).toBe("");
  });
});

describe("progressive gifts on a product page", () => {
  const second = { [P(8)]: { id: P(8), title: "Bigger Gift", handle: "bigger-gift", image: "", variantId: "80", priceCents: 2000, available: true } };
  const tiers = [{ giftProductId: P(8), quantity: 1, trigger: { kind: "subtotal", value: 100 } }];
  const renderWith = (offer: unknown, products: Record<string, unknown>) =>
    liquid.parseAndRender(template, { product: { id: 1, collections: [] }, offers: { v: 2, offers: [offer] }, products, all_products: {}, uid: "u" });

  test("every gift of the offer gets its own card, each saying how to get it", async () => {
    const html = await renderWith(gift({ trigger: { kind: "subtotal", value: 50 }, tiers }), { ...giftInfo(), ...second });
    expect(html.match(/bundlebee-gift__card/g)).toHaveLength(2);
    expect(html).toContain("Gift Card");
    expect(html).toContain("Bigger Gift");
    expect(html).toContain('{"amount":"$50.00"}');
    expect(html).toContain('{"amount":"$100.00"}');
  });

  test("a gift that cannot be bought is left out and the others still show", async () => {
    const out = { [P(8)]: { ...second[P(8)], available: false } };
    const html = await renderWith(gift({ tiers }), { ...giftInfo(), ...out });
    expect(html.match(/bundlebee-gift__card/g)).toHaveLength(1);
  });
});

describe("saving a gift offer", () => {
  const input = (extra: Record<string, unknown> = {}) => ({ id: "o1", enabled: true, type: "gift", title: "Free gift", giftProductId: P(9), quantity: 1, trigger: { kind: "quantity", value: 1 }, ...extra });

  test("needs only the gift product: any purchase, every product page", () => {
    const checked = checkInput(input());
    expect("offer" in checked && checked.offer.type === "gift" && checked.offer.showOn).toEqual({ kind: "all", collectionIds: [], productIds: [] });
  });

  test("keeps the chosen collections and drops anything that is not a collection id", () => {
    const checked = checkInput(input({ showOn: { kind: "collections", collectionIds: [C(7), "nonsense", P(1)] } }));
    expect("offer" in checked && checked.offer.type === "gift" && checked.offer.showOn).toMatchObject({ kind: "collections", collectionIds: [C(7)] });
  });

  test("asks to choose collections when 'collections' is picked with none", () => {
    const checked = checkInput(input({ showOn: { kind: "collections", collectionIds: [] } }));
    expect("problems" in checked && checked.problems.join(" ")).toContain("collections");
  });

  test("a saved older gift gains the default 'show on'", () => {
    const [offer] = cleanOffers({ offers: [input({ id: "o1", enabled: true })] }).offers;
    expect(offer && offer.type === "gift" && offer.showOn.kind).toBe("all");
  });
});
