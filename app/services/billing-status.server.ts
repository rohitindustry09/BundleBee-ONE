import db from "../db.server";
import { stableAnchor } from "../lib/billing-period";
import { devStoresFree } from "../lib/dev-stores-free";
import { planFromSubscription } from "../lib/plan-from-subscription";
import type { PlanState } from "../lib/plan-from-subscription";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";
import { reconcilePause } from "./offers-pause.server";
import { fetchActiveSubscription, forgetSubscription, partnerConfigured } from "./partner-api.server";
import { shopGid } from "./shop-id.server";

/**
 * Whether development (partner test) stores are always free. On (the default): every development store is free, with the
 * plans and billing log still there to try end to end. Off (set DEV_STORES_FREE=false): with Shopify App Pricing a
 * development store in your own Partner organization picks any plan at no charge instead. Real stores are charged either
 * way. Read once when the app starts, so a change needs a restart.
 */
export const DEV_STORES_FREE = devStoresFree();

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

let warnedUnconfigured = false;

/** The plan Shopify says the store is on. Without the Partner API settings every store is read as free, with one warning. */
async function readPlan(admin: AdminGraphql, fresh: boolean): Promise<PlanState> {
  if (!partnerConfigured()) {
    if (!warnedUnconfigured) {
      warnedUnconfigured = true;
      console.warn("The Partner API settings are not set (SHOPIFY_PARTNER_ORG_ID, SHOPIFY_PARTNER_API_ACCESS_TOKEN, SHOPIFY_APP_GID): every store is read as being on the free plan.");
    }
    return planFromSubscription(null);
  }
  const gid = await shopGid(admin);
  if (fresh) forgetSubscription(gid);
  return planFromSubscription(await fetchActiveSubscription(gid));
}

/**
 * Reads the store's plan from Shopify and saves where its billing stands. Run when the app opens and whenever Shopify
 * reports a subscription change. If Shopify cannot be asked, this throws and saves nothing, so a store that pays is
 * never dropped to the free plan by an outage. `fresh` skips the short-lived memory of the last answer, for the moments
 * a plan has just changed.
 */
export async function syncBilling(admin: AdminGraphql, shop: string, options: { fresh?: boolean } = {}): Promise<BillingStatus> {
  const [dev, plan, saved] = await Promise.all([isDevelopmentStore(admin), readPlan(admin, options.fresh === true), db.billingShop.findUnique({ where: { shop } })]);
  const status: BillingStatus = dev && DEV_STORES_FREE ? "dev_free" : plan.plan === "free" ? "pending" : "active";
  const data = {
    status,
    plan: plan.plan,
    // The free plan runs on calendar months; a paid plan counts 30-day windows from Shopify's cycle.
    periodStart: plan.plan === "free" ? null : stableAnchor(saved?.periodStart ?? null, plan.cycleStart),
  };
  await db.billingShop.upsert({ where: { shop }, create: { shop, ...data }, update: data });
  // Approving a plan (or a new month) brings paused offers back; a failure here is retried the next time the app opens.
  await reconcilePause(admin, shop).catch((error: unknown) => console.error(`Could not update the offers' pause for ${shop}`, error));
  return status;
}
