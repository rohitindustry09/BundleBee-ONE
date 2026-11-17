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

/** The products an offer can discount; gifts and add-ons have their own lines, so they never compete for these. */
function discountedProducts(offer: Offer): Set<string> {
  switch (offer.type) {
    case "quantity":
    case "mix_match":
      return new Set(offer.productIds);
    case "bundle":
      return new Set(offer.items.map((item) => item.productId));
    case "bogo":
      return new Set([...offer.buyProductIds, ...offer.getProductIds]);
    case "fbt":
      return new Set([offer.mainProductId, ...offer.productIds]);
    default:
      return new Set();
  }
}

/**
 * Two switched-on offers that discount the same product compete: at checkout an item gets only one offer, so
 * the other quietly does nothing for it. Say so on both, by name, so the merchant can pause one or split the products.
 */
export function overlapWarnings(offers: readonly Offer[]): Record<string, string[]> {
  const live = offers.filter((offer) => offer.enabled).map((offer) => ({ offer, products: discountedProducts(offer) })).filter((entry) => entry.products.size > 0);
  const out: Record<string, string[]> = {};
  for (let i = 0; i < live.length; i += 1) {
    for (let j = i + 1; j < live.length; j += 1) {
      const first = live[i]!;
      const second = live[j]!;
      if (![...first.products].some((product) => second.products.has(product))) continue;
      const note = (other: Offer) => `Shares products with "${other.title}". An item gets only one offer at checkout, so only one of them applies to it. Pause one or give them different products.`;
      (out[first.offer.id] ??= []).push(note(second.offer));
      (out[second.offer.id] ??= []).push(note(first.offer));
    }
  }
  return out;
}
