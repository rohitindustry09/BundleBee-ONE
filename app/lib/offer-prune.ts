import { cleanOffer } from "./offers";
import type { Offer, OffersConfig } from "./offers";
import { productIdsOfOffer } from "./offer-products";

export interface PruneResult {
  config: OffersConfig;
  /** Titles of offers that could not stay valid without the product and were paused. */
  paused: string[];
  /** Titles of offers that simply lost the product from a list and carry on. */
  trimmed: string[];
}

const without = (ids: readonly string[], productId: string) => ids.filter((id) => id !== productId);

/**
 * Takes a deleted product out of an offer. When what is left can still work, the offer carries on
 * (it is `trimmed`); when the product was essential (a bundle's items, the gift, the main product)
 * the offer is switched off and kept, so the merchant sees it and can repair it instead of losing it.
 */
function pruneOffer(offer: Offer, productId: string): { offer: Offer; outcome: "same" | "trimmed" | "paused" } {
  if (!productIdsOfOffer(offer).includes(productId)) return { offer, outcome: "same" };

  const edited: Record<string, unknown> = { ...offer };
  switch (offer.type) {
    case "quantity":
    case "mix_match":
      edited.productIds = without(offer.productIds, productId);
      break;
    case "bundle":
      edited.items = offer.items.filter((item) => item.productId !== productId);
      break;
    case "bogo":
      edited.buyProductIds = without(offer.buyProductIds, productId);
      // A reward list that becomes empty would silently turn "a different product" into "the same product".
      edited.getProductIds = offer.getProductIds.length > 0 ? without(offer.getProductIds, productId) : [];
      if (offer.getProductIds.length > 0 && (edited.getProductIds as string[]).length === 0) return { offer: { ...offer, enabled: false }, outcome: "paused" };
      break;
    case "fbt":
      edited.productIds = without(offer.productIds, productId);
      if (offer.mainProductId === productId) return { offer: { ...offer, enabled: false }, outcome: "paused" };
      break;
    case "gift":
      return { offer: { ...offer, enabled: false }, outcome: "paused" };
    case "checkbox_upsell":
      edited.hostProductIds = without(offer.hostProductIds, productId);
      if (offer.productId === productId) return { offer: { ...offer, enabled: false }, outcome: "paused" };
      break;
  }

  const still = cleanOffer(edited);
  return still ? { offer: still, outcome: "trimmed" } : { offer: { ...offer, enabled: false }, outcome: "paused" };
}

/** Removes a deleted product from every offer that names it. */
export function pruneProduct(config: OffersConfig, productId: string): PruneResult {
  const paused: string[] = [];
  const trimmed: string[] = [];
  const offers = config.offers.map((offer) => {
    const result = pruneOffer(offer, productId);
    if (result.outcome === "paused" && offer.enabled) paused.push(offer.title);
    if (result.outcome === "trimmed") trimmed.push(offer.title);
    return result.offer;
  });
  return { config: { ...config, offers }, paused, trimmed };
}
