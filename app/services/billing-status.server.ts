import db from "../db.server";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";
import { getActiveSubscription } from "./billing-shopify.server";
import { reconcilePause } from "./offers-pause.server";

/** Whether charges are test charges (anything but production, or when asked): they cost nothing. */
export const isTestBilling = () => process.env.NODE_ENV !== "production" || process.env.BILLING_TEST === "true";

/**
 * Whether development (partner test) stores are always free. TEMPORARILY OFF so the plan, usage charges and the
 * billing log can be tried end to end on a development store (they stay test charges, so nothing is billed).
 * To bring the free development stores back ("revert the development store free"), set this to true.
 */
export const DEV_STORES_FREE = false;

export type BillingStatus = "dev_free" | "pending" | "active" | "inactive";

/** Whether the store is a development (partner test) store: those are always free. */
export async function isDevelopmentStore(admin: AdminGraphql): Promise<boolean> {
  const data = await gql<{ shop: { plan: { partnerDevelopment: boolean } } }>(
    admin,
    `#graphql
    query BundleBeeShopPlan { shop { plan { partnerDevelopment } } }`,
  );
  return data.shop.plan.partnerDevelopment;
}

/** The currency the store sells in, or null when Shopify cannot be asked right now. */
export async function shopCurrency(admin: AdminGraphql): Promise<string | null> {
  try {
    const data = await gql<{ shop: { currencyCode: string } }>(admin, `#graphql\n    query BundleBeeShopCurrency { shop { currencyCode } }`);
    return data.shop.currencyCode;
  } catch {
    return null;
  }
}

/**
 * Reads the store's plan and subscription from Shopify and saves where its billing stands. Run
 * when the app opens and whenever Shopify reports a subscription change.
 */
export async function syncBilling(admin: AdminGraphql, shop: string): Promise<BillingStatus> {
  const [dev, subscription] = await Promise.all([isDevelopmentStore(admin), getActiveSubscription(admin)]);
  const status: BillingStatus = dev && DEV_STORES_FREE ? "dev_free" : subscription?.lineItemId ? "active" : "pending";
  const data = {
    status,
    subscriptionLineItemId: subscription?.lineItemId ?? null,
    periodStart: subscription?.periodStart ? new Date(subscription.periodStart) : null,
  };
  await db.billingShop.upsert({ where: { shop }, create: { shop, ...data }, update: data });
  // Approving the plan (or a new month) brings paused offers back; a failure here is retried the next time the app opens.
  await reconcilePause(admin, shop).catch((error: unknown) => console.error(`Could not update the offers' pause for ${shop}`, error));
  return status;
}
