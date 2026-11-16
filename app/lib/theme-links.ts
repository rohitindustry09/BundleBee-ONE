import type { OfferType } from "./offers";

/** The handle of the Bundle offer app block (the file name of blocks/bundle_offer.liquid). */
export const BLOCK_HANDLE = "bundle_offer";

/** The handle of the Quantity offer app block (blocks/quantity_offer.liquid). */
export const QUANTITY_BLOCK_HANDLE = "quantity_offer";

/** The handle of the app embed that keeps free gifts in the cart (blocks/bundlebee_embed.liquid). */
export const EMBED_HANDLE = "bundlebee_embed";

/** The theme block each offer type is shown with. Free gifts have none: they use the app embed. */
export const BLOCK_FOR_TYPE: Record<OfferType, { handle: string; name: string } | null> = {
  quantity: { handle: QUANTITY_BLOCK_HANDLE, name: "Quantity offer" },
  bundle: { handle: BLOCK_HANDLE, name: "Bundle offer" },
  bogo: { handle: "bogo_offer", name: "Buy X get Y" },
  mix_match: { handle: "mix_offer", name: "Mix and match" },
  fbt: { handle: "fbt_offer", name: "Frequently bought together" },
  gift: null,
  checkbox_upsell: { handle: "upsell_offer", name: "Checkbox upsell" },
};

/** Every block that goes on the product page, once each, for the Help page. */
export const PRODUCT_BLOCKS: { handle: string; name: string }[] = [
  ...new Map(Object.values(BLOCK_FOR_TYPE).filter((block): block is { handle: string; name: string } => block !== null).map((block) => [block.handle, block])).values(),
];

/** The number at the end of a theme's id (gid://shopify/OnlineStoreTheme/123), or null if it has none. */
export function themeNumber(gid: string): string | null {
  const last = gid.split("/").pop() ?? "";
  return /^\d+$/.test(last) ? last : null;
}

/**
 * The theme editor on a product page, with an app block ready to add to the main section. Needs no
 * API access: it is a plain admin URL the merchant's own browser opens.
 */
export function blockEditorLink(shop: string, apiKey: string, themeId = "current", handle: string = BLOCK_HANDLE): string {
  return (
    `https://${shop}/admin/themes/${themeId}/editor?template=product` +
    `&addAppBlockId=${encodeURIComponent(apiKey)}/${handle}&target=mainSection`
  );
}

/** The theme editor's App embeds panel with BundleBee's embed switched on, ready to save. */
export function embedEditorLink(shop: string, apiKey: string, themeId = "current"): string {
  return `https://${shop}/admin/themes/${themeId}/editor?context=apps&activateAppId=${encodeURIComponent(apiKey)}/${EMBED_HANDLE}`;
}
