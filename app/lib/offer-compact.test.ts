import { describe, expect, test } from "vitest";
import { byteLength, CapacityError, compileOffers, MAX_SHARDS, offersForFunction, packOffer, parseShards, SHARD_BYTES, unpackOffer } from "./offer-compact";
import { cleanOffers } from "./offers";
import type { Offer } from "./offers";

const P = (n: number) => `gid://shopify/Product/${8000000000000 + n}`;

/** One offer of every type, with non-default values in every field the Function uses. */
const everyType: Record<string, unknown>[] = [
  {
    id: "q1",
    type: "quantity",
    title: "Buy more",
    productIds: [P(1), P(2)],
    tiers: [
      { quantity: 2, kind: "percent", value: 10 },
      { quantity: 3, kind: "amount", value: 2.5 },
      { quantity: 4, kind: "fixed_price", value: 30 },
      { quantity: 5, kind: "none", value: 0 },
    ],
    priority: 5,
    schedule: { start: "2026-12-01", end: "2026-12-31" },
    conditions: { minSubtotal: 25.5, minQuantity: 2, firstOrderOnly: true, countries: ["US", "CA"] },
  },
  { id: "b1", type: "bundle", title: "Pair", items: [{ productId: P(1), quantity: 2 }, { productId: P(2), quantity: 1 }], anchorProductId: P(2), kind: "fixed_price", value: 40 },
  { id: "g1", type: "bogo", title: "BOGO", buyProductIds: [P(1)], buyQuantity: 2, getProductIds: [P(3)], getQuantity: 1, reward: { kind: "percent", value: 50 }, limit: 3 },
  { id: "g2", type: "bogo", title: "Same pool", buyProductIds: [P(1)], buyQuantity: 1, getProductIds: [], getQuantity: 1, reward: { kind: "free", value: 0 } },
  { id: "m1", type: "mix_match", title: "Mix", productIds: [P(1), P(2), P(3)], choose: 3, kind: "percent", value: 15 },
  { id: "f1", type: "fbt", title: "Together", mainProductId: P(1), productIds: [P(2), P(3)], kind: "amount", value: 4 },
  { id: "x1", type: "gift", title: "Gift", giftProductId: P(9), quantity: 2, trigger: { kind: "quantity", value: 4 } },
  { id: "u1", type: "checkbox_upsell", title: "Box", hostProductIds: [P(1)], productId: P(8), reward: { kind: "fixed_price", value: 3 } },
];

/** The fields the Function actually prices with: the packed form keeps these and drops display-only ones. */
function pricing(offer: Offer): unknown {
  const { badge, timerMinutes, combine, ...rest } = offer as Offer & { badge?: string; timerMinutes?: number };
  void badge;
  void timerMinutes;
  void combine;
  if (rest.type === "quantity") return { ...rest, tiers: rest.tiers.map((tier) => ({ ...tier, label: "" })) };
  if (rest.type === "checkbox_upsell") return { ...rest, label: rest.title };
  return rest;
}

describe("packOffer and unpackOffer", () => {
  test("every offer type survives packing with every priced field intact", () => {
    const config = cleanOffers({ offers: everyType });
    expect(config.offers).toHaveLength(everyType.length);
    for (const offer of config.offers) {
      const back = unpackOffer(packOffer(offer));
      expect(back, offer.id).not.toBeNull();
      expect(pricing(back!)).toEqual(pricing(offer));
    }
  });

  test("a packed offer is far smaller than the full one", () => {
    const [quantity] = cleanOffers({ offers: [everyType[0]] }).offers;
    expect(byteLength(JSON.stringify(packOffer(quantity!)))).toBeLessThan(byteLength(JSON.stringify(quantity)) / 2);
  });

  test("the product ids are stored without the long prefix", () => {
    const [quantity] = cleanOffers({ offers: [everyType[0]] }).offers;
    expect(JSON.stringify(packOffer(quantity!))).not.toContain("gid://");
  });

  test("garbage unpacks to nothing instead of throwing", () => {
    for (const garbage of [null, 5, "x", [], {}, { t: "zz" }, { t: "q", i: "a", n: "b", r: [], a: [] }]) {
      expect(unpackOffer(garbage)).toBeNull();
    }
  });
});

