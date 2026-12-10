import type { ActionFunctionArgs } from "react-router";
import db from "../db.server";
import { authenticateLifecycleWebhook } from "../services/lifecycle-webhook.server";

// Shopify's three mandatory privacy webhooks (the signature is checked, and anything not signed by
// Shopify gets 401). BundleBee keeps no customer data: offers live in the merchant's own store as
// private app data and the app only stores its login sessions and, for billing, order totals with no
// customer fields. So a customer request has nothing to return or erase, and a shop erase request
// removes the sessions, the billing records and the anonymous daily offer counters.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticateLifecycleWebhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  if (topic === "SHOP_REDACT") {
    await db.$transaction([
      db.session.deleteMany({ where: { shop } }),
      db.billingEvent.deleteMany({ where: { shop } }),
      db.billingUsage.deleteMany({ where: { shop } }),
      db.billingShop.deleteMany({ where: { shop } }),
      db.offerStat.deleteMany({ where: { shop } }),
    ]);
  }

  return new Response();
};
