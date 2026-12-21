import type { ActionFunctionArgs } from "react-router";
import db from "../db.server";
import { authenticateLifecycleWebhook } from "../services/lifecycle-webhook.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  // Not the library's check: for a store that has left, its token refresh fails and the library
  // answers 500 before this runs (see lifecycle-webhook.server.ts).
  const { shop, topic } = await authenticateLifecycleWebhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  // Webhooks can arrive more than once; deleting nothing the second time is fine.
  await db.session.deleteMany({ where: { shop } });
  // Shopify ends the plan with the uninstall; the order history stays until the store's erase request.
  await db.billingShop.updateMany({ where: { shop }, data: { status: "inactive", plan: "free", subscriptionLineItemId: null, periodStart: null } });

  return new Response();
};
