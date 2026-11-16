import { describe, expect, test } from "vitest";
import { DiscountClass } from "../generated/api";
import type { CartInput } from "../generated/api";
import { cartLinesDiscountsGenerateRun } from "../src/cart_lines_discounts_generate_run";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";

const line = (id: string, product: string, quantity: number, price: string) => ({
  id,
  quantity,
  merchandise: { __typename: "ProductVariant" as const, product: { id: product } },
  cost: { amountPerQuantity: { amount: price } },
});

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

const cart = (lines: ReturnType<typeof line>[], metafield: unknown = offers, classes = [DiscountClass.Product]): CartInput =>
  ({
    cart: { lines },
    discount: { discountClasses: classes, metafield: metafield === null ? null : { jsonValue: metafield } },
  }) as unknown as CartInput;

const candidatesOf = (result: ReturnType<typeof cartLinesDiscountsGenerateRun>) =>
  result.operations.flatMap((operation) => operation.productDiscountsAdd?.candidates ?? []);

describe("the discount Function", () => {
  test("gives a quantity break as a percentage on the line's items", () => {
    const result = cartLinesDiscountsGenerateRun(cart([line("a", P1, 3, "10.00")]));
    expect(candidatesOf(result)).toEqual([
      {
        targets: [{ cartLine: { id: "a", quantity: 3 } }],
        message: "Buy more: Buy 2, save 10%",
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
    expect(cartLinesDiscountsGenerateRun(cart([]))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart([line("a", P1, 3, "10.00")], { v: 1, offers: [] }))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart([line("a", P1, 3, "10.00")], null))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart([line("a", P1, 3, "10.00")], "garbage"))).toEqual({ operations: [] });
    expect(cartLinesDiscountsGenerateRun(cart([line("a", P1, 3, "10.00")], offers, [DiscountClass.Order]))).toEqual({
      operations: [],
    });
  });

  test("leaves lines that are not product variants alone", () => {
    const custom = { id: "c", quantity: 5, merchandise: { __typename: "CustomProduct" }, cost: { amountPerQuantity: { amount: "1.00" } } };
    const result = cartLinesDiscountsGenerateRun(cart([custom as never]));
    expect(result).toEqual({ operations: [] });
  });
});
