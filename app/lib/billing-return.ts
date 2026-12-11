const SHOP = /^([a-z0-9][a-z0-9-]*)\.myshopify\.com$/i;
const API_KEY = /^[a-z0-9]+$/i;

/**
 * Where Shopify sends the merchant after they approve the plan. It must be the app's page inside the
 * Shopify admin: a plain address of the app opens it on its own, outside the admin, as a blank page.
 * The app is addressed by its key, so this keeps working when the app's handle changes. If the shop
 * or key look wrong, it falls back to the app's own plans address.
 */
export function approvalReturnUrl(shop: string, apiKey: string, appUrl: string): string {
  const store = SHOP.exec(shop)?.[1];
  if (!store || !API_KEY.test(apiKey)) return `${appUrl}/app/plans`;
  return `https://admin.shopify.com/store/${store}/apps/${apiKey}`;
}
