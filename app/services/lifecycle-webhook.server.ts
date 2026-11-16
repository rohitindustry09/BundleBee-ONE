import { createHmac, timingSafeEqual } from "node:crypto";

const SHOP = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

/** Whether `header` is the signature Shopify makes for this body with the app's secret. */
export function hmacMatches(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  const given = Buffer.from(header, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface LifecycleWebhook {
  shop: string;
  /** In the library's style: "APP_UNINSTALLED", "SHOP_REDACT", "CUSTOMERS_REDACT"... */
  topic: string;
}

/**
 * Checks a webhook that arrives when a store is leaving (uninstall, erase, customer privacy
 * requests) and needs nothing from the store's login. The library's own check also refreshes the
 * store's access token first, and for a store that has left that token is dead, so the library
 * answers 500 before the handler runs and Shopify retries for hours. This only checks the signature,
 * so these webhooks always reach their handler.
 */
export async function authenticateLifecycleWebhook(
  request: Request,
  secret: string = process.env.SHOPIFY_API_SECRET ?? "",
): Promise<LifecycleWebhook> {
  if (request.method !== "POST") throw new Response(undefined, { status: 405 });
  const rawBody = await request.text();
  if (!hmacMatches(rawBody, request.headers.get("X-Shopify-Hmac-Sha256"), secret)) {
    throw new Response(undefined, { status: 401, statusText: "Unauthorized" });
  }
  const shop = (request.headers.get("X-Shopify-Shop-Domain") ?? "").trim().toLowerCase();
  const topic = request.headers.get("X-Shopify-Topic") ?? "";
  if (!SHOP.test(shop) || !topic) {
    throw new Response(undefined, { status: 400, statusText: "Bad Request" });
  }
  return { shop, topic: topic.toUpperCase().replace(/[/.]/g, "_") };
}
