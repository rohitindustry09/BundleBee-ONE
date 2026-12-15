import { describe, expect, test } from "vitest";
import { calcDiscounts } from "../app/lib/offer-math";
import type { CartLine } from "../app/lib/offer-math";
import { compileOffers, parseShards } from "../app/lib/offer-compact";
import { checkInput } from "../app/lib/offer-form";
import { cleanOffers, giftsOf } from "../app/lib/offers";
import type { GiftOffer } from "../app/lib/offers";

const P = (n: number) => `gid://shopify/Product/${n}`;
const progressive = (extra: Record<string, unknown> = {}) => ({
  id: "g1",
  type: "gift",
  title: "Gifts",
  enabled: true,
  giftProductId: P(8),
  quantity: 1,
  trigger: { kind: "subtotal", value: 50 },
  tiers: [{ giftProductId: P(9), quantity: 1, trigger: { kind: "subtotal", value: 100 } }],
  ...extra,
});

/** A $30 line n times, plus the gifts that are in the cart (carrying the offer's reference). */
function cart(paidLines: number, gifts: number[]): CartLine[] {
  return [
    { id: "paid", productId: P(1), quantity: paidLines, unit: 30 },
    ...gifts.map((product) => ({ id: `gift${product}`, productId: P(product), quantity: 1, unit: 10, ref: "g1" })),
  ];
}
const free = (lines: CartLine[]) => calcDiscounts(lines, cleanOffers({ offers: [progressive()] })).map((candidate) => candidate.lineId).sort();

describe("progressive gifts", () => {
  test("the first gift is free once its level is reached, the second only at its own level", () => {
    expect(free(cart(1, [8, 9]))).toEqual([]); // $30: neither
    expect(free(cart(2, [8, 9]))).toEqual(["gift8"]); // $60: the first
    expect(free(cart(4, [8, 9]))).toEqual(["gift8", "gift9"]); // $120: both
  });

  test("a gift that is in the cart but not earned yet is not free", () => {
    expect(free(cart(1, [9]))).toEqual([]);
  });

  test("the gifts themselves do not count toward the amount that unlocks them", () => {
    // $30 paid plus two $10 gifts is $50 on the screen, but only $30 is paid
    expect(free(cart(1, [8, 9]))).toEqual([]);
  });

  test("survives the compact form the checkout Function reads", () => {
    const config = cleanOffers({ offers: [progressive()] });
    const back = parseShards(compileOffers(config)).offers[0] as GiftOffer;
    expect(giftsOf(back)).toEqual(giftsOf(config.offers[0] as GiftOffer));
    expect(giftsOf(back)).toHaveLength(2);
  });

  test("an older gift offer has no extra gifts", () => {
    const older = { ...progressive() } as Record<string, unknown>;
    delete older.tiers;
    expect((cleanOffers({ offers: [older] }).offers[0] as GiftOffer).tiers).toEqual([]);
  });

  test("saving: an unreadable extra gift is called out by number, and at most three extras are allowed", () => {
    const input = (tiers: unknown[]) => ({ ...progressive(), tiers });
    const bad = checkInput(input([{ giftProductId: "", quantity: 1, trigger: { kind: "subtotal", value: 100 } }]));
    expect("problems" in bad && bad.problems.join(" ")).toContain("Gift 2");
    const tier = (n: number) => ({ giftProductId: P(n), quantity: 1, trigger: { kind: "subtotal", value: 100 + n } });
    const many = checkInput(input([tier(11), tier(12), tier(13), tier(14)]));
    expect("problems" in many && many.problems.join(" ")).toContain("at most");
    const fine = checkInput(input([tier(11), tier(12)]));
    expect("offer" in fine && (fine.offer as GiftOffer).tiers).toHaveLength(2);
  });
});
