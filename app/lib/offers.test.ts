import { describe, expect, test } from "vitest";
import {
  LIMITS,
  badgedTier,
  bestTier,
  cleanOffer,
  cleanOffers,
  cleanTiers,
  offerProblems,
  productNumber,
  tierLabel,
  messageIndex,
  offerMessages,
} from "./offers";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";
const P3 = "gid://shopify/Product/3";

const quantity = (extra: Record<string, unknown> = {}) => ({
  id: "q1",
  type: "quantity",
  title: "Buy more",
  productIds: [P1],
  tiers: [{ quantity: 2, kind: "percent", value: 10 }],
  ...extra,
});

const bundle = (extra: Record<string, unknown> = {}) => ({
  id: "b1",
  type: "bundle",
  title: "Pair",
  items: [
    { productId: P1, quantity: 1 },
    { productId: P2, quantity: 1 },
  ],
  kind: "percent",
  value: 15,
  ...extra,
});

describe("cleanTiers", () => {
  test("sorts by quantity, keeps one tier for each quantity, and drops bad ones", () => {
    const tiers = cleanTiers([
      { quantity: 5, kind: "percent", value: 20 },
      { quantity: 2, kind: "percent", value: 5 },
      { quantity: 2, kind: "percent", value: 8 },
      { quantity: 1, kind: "percent", value: 50 },
      { quantity: 3, kind: "percent", value: 0 },
      { quantity: 3, kind: "weird", value: 5 },
      { quantity: 4, kind: "percent", value: 101 },
      "nope",
    ]);
    expect(tiers).toEqual([
      { quantity: 2, kind: "percent", value: 8, label: "", badge: "", badgeColor: "" },
      { quantity: 5, kind: "percent", value: 20, label: "", badge: "", badgeColor: "" },
    ]);
  });

  test("an amount keeps its cents, and a number typed as text still counts", () => {
    expect(cleanTiers([{ quantity: "3", kind: "amount", value: "2.499" }])).toEqual([
      { quantity: 3, kind: "amount", value: 2.5, label: "", badge: "", badgeColor: "" },
    ]);
  });

  test("a pack keeps its own badge text, trimmed and cut to the badge length; no text means no badge", () => {
    const tiers = cleanTiers([
      { quantity: 2, kind: "percent", value: 10, badge: "  Most popular " },
      { quantity: 3, kind: "percent", value: 15, badge: "x".repeat(LIMITS.badge + 20) },
      { quantity: 4, kind: "percent", value: 20, badge: 42 },
      { quantity: 5, kind: "percent", value: 25 },
    ]);
    expect(tiers.map((tier) => tier.badge)).toEqual(["Most popular", "x".repeat(LIMITS.badge), "", ""]);
  });

  test("a pack keeps its badge colour only when it is #rrggbb, in lower case; anything else means the default", () => {
    const tiers = cleanTiers([
      { quantity: 2, kind: "percent", value: 10, badgeColor: " #F5B83D " },
      { quantity: 3, kind: "percent", value: 15, badgeColor: "red" },
      { quantity: 4, kind: "percent", value: 20, badgeColor: "#fff" },
      { quantity: 5, kind: "percent", value: 25, badgeColor: 7 },
      { quantity: 6, kind: "percent", value: 30 },
    ]);
    expect(tiers.map((tier) => tier.badgeColor)).toEqual(["#f5b83d", "", "", "", ""]);
  });

  test("never more than the top number of tiers", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ quantity: i + 2, kind: "percent", value: 5 }));
    expect(cleanTiers(many)).toHaveLength(LIMITS.tiers);
  });
});

describe("cleanOffer", () => {
  test("keeps a good quantity offer and a good bundle", () => {
    expect(cleanOffer(quantity())).toMatchObject({ type: "quantity", enabled: true, productIds: [P1] });
    expect(cleanOffer(bundle())).toMatchObject({ type: "bundle", kind: "percent", value: 15 });
  });

  test("drops an offer with no name, no products, no tier, or a bundle with one product", () => {
    expect(cleanOffer(quantity({ title: "  " }))).toBeNull();
    expect(cleanOffer(quantity({ productIds: [] }))).toBeNull();
    expect(cleanOffer(quantity({ productIds: ["not-a-product"] }))).toBeNull();
    expect(cleanOffer(quantity({ tiers: [] }))).toBeNull();
    expect(cleanOffer(bundle({ items: [{ productId: P1, quantity: 1 }] }))).toBeNull();
    expect(cleanOffer(bundle({ value: 0 }))).toBeNull();
    expect(cleanOffer({ id: "x", type: "other", title: "T" })).toBeNull();
  });

  test("a bundle counts each product once", () => {
    const offer = cleanOffer(
      bundle({ items: [{ productId: P1, quantity: 1 }, { productId: P1, quantity: 2 }, { productId: P2, quantity: 1 }] }),
    );
    expect(offer).toMatchObject({ items: [{ productId: P1, quantity: 2 }, { productId: P2, quantity: 1 }] });
  });

  test("only an offer switched off is off", () => {
    expect(cleanOffer(quantity({ enabled: false }))).toMatchObject({ enabled: false });
    expect(cleanOffer(quantity({ enabled: undefined }))).toMatchObject({ enabled: true });
  });

  test("an id that could break a page is refused", () => {
    expect(cleanOffer(quantity({ id: '"><script>' }))).toBeNull();
  });
});

