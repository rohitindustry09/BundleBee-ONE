import { asList, asRecord, asText, productIdsOfInput } from "./offer-form";
import type { OfferInput } from "./offer-form";

/** A plain myshopify.com address and nothing else: the link is built from it, so odd text must not get through. */
const SHOP_ADDRESS = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i;

/** The product's page on the store, or null when the shop or the handle cannot make a safe address. */
export function storeProductUrl(shop: string | undefined, handle: string | undefined): string | null {
  if (!shop || !handle || !SHOP_ADDRESS.test(shop)) return null;
  return `https://${shop}/products/${encodeURIComponent(handle)}`;
}

/** The products whose page shows this offer, best first: where the offer appears, then the products it names. */
function pagesFor(input: OfferInput): string[] {
  const where: string[] = [];
  if (input.type === "bundle") where.push(asText(input.anchorProductId));
  if (input.type === "gift") {
    const showOn = asRecord(input.showOn);
    if (showOn.kind === "products") where.push(...asList(showOn.productIds));
  }
  return [...new Set([...where, ...productIdsOfInput(input)])].filter(Boolean);
}

/** The page where the merchant can see this offer on the store: found from the offer itself, so nothing needs searching. */
export function previewProductUrl(input: OfferInput, products: Record<string, { handle?: string }>, shop: string | undefined): string | null {
  for (const id of pagesFor(input)) {
    const url = storeProductUrl(shop, products[id]?.handle);
    if (url) return url;
  }
  return null;
}
