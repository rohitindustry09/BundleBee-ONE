import type { ActionFunctionArgs } from "react-router";
import type { OrderPayload } from "../lib/bundle-sales";
import { purgeOldRecords, recordOrder } from "../services/billing-ledger.server";
import { createUsageCharge } from "../services/billing-shopify.server";
import { authenticate } from "../shopify.server";

/**
 * A paid order: its bundle items are counted and the fee is charged. Errors are left to propagate,
 * so Shopify tries the webhook again; running it twice for one order is safe.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (!admin) return new Response();
  await recordOrder(shop, payload as OrderPayload, (_shop, lineItemId, cents, description, key) =>
    createUsageCharge(admin, lineItemId, cents, description, key),
  );
  // Records past their retention period are removed as part of normal use; a failure here must not fail the order.
  await purgeOldRecords(shop).catch((error: unknown) => console.error(`Could not clean old records for ${shop}`, error));
  return new Response();
};
