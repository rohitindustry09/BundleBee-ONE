import { describe, expect, test } from "vitest";
import { DiscountClass } from "../generated/api";
import type { CartInput } from "../generated/api";
import { cartLinesDiscountsGenerateRun } from "../src/cart_lines_discounts_generate_run";
import { compileOffers } from "../../../app/lib/offer-compact";
import { cleanOffers } from "../../../app/lib/offers";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";
const P9 = "gid://shopify/Product/9";

const line = (id: string, product: string, quantity: number, price: string, ref?: string) => ({
  id,
  quantity,
  attribute: ref ? { value: ref } : null,
  merchandise: { __typename: "ProductVariant" as const, product: { id: product } },
  cost: { amountPerQuantity: { amount: price } },
});

// The older single-setting format still works until the merchant saves once.
const offers = {
  v: 1,
  offers: [
    {
      id: "q1",
      type: "quantity",
      title: "Buy more",
      productIds: [P1],
      tiers: [{ quantity: 2, kind: "percent", value: 10 }],
    },
    {
      id: "b1",
      type: "bundle",
      title: "Pair",
      items: [
        { productId: P1, quantity: 1 },
        { productId: P2, quantity: 1 },
      ],
      kind: "amount",
      value: 5,
    },
  ],
};

interface CartOptions {
  legacy?: unknown;
  shards?: unknown[];
  classes?: DiscountClass[];
  date?: string;
  country?: string;
  rate?: string;
  ordersCount?: number | null;
}

const cart = (lines: ReturnType<typeof line>[], options: CartOptions = {}): CartInput => {
  const shards = options.shards ?? [];
  const legacy = "legacy" in options ? options.legacy : offers;
  return {
    presentmentCurrencyRate: options.rate ?? "1.0",
    localization: { country: { isoCode: options.country ?? "US" } },
    shop: { localTime: { date: options.date ?? "2026-12-15" } },
    cart: {
      lines,
      buyerIdentity: options.ordersCount === undefined || options.ordersCount === null ? null : { customer: { numberOfOrders: options.ordersCount } },
    },
    discount: {
      discountClasses: options.classes ?? [DiscountClass.Product],
      legacy: legacy === null ? null : { jsonValue: legacy },
      shard0: shards[0] === undefined ? null : { jsonValue: shards[0] },
      shard1: shards[1] === undefined ? null : { jsonValue: shards[1] },
      shard2: shards[2] === undefined ? null : { jsonValue: shards[2] },
      shard3: shards[3] === undefined ? null : { jsonValue: shards[3] },
    },
  } as unknown as CartInput;
};

const candidatesOf = (result: ReturnType<typeof cartLinesDiscountsGenerateRun>) =>
  result.operations.flatMap((operation) => operation.productDiscountsAdd?.candidates ?? []);

describe("the discount Function", () => {
  test("gives a quantity break as a percentage on the line's items", () => {
    const result = cartLinesDiscountsGenerateRun(cart([line("a", P1, 3, "10.00")]));
    expect(candidatesOf(result)).toEqual([
      {
        targets: [{ cartLine: { id: "a", quantity: 3 } }],
        message: "Buy 2, save 10%",
        value: { percentage: { value: "10" } },
      },
    ]);
  });

  test("gives a bundle's amount shared across its lines, as a total for those items", () => {
    const result = cartLinesDiscountsGenerateRun(cart([line("a", P1, 1, "10.00"), line("b", P2, 1, "20.00")]));
    const candidates = candidatesOf(result);
    expect(candidates).toHaveLength(2);
    expect(candidates.every((candidate) => candidate.value.fixedAmount?.appliesToEachItem === false)).toBe(true);
    const total = candidates.reduce((sum, candidate) => sum + Number(candidate.value.fixedAmount?.amount), 0);
    expect(total).toBeCloseTo(5, 2);
  });

  test("does nothing for an empty cart, no offers, a missing setting, or a discount that is not for products", () => {
    const one = [line("a", P1, 3, "10.00")];
    expect(cartLinesDiscountsGenerateRun(cart([]))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart(one, { legacy: { v: 1, offers: [] } }))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart(one, { legacy: null }))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart(one, { legacy: "garbage" }))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart(one, { classes: [DiscountClass.Order] }))).toEqual({ operations: [] });
  });

  test("leaves lines that are not product variants alone", () => {
    const custom = { id: "c", quantity: 5, merchandise: { __typename: "CustomProduct" }, cost: { amountPerQuantity: { amount: "1.00" } } };
    expect(cartLinesDiscountsGenerateRun(cart([custom as never]))).toEqual({ operations: [] });
  });
});

