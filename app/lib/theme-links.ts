/**
 * BundleBee reaches a theme in two ways, and a merchant only ever needs the first:
 *
 *  1. The app embed ("BundleBee"): one switch. It shows every offer on the product page, next to
 *     the theme's own Add to cart form, and keeps free gifts in the cart.
 *  2. An optional block ("BundleBee offers"): add it to the product page only to choose exactly
 *     where the offers appear. When it is on the page, the embed's automatic placement steps aside.
 */

/** The handle and name of the app embed (blocks/bundlebee_embed.liquid). */
export const EMBED_HANDLE = "bundlebee_embed";
export const EMBED_NAME = "BundleBee";

/** The handle and name of the optional placement block (blocks/offers.liquid). */
export const OFFERS_BLOCK_HANDLE = "offers";
export const OFFERS_BLOCK_NAME = "BundleBee offers";

/** The number at the end of a theme's id (gid://shopify/OnlineStoreTheme/123), or null if it has none. */
export function themeNumber(gid: string): string | null {
  const last = gid.split("/").pop() ?? "";
  return /^\d+$/.test(last) ? last : null;
}

/** The theme editor on a product page with the "BundleBee offers" block ready to add. A plain admin URL: no API access needed. */
export function blockEditorLink(shop: string, apiKey: string, themeId = "current", handle: string = OFFERS_BLOCK_HANDLE): string {
  return (
    `https://${shop}/admin/themes/${themeId}/editor?template=product` +
    `&addAppBlockId=${encodeURIComponent(apiKey)}/${handle}&target=mainSection`
  );
}

/** The theme editor's App embeds panel with the BundleBee embed switched on, ready to save. */
export function embedEditorLink(shop: string, apiKey: string, themeId = "current"): string {
  return `https://${shop}/admin/themes/${themeId}/editor?context=apps&activateAppId=${encodeURIComponent(apiKey)}/${EMBED_HANDLE}`;
}
