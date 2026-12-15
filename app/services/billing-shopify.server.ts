import { formatUsd, PERIOD_CAP_CENTS } from "../lib/billing-fee";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** The plan's name as it shows on the merchant's Shopify bill. */
export const PLAN_NAME = "BundleBee Performance";

/**
 * Creates the usage subscription: no fixed price, charges only as bundle orders come in, never more
 * than the period cap. Returns the page the merchant must open to approve it.
 */
export async function createSubscription(admin: AdminGraphql, returnUrl: string, test: boolean): Promise<string> {
  const data = await gql<{ appSubscriptionCreate: { confirmationUrl: string } }>(
    admin,
    `#graphql
    mutation BundleBeeSubscribe($name: String!, $returnUrl: URL!, $test: Boolean, $terms: String!, $cap: MoneyInput!) {
      appSubscriptionCreate(
        name: $name
        returnUrl: $returnUrl
        test: $test
        lineItems: [{ plan: { appUsagePricingDetails: { terms: $terms, cappedAmount: $cap } } }]
      ) {
        confirmationUrl
        userErrors { field message }
      }
    }`,
    {
      name: PLAN_NAME,
      returnUrl,
      test,
      terms: `1% of bundle sales up to $2,000 a month and 0.5% above, at most $5 per order and ${formatUsd(PERIOD_CAP_CENTS)} a month. The first 10 bundle orders each month are free.`,
      cap: { amount: dollars(PERIOD_CAP_CENTS), currencyCode: "USD" },
    },
    "appSubscriptionCreate",
  );
  return data.appSubscriptionCreate.confirmationUrl;
}

export interface ActiveSubscription {
  id: string;
  name: string;
  lineItemId: string | null;
  periodStart: string | null;
}

/** The store's active BundleBee subscription, with the usage line item charges are recorded on. */
export async function getActiveSubscription(admin: AdminGraphql): Promise<ActiveSubscription | null> {
  const data = await gql<{
    currentAppInstallation: {
      activeSubscriptions: { id: string; name: string; createdAt: string; lineItems: { id: string; plan: { pricingDetails: { __typename: string } } }[] }[];
    };
  }>(
    admin,
    `#graphql
    query BundleBeeSubscription {
      currentAppInstallation {
        activeSubscriptions {
          id
          name
          createdAt
          lineItems { id plan { pricingDetails { __typename } } }
        }
      }
    }`,
  );
  const subscription = data.currentAppInstallation.activeSubscriptions[0];
  if (!subscription) return null;
  const usage = subscription.lineItems.find((item) => item.plan.pricingDetails.__typename === "AppUsagePricing");
  return { id: subscription.id, name: subscription.name, lineItemId: usage?.id ?? null, periodStart: subscription.createdAt };
}

/**
 * Cancels the subscription at the merchant's request: charges stop at once. Usage already recorded still appears
 * on the next Shopify invoice, and a plan with no fixed price has nothing to prorate.
 */
export async function cancelSubscription(admin: AdminGraphql, subscriptionId: string): Promise<void> {
  await gql<{ appSubscriptionCancel: { appSubscription: { id: string } } }>(
    admin,
    `#graphql
    mutation BundleBeeCancel($id: ID!) {
      appSubscriptionCancel(id: $id, prorate: false) {
        appSubscription { id status }
        userErrors { field message }
      }
    }`,
    { id: subscriptionId },
    "appSubscriptionCancel",
  );
}

/** Records a usage charge. The key makes a repeat of the same request a no-op at Shopify. */
export async function createUsageCharge(admin: AdminGraphql, lineItemId: string, cents: number, description: string, key: string): Promise<string> {
  const data = await gql<{ appUsageRecordCreate: { appUsageRecord: { id: string } } }>(
    admin,
    `#graphql
    mutation BundleBeeCharge($id: ID!, $price: MoneyInput!, $description: String!, $key: String!) {
      appUsageRecordCreate(subscriptionLineItemId: $id, price: $price, description: $description, idempotencyKey: $key) {
        appUsageRecord { id }
        userErrors { field message }
      }
    }`,
    { id: lineItemId, price: { amount: dollars(cents), currencyCode: "USD" }, description, key },
    "appUsageRecordCreate",
  );
  return data.appUsageRecordCreate.appUsageRecord.id;
}

/** Credits money back against the store's future BundleBee charges. */
export async function createCredit(admin: AdminGraphql, cents: number, description: string, test: boolean): Promise<string> {
  const data = await gql<{ appCreditCreate: { appCredit: { id: string } } }>(
    admin,
    `#graphql
    mutation BundleBeeCredit($description: String!, $amount: MoneyInput!, $test: Boolean) {
      appCreditCreate(description: $description, amount: $amount, test: $test) {
        appCredit { id }
        userErrors { field message }
      }
    }`,
    { description, amount: { amount: dollars(cents), currencyCode: "USD" }, test },
    "appCreditCreate",
  );
  return data.appCreditCreate.appCredit.id;
}
