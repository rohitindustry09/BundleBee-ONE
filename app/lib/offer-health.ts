import { productIdsOfOffer } from "./offer-products";
import type { ProductInfo } from "./offer-products";
import type { Offer } from "./offers";

/**
 * What would stop an offer from showing in the store right now, in words a merchant can act on.
 * An offer with a missing or sold-out product silently shows less (or nothing), so say so.
 */
export function offerWarnings(offer: Offer, info: Readonly<Record<string, ProductInfo>>): string[] {
  // Quantity breaks read the live price of the page they are on: no product has to be stocked for them.
  if (offer.type === "quantity" || !offer.enabled) return [];

  if (offer.type === "gift") {
    const gift = info[offer.giftProductId];
    if (!gift) return ["The gift product no longer exists. Choose another one."];
    if (!gift.available) return [`${gift.title} is out of stock, so shoppers will not get the gift until it is back (or its stock tracking is off).`];
    return [];
  }

  const gone: string[] = [];
  const soldOut: string[] = [];
  for (const id of new Set(productIdsOfOffer(offer))) {
    const product = info[id];
    if (!product) gone.push(id);
    else if (!product.available) soldOut.push(product.title);
  }
  const warnings: string[] = [];
  if (gone.length > 0) warnings.push(`${gone.length === 1 ? "A product" : `${gone.length} products`} in this offer no longer exist. Remove ${gone.length === 1 ? "it" : "them"}.`);
  if (soldOut.length > 0) warnings.push(`Out of stock, so left out of the offer: ${soldOut.join(", ")}.`);
  return warnings;
}

/** The warnings of every offer that has any, by offer id. */
export function warningsByOffer(offers: readonly Offer[], info: Readonly<Record<string, ProductInfo>>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const offer of offers) {
    const warnings = offerWarnings(offer, info);
    if (warnings.length > 0) out[offer.id] = warnings;
  }
  return out;
}