describe("the pack that carries the badge", () => {
  const tiers = [
    { quantity: 2, kind: "percent", value: 10 },
    { quantity: 4, kind: "percent", value: 20 },
    { quantity: 6, kind: "percent", value: 30 },
  ];

  test("is kept when it is one of the packs", () => {
    expect(cleanOffer(quantity({ tiers, badgeQuantity: 4 }))).toMatchObject({ badgeQuantity: 4 });
  });

  test("goes back to the best pack (0) when no pack has that quantity, or the value is unreadable", () => {
    expect(cleanOffer(quantity({ tiers, badgeQuantity: 5 }))).toMatchObject({ badgeQuantity: 0 });
    expect(cleanOffer(quantity({ tiers, badgeQuantity: "soon" }))).toMatchObject({ badgeQuantity: 0 });
    expect(cleanOffer(quantity({ tiers }))).toMatchObject({ badgeQuantity: 0 });
  });

  test("a number typed as text still counts", () => {
    expect(cleanOffer(quantity({ tiers, badgeQuantity: "2" }))).toMatchObject({ badgeQuantity: 2 });
  });

  test("the main badge keeps its colour when it is #rrggbb, and has none (the default) otherwise", () => {
    expect(cleanOffer(quantity({ tiers, badgeColor: "#2563EB" }))).toMatchObject({ badgeColor: "#2563eb" });
    for (const bad of ["blue", "#fff", "", 5, undefined]) expect(cleanOffer(quantity({ tiers, badgeColor: bad })), String(bad)).toMatchObject({ badgeColor: "" });
  });

  test("badgedTier finds the pack, and falls back to the last one for an older offer or a pack that was removed", () => {
    const clean = cleanTiers(tiers);
    expect(badgedTier(clean, 4)).toBe(1);
    expect(badgedTier(clean, 2)).toBe(0);
    expect(badgedTier(clean, 0)).toBe(2);
    expect(badgedTier(clean, undefined)).toBe(2);
    expect(badgedTier(clean, 9)).toBe(2);
    expect(badgedTier([], 4)).toBe(-1);
  });
});

describe("hiding the offer name", () => {
  test("is kept only when it is turned on, so older offers are unchanged", () => {
    expect(cleanOffer(quantity({ hideTitle: true }))).toMatchObject({ hideTitle: true });
    expect(cleanOffer(quantity())).not.toHaveProperty("hideTitle");
    expect(cleanOffer(quantity({ hideTitle: false }))).not.toHaveProperty("hideTitle");
    expect(cleanOffer(quantity({ hideTitle: "yes" }))).not.toHaveProperty("hideTitle");
  });

  test("works for every kind of offer", () => {
    expect(cleanOffer(bundle({ hideTitle: true }))).toMatchObject({ hideTitle: true });
  });
});

describe("hiding the theme's own size and quantity pickers", () => {
  test("is kept only when it is turned on, so older offers are unchanged", () => {
    expect(cleanOffer(quantity({ hideThemePickers: true }))).toMatchObject({ hideThemePickers: true });
    expect(cleanOffer(quantity())).not.toHaveProperty("hideThemePickers");
    expect(cleanOffer(quantity({ hideThemePickers: false }))).not.toHaveProperty("hideThemePickers");
    expect(cleanOffer(quantity({ hideThemePickers: "yes" }))).not.toHaveProperty("hideThemePickers");
  });

  test("belongs to quantity offers, which are the ones with a size picker for every pack", () => {
    expect(cleanOffer(bundle({ hideThemePickers: true }))).not.toHaveProperty("hideThemePickers");
  });
});