describe("the compact shards", () => {
  const compiled = compileOffers(cleanOffers(offers));

  test("offers are read from the shards, and the shards win over the older setting", () => {
    const only = compileOffers(cleanOffers({ offers: [offers.offers[0]] }));
    const result = cartLinesDiscountsGenerateRun(
      cart([line("a", P1, 1, "10.00"), line("b", P2, 1, "20.00")], { shards: only.map((shard) => JSON.parse(shard)) }),
    );
    // Only the quantity break is in the shards, so the bundle in the older setting is ignored.
    expect(candidatesOf(result)).toEqual([]);
    const two = cartLinesDiscountsGenerateRun(
      cart([line("a", P1, 2, "10.00")], { shards: only.map((shard) => JSON.parse(shard)) }),
    );
    expect(candidatesOf(two)).toHaveLength(1);
  });

  test("the same prices come out whether offers arrive in the older setting or the shards", () => {
    const lines = [line("a", P1, 3, "10.00"), line("b", P2, 1, "20.00")];
    const fromLegacy = candidatesOf(cartLinesDiscountsGenerateRun(cart(lines)));
    const fromShards = candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: null, shards: compiled.map((shard) => JSON.parse(shard)) })));
    expect(fromShards).toEqual(fromLegacy);
  });
});

describe("dates, conditions and gifts at checkout", () => {
  const gift = {
    id: "gift",
    type: "gift",
    title: "Free tote",
    giftProductId: P9,
    quantity: 1,
    trigger: { kind: "subtotal", value: 50 },
  };

  test("a dated offer runs only on the store's date", () => {
    const dated = { v: 2, offers: [{ ...offers.offers[0], schedule: { start: "2026-12-01", end: "2026-12-31" } }] };
    const lines = [line("a", P1, 3, "10.00")];
    expect(candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: dated, date: "2026-12-15" })))).toHaveLength(1);
    expect(candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: dated, date: "2027-01-02" })))).toEqual([]);
  });

  test("a gift is free only with its own reference and enough in the cart", () => {
    const withRef = [line("a", P1, 2, "30.00"), line("g", P9, 1, "12.00", "gift")];
    expect(candidatesOf(cartLinesDiscountsGenerateRun(cart(withRef, { legacy: { v: 2, offers: [gift] } })))).toEqual([
      { targets: [{ cartLine: { id: "g", quantity: 1 } }], message: "Free tote", value: { percentage: { value: "100" } } },
    ]);
    const noRef = [line("a", P1, 2, "30.00"), line("g", P9, 1, "12.00")];
    expect(candidatesOf(cartLinesDiscountsGenerateRun(cart(noRef, { legacy: { v: 2, offers: [gift] } })))).toEqual([]);
  });

  test("first-order-only offers skip returning customers", () => {
    const first = { v: 2, offers: [{ ...offers.offers[0], conditions: { firstOrderOnly: true } }] };
    const lines = [line("a", P1, 3, "10.00")];
    expect(candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: first, ordersCount: 0 })))).toHaveLength(1);
    expect(candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: first, ordersCount: 4 })))).toEqual([]);
  });

  test("a fixed amount is converted into the cart's currency", () => {
    const amountOff = {
      v: 2,
      offers: [{ id: "q", type: "quantity", title: "Five off", productIds: [P1], tiers: [{ quantity: 2, kind: "amount", value: 5 }] }],
    };
    const lines = [line("a", P1, 2, "20.00")];
    const euros = candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: amountOff, rate: "0.9" })));
    expect(euros[0]?.value.fixedAmount?.amount).toBe("4.5");
    const same = candidatesOf(cartLinesDiscountsGenerateRun(cart(lines, { legacy: amountOff, rate: "1.0" })));
    expect(same[0]?.value.fixedAmount?.amount).toBe("5");
  });
});
