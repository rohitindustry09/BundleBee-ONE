import { readFileSync } from "node:fs";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { calcDiscounts, offersForProduct } from "../app/lib/offer-math";
import type { CartLine } from "../app/lib/offer-math";
import { packOffer, unpackOffer } from "../app/lib/offer-compact";
import { checkInput } from "../app/lib/offer-form";
import { cleanOffers, collectionIdsOf } from "../app/lib/offers";
import type { Offer } from "../app/lib/offers";

const P = (n: number) => `gid://shopify/Product/${n}`;
const C = (n: number) => `gid://shopify/Collection/${n}`;
const line = (id: string, productId: string, quantity: number, unit: number, collections: string[] = []): CartLine => ({ id, productId, quantity, unit, collections });

const quantity = (extra: Record<string, unknown> = {}) => ({
  id: "q1",
  type: "quantity",
  title: "Summer",
  productIds: [],
  collectionIds: [C(7)],
  tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }],
  ...extra,
});
const bogo = (extra: Record<string, unknown> = {}) => ({
  id: "g1",
  type: "bogo",
  title: "Buy 1 get 1",
  buyProductIds: [],
  buyCollectionIds: [C(7)],
  buyQuantity: 1,
  getProductIds: [],
  getQuantity: 1,
  reward: { kind: "free", value: 0 },
  ...extra,
});
const config = (...offers: Record<string, unknown>[]) => cleanOffers({ offers });

describe("offers for a collection", () => {
  test("a quantity break needs a product or a collection, either is enough", () => {
    expect("offer" in checkInput({ ...quantity(), productIds: [P(1)], collectionIds: [] })).toBe(true);
    expect("offer" in checkInput(quantity())).toBe(true);
    const none = checkInput({ ...quantity(), collectionIds: [] });
    expect("problems" in none && none.problems.join(" ")).toContain("product or collection");
  });

  test("only real collection ids are kept, and no more than the limit", () => {
    const many = Array.from({ length: 15 }, (_, index) => C(index + 1));
    const [offer] = config(quantity({ collectionIds: [...many, "nonsense", P(1)] })).offers;
    expect(offer?.type === "quantity" && offer.collectionIds).toEqual(many.slice(0, 10));
  });

  test("a quantity break discounts every product in the collection together", () => {
    const lines = [line("a", P(1), 1, 10, [C(7)]), line("b", P(2), 1, 20, [C(7)]), line("c", P(3), 1, 30)];
    const result = calcDiscounts(lines, config(quantity()), {});
    expect(result.map((candidate) => candidate.lineId).sort()).toEqual(["a", "b"]);
    expect(result.every((candidate) => candidate.kind === "percent" && candidate.value === 10)).toBe(true);
  });

  test("a product outside the collection is left alone, and one listed by id still counts", () => {
    const lines = [line("a", P(1), 1, 10, [C(7)]), line("c", P(3), 2, 30), line("d", P(4), 1, 5)];
    const result = calcDiscounts(lines, config(quantity({ productIds: [P(4)] })), {});
    expect(result.map((candidate) => candidate.lineId).sort()).toEqual(["a", "d"]);
  });

  test("buy one get one free works across the collection: the cheapest is free", () => {
    const lines = [line("a", P(1), 1, 10, [C(7)]), line("b", P(2), 1, 20, [C(7)])];
    const result = calcDiscounts(lines, config(bogo()), {});
    expect(result).toHaveLength(1);
    expect(result[0]!.lineId).toBe("a");
  });

  test("the storefront finds the offers for a product by its collections", () => {
    const offers = config(quantity(), bogo());
    expect(offersForProduct(offers, P(1), [C(7)]).map((offer) => offer.id)).toEqual(["q1", "g1"]);
    expect(offersForProduct(offers, P(1), [C(8)])).toEqual([]);
  });

  test("collections survive the compact format the Function reads", () => {
    for (const offer of config(quantity(), bogo()).offers) {
      expect(unpackOffer(packOffer(offer))).toEqual(offer);
    }
  });

  test("the Function is told every collection the active offers use, once", () => {
    const offers: Offer[] = config(quantity(), bogo({ buyCollectionIds: [C(7), C(9)] }), quantity({ id: "q2", enabled: false, collectionIds: [C(5)] })).offers;
    expect(collectionIdsOf(offers.filter((offer) => offer.enabled))).toEqual([C(7), C(9)]);
  });
});

describe("the product page", () => {
  const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
  liquid.registerFilter("t", (key: string) => key);
  liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
  liquid.registerFilter("handleize", (value: string) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  const template = readFileSync(`${__dirname}/../extensions/bundle-picker/snippets/bb_quantity.liquid`, "utf8");
  const render = (collections: number[]) =>
    liquid.parseAndRender(template, {
      product: { id: 1, variants: [{ id: 1, price: 2000 }], selected_or_first_available_variant: { id: 1, price: 2000 }, collections: collections.map((id) => ({ id })) },
      offers: { v: 2, offers: [config(quantity()).offers[0]] },
      uid: "u",
    });

  test("a quantity break for a collection shows on a product in it", async () => {
    expect(await render([3, 7])).toContain("bundlebee-offer");
  });

  test("and not on a product outside it", async () => {
    expect((await render([3])).trim()).toBe("");
  });
});