describe("compileOffers", () => {
  test("always returns the full number of shards, each within the size limit", () => {
    const shards = compileOffers(cleanOffers({ offers: everyType }));
    expect(shards).toHaveLength(MAX_SHARDS);
    for (const shard of shards) expect(byteLength(shard)).toBeLessThanOrEqual(SHARD_BYTES);
  });

  test("only switched-on offers are written", () => {
    const config = cleanOffers({ offers: [everyType[0], { ...everyType[1], enabled: false }] });
    const back = parseShards(compileOffers(config));
    expect(back.offers.map((offer) => offer.id)).toEqual(["q1"]);
  });

  test("fifty typical offers fit in the shards, where one metafield was over the 10,000-byte limit", () => {
    const fifty = Array.from({ length: 50 }, (_, i) => ({
      id: `o${i}`,
      type: "quantity",
      title: `Buy more save more ${i}`,
      productIds: [P(i * 10), P(i * 10 + 1), P(i * 10 + 2)],
      tiers: [
        { quantity: 2, kind: "percent", value: 10 },
        { quantity: 3, kind: "percent", value: 15 },
        { quantity: 5, kind: "percent", value: 20 },
      ],
      badge: "Most popular",
    }));
    const config = cleanOffers({ offers: fifty });
    expect(byteLength(JSON.stringify(config))).toBeGreaterThan(10000);
    const shards = compileOffers(config);
    expect(parseShards(shards).offers).toHaveLength(50);
    for (const shard of shards) expect(byteLength(shard)).toBeLessThanOrEqual(SHARD_BYTES);
  });

  test("offers that cannot fit are refused with a message, never dropped", () => {
    const huge = Array.from({ length: 50 }, (_, i) => ({
      id: `h${i}`,
      type: "quantity",
      title: `Big ${i}`,
      productIds: Array.from({ length: 100 }, (_, k) => P(i * 1000 + k)),
      tiers: [{ quantity: 2, kind: "percent", value: 10 }],
    }));
    expect(() => compileOffers(cleanOffers({ offers: huge }))).toThrow(CapacityError);
    expect(() => compileOffers(cleanOffers({ offers: huge }))).toThrow(/too many active offers/);
  });

  test("order is kept across shards", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `o${i}`,
      type: "quantity",
      title: "T",
      productIds: Array.from({ length: 20 }, (_, k) => P(i * 100 + k)),
      tiers: [{ quantity: 2, kind: "percent", value: 10 }],
    }));
    const config = cleanOffers({ offers: many });
    expect(parseShards(compileOffers(config)).offers.map((offer) => offer.id)).toEqual(config.offers.map((offer) => offer.id));
  });
});

describe("parseShards and offersForFunction", () => {
  const config = cleanOffers({ offers: [everyType[0]] });

  test("reads shards as parsed JSON or as text, and skips damaged ones", () => {
    const [first] = compileOffers(config);
    expect(parseShards([JSON.parse(first!), "not json", null, 7, { o: "x" }]).offers).toHaveLength(1);
    expect(parseShards([first!]).offers).toHaveLength(1);
  });

  test("the same offer in two shards is used once", () => {
    const [first] = compileOffers(config);
    expect(parseShards([first, first]).offers).toHaveLength(1);
  });

  test("uses the shards when there are any, and the older single setting only when there are none", () => {
    const legacy = { v: 1, offers: [everyType[1]] };
    expect(offersForFunction(compileOffers(config), legacy).offers.map((offer) => offer.id)).toEqual(["q1"]);
    expect(offersForFunction([null, null, null, null], legacy).offers.map((offer) => offer.id)).toEqual(["b1"]);
    expect(offersForFunction([null, null, null, null], null).offers).toEqual([]);
  });

  test("shards that exist but hold no offers mean no discount, not a fall back to stale data", () => {
    const empty = compileOffers({ v: 2, offers: [] });
    expect(offersForFunction(empty, { v: 1, offers: [everyType[1]] }).offers).toEqual([]);
  });
});
