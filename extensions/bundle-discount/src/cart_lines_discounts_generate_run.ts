import { DiscountClass, ProductDiscountSelectionStrategy } from "../generated/api";
import type {
  CartInput,
  CartLinesDiscountsGenerateRunResult,
  ProductDiscountCandidate,
} from "../generated/api";
import { calcDiscounts } from "../../../app/lib/offer-math";
import type { Candidate, CartLine } from "../../../app/lib/offer-math";
import { cleanOffers } from "../../../app/lib/offers";

/** One discount from the shared rules, in the shape Shopify's Discount API takes. */
export function toProductCandidate(candidate: Candidate): ProductDiscountCandidate {
  return {
    targets: [{ cartLine: { id: candidate.lineId, quantity: candidate.quantity } }],
    message: candidate.message,
    value:
      candidate.kind === "percent"
        ? { percentage: { value: String(candidate.value) } }
        : { fixedAmount: { amount: String(candidate.value), appliesToEachItem: candidate.each } },
  };
}

/**
 * Applies the merchant's offers (quantity breaks and bundles) to the cart. The offers are saved on
 * the discount itself, so this reads them from there; a missing or damaged setting means no discount
 * rather than an error at checkout.
 */
export function cartLinesDiscountsGenerateRun(input: CartInput): CartLinesDiscountsGenerateRunResult {
  if (!input.cart.lines.length) return { operations: [] };
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) return { operations: [] };

  const config = cleanOffers(input.discount.metafield?.jsonValue ?? null);
  if (config.offers.length === 0) return { operations: [] };

  const lines: CartLine[] = input.cart.lines.flatMap((line) =>
    line.merchandise.__typename === "ProductVariant"
      ? [
          {
            id: line.id,
            productId: line.merchandise.product.id,
            quantity: line.quantity,
            unit: Number(line.cost.amountPerQuantity.amount),
          },
        ]
      : [],
  );

  const candidates = calcDiscounts(lines, config).map(toProductCandidate);
  if (candidates.length === 0) return { operations: [] };

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates,
          selectionStrategy: ProductDiscountSelectionStrategy.All,
        },
      },
    ],
  };
}