describe("cleanOffers", () => {
  test("reads saved text, and an empty set from anything unreadable", () => {
    expect(cleanOffers(JSON.stringify({ v: 1, offers: [quantity()] })).offers).toHaveLength(1);
    expect(cleanOffers("not json")).toEqual({ v: 2, offers: [] });
    expect(cleanOffers(null)).toEqual({ v: 2, offers: [] });
    expect(cleanOffers({ offers: "x" })).toEqual({ v: 2, offers: [] });
  });

  test("drops repeated ids, so one id is one offer", () => {
    const set = cleanOffers({ offers: [quantity(), quantity({ title: "Again" })] });
    expect(set.offers).toHaveLength(1);
    expect(set.offers[0]!.title).toBe("Buy more");
  });

  test("one damaged offer does not take the others with it", () => {
    const set = cleanOffers({ offers: [{ id: "bad" }, quantity()] });
    expect(set.offers.map((offer) => offer.id)).toEqual(["q1"]);
  });
});

describe("offerProblems", () => {
  test("is empty for a good offer", () => {
    expect(offerProblems(quantity())).toEqual([]);
    expect(offerProblems(bundle())).toEqual([]);
  });

  test("says what to fix, in plain words", () => {
    expect(offerProblems(quantity({ title: "", productIds: [], tiers: [] }))).toEqual([
      "Give the offer a name.",
      "Choose at least one product or collection.",
      "Add at least one tier: a quantity of 2 or more, and a discount.",
    ]);
    expect(offerProblems(bundle({ items: [], value: 0 }))).toEqual([
      "A bundle needs at least two different products.",
      "Enter a valid discount for the bundle.",
    ]);
    expect(offerProblems({ title: "T", type: "other" })).toEqual(["Choose the type of offer."]);
  });
});

describe("bestTier", () => {
  const tiers = cleanTiers([
    { quantity: 2, kind: "percent", value: 5 },
    { quantity: 4, kind: "percent", value: 10 },
  ]);

  test("the highest tier the quantity reaches", () => {
    expect(bestTier(tiers, 1)).toBeNull();
    expect(bestTier(tiers, 2)?.value).toBe(5);
    expect(bestTier(tiers, 3)?.value).toBe(5);
    expect(bestTier(tiers, 4)?.value).toBe(10);
    expect(bestTier(tiers, 40)?.value).toBe(10);
  });
});

describe("tierLabel and productNumber", () => {
  test("words for a tier", () => {
    expect(tierLabel({ quantity: 3, kind: "percent", value: 15, label: "", badge: "", badgeColor: "" })).toBe("Buy 3, save 15%");
    expect(tierLabel({ quantity: 2, kind: "amount", value: 5, label: "", badge: "", badgeColor: "" }, (n) => `$${n.toFixed(2)}`)).toBe(
      "Buy 2, save $5.00 each",
    );
  });

  test("the number at the end of a product id", () => {
    expect(productNumber(P3)).toBe("3");
    expect(productNumber("gid://shopify/Product/x")).toBeNull();
  });
});

describe("the texts an order records for a discount", () => {
  const offer = (raw: Record<string, unknown>) => {
    const cleaned = cleanOffer(raw);
    if (!cleaned) throw new Error("test offer was dropped");
    return cleaned;
  };

  test("a quantity offer has one text per tier, a bundle has its title", () => {
    const q = offer(quantity({ tiers: [{ quantity: 2, kind: "percent", value: 10 }, { quantity: 4, kind: "percent", value: 20 }] }));
    expect(offerMessages(q)).toEqual(["Buy 2, save 10%", "Buy 4, save 20%"]);
    expect(offerMessages(offer(bundle()))).toEqual(["Pair"]);
  });

  test("the index is lower case, points at the offer, and the first offer keeps a shared text", () => {
    const first = offer(quantity({ id: "q1", tiers: [{ quantity: 4, kind: "percent", value: 20 }] }));
    const second = offer(quantity({ id: "q2", tiers: [{ quantity: 4, kind: "percent", value: 20 }, { quantity: 6, kind: "percent", value: 30 }] }));
    expect(messageIndex([first, second])).toEqual({ "buy 4, save 20%": "q1", "buy 6, save 30%": "q2" });
    expect(messageIndex([])).toEqual({});
  });
});

describe("an offer saved with the old countdown", () => {
  test("loses it when cleaned, so no fake expiry is kept or shown", () => {
    const saved = { ...quantity(), timerMinutes: 15 };
    expect(cleanOffer(saved)).not.toHaveProperty("timerMinutes");
  });
});
