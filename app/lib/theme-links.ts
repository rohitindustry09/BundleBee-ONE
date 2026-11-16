/** The handle of the Bundle offer app block (the file name of blocks/bundle_offer.liquid). */
export const BLOCK_HANDLE = "bundle_offer";

/** The handle of the Quantity offer app block (blocks/quantity_offer.liquid). */
export const QUANTITY_BLOCK_HANDLE = "quantity_offer";

/** The number at the end of a theme's id (gid://shopify/OnlineStoreTheme/123), or null if it has none. */
export function themeNumber(gid: string): string | null {
  const last = gid.split("/").pop() ?? "";
  return /^\d+$/.test(last) ? last : null;
}

/**
 * The theme editor on a product page, with the Bundle offer block ready to add to the main
 * section. Needs no API access: it is a plain admin URL the merchant's own browser opens.
 */
export function blockEditorLink(
  shop: string,
  apiKey: string,
  themeId = "current",
  handle: string = BLOCK_HANDLE,
): string {
  return (
    `https://${shop}/admin/themes/${themeId}/editor?template=product` +
    `&addAppBlockId=${encodeURIComponent(apiKey)}/${handle}&target=mainSection`
  );
}
