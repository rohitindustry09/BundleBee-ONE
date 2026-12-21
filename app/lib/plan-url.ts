/** The app's handle, the same as `handle` in shopify.app.toml: Shopify's plan page is addressed by it. */
export const APP_HANDLE = "bundlebee-deals";

const SHOP = /^([a-z0-9][a-z0-9-]*)\.myshopify\.com$/i;

/**
 * The page Shopify hosts where a merchant picks, changes or cancels a plan. It sits outside the app's own frame, so it is
 * opened in the top window. Null when the shop does not look like a myshopify.com store, so the link cannot point elsewhere.
 */
export function planSelectionUrl(shop: string): string | null {
  const store = SHOP.exec(shop)?.[1];
  return store ? `https://admin.shopify.com/store/${store.toLowerCase()}/charges/${APP_HANDLE}/pricing_plans` : null;
}
