import type { BundleItem, BundleOffer, Offer } from "./offers";

/** What the store front needs about a product to draw an offer and add it to the cart. */
export interface ProductInfo {
  id: string;
  title: string;
  handle: string;
  /** The product's main picture, or empty. */
  image: string;
  /** The numeric id of the first variant that can be bought, which a bundle adds to the cart. */
  variantId: string;
  /** The price of that variant, in whole cents (the unit Shopify's `money` filter takes). */
  priceCents: number;
  /** False when nothing of the product can be bought now. */
  available: boolean;
}

/** A bundle's products other than the one whose page shows it. */
export function bundlePartners(offer: BundleOffer): BundleItem[] {
  return offer.items.filter((item) => item.productId !== offer.anchorProductId);
}

/** The bundle (if any) whose page is this product: the first enabled one anchored here. */
export function bundleForAnchor(offers: readonly Offer[], productId: string): BundleOffer | null {
  return (
    offers.find(
      (offer): offer is BundleOffer => offer.type === "bundle" && offer.enabled && offer.anchorProductId === productId,
    ) ?? null
  );
}

/** Every product an offer names, in the order they are named, once each. */
export function productIdsOfOffer(offer: Offer): string[] {
  switch (offer.type) {
    case "quantity":
    case "mix_match":
      return offer.productIds;
    case "bundle":
      return offer.items.map((item) => item.productId);
    case "bogo":
      return [...offer.buyProductIds, ...offer.getProductIds];
    case "fbt":
      return [offer.mainProductId, ...offer.productIds];
    case "gift":
      return [offer.giftProductId, ...(offer.tiers ?? []).map((tier) => tier.giftProductId)];
    case "checkbox_upsell":
      return [...offer.hostProductIds, offer.productId];
  }
}

/** Every product any of the offers names, once each. */
export function productIdsOf(offers: readonly Offer[]): string[] {
  return [...new Set(offers.flatMap(productIdsOfOffer))];
}
