import { DiscountClass, ProductDiscountSelectionStrategy } from "../generated/api";
import type {
  CartInput,
  CartLinesDiscountsGenerateRunResult,
  ProductDiscountCandidate,
} from "../generated/api";
import { scaleConfig } from "../../../app/lib/offer-currency";
import { offersForFunction } from "../../../app/lib/offer-compact";
import { calcDiscounts } from "../../../app/lib/offer-math";
import type { Candidate, CartInfo, CartLine } from "../../../app/lib/offer-math";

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

/** What the cart is like, for dates and conditions. Anything Shopify did not give is left unknown. */
function cartInfoFrom(input: CartInput): Partial<CartInfo> {
  const customer = input.cart.buyerIdentity?.customer;
  return {
    date: input.shop?.localTime?.date ?? null,
    country: input.localization?.country?.isoCode ?? null,
    ordersCount: customer ? customer.numberOfOrders : null,
  };
}

/**
 * Applies the merchant's offers to the cart. The offers are saved on the discount itself (in a few
 * small pieces, because Shopify only passes small metafields to a Function), so this reads them
 * from there; a missing or damaged setting means no discount rather than an error at checkout.
 */
export function cartLinesDiscountsGenerateRun(input: CartInput): CartLinesDiscountsGenerateRunResult {
  if (!input.cart.lines.length) return { operations: [] };
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) return { operations: [] };

  const discount = input.discount;
  const shards = [discount.shard0, discount.shard1, discount.shard2, discount.shard3].map((shard) => shard?.jsonValue ?? null);
  const rate = Number(input.presentmentCurrencyRate);
  const config = scaleConfig(offersForFunction(shards, discount.legacy?.jsonValue ?? null), Number.isFinite(rate) ? rate : 1);
  if (config.offers.length === 0) return { operations: [] };

  const lines: CartLine[] = input.cart.lines.flatMap((line) =>
    line.merchandise.__typename === "ProductVariant"
      ? [
          {
            id: line.id,
            productId: line.merchandise.product.id,
            collections: (line.merchandise.product.inCollections ?? []).filter((member) => member.isMember).map((member) => member.collectionId),
            quantity: line.quantity,
            unit: Number(line.cost.amountPerQuantity.amount),
            ...(line.attribute?.value ? { ref: line.attribute.value } : {}),
          },
        ]
      : [],
  );

  const candidates = calcDiscounts(lines, config, cartInfoFrom(input)).map(toProductCandidate);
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
