import type { Offer } from "./offers";

/** What the store front needs about a product to draw an offer and add it to the cart. */
export interface ProductInfo {
  id: string;
  title: string;
  handle: string;
  /** The product's main picture, or empty. */
  image: string;
  /** The numeric id of the first variant that can be bought, which a bundle adds to the cart. */
  variantId: string;
  /** False when nothing of the product can be bought now. */
  available: boolean;
}

/** Every product an offer names, once each. */
export function productIdsOf(offers: readonly Offer[]): string[] {
  const ids = new Set<string>();
  for (const offer of offers) {
    if (offer.type === "quantity") offer.productIds.forEach((id) => ids.add(id));
    else offer.items.forEach((item) => ids.add(item.productId));
  }
  return [...ids];
}
