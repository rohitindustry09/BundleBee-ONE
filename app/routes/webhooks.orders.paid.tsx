import type { ActionFunctionArgs } from "react-router";
import type { OrderPayload } from "../lib/bundle-sales";
import { messageIndex } from "../lib/offers";
import { purgeOldRecords, recordOrder } from "../services/billing-ledger.server";
import { createUsageCharge } from "../services/billing-shopify.server";
import { reconcilePause } from "../services/offers-pause.server";
import { getOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

/**
 * A paid order: its bundle items are counted and the fee is charged. Errors are left to propagate,
 * so Shopify tries the webhook again; running it twice for one order is safe.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (!admin) return new Response();
  const order = payload as OrderPayload;
  // An order names its discount by the offer's own text, so the shop's offers are needed to tell which discounts
  // were BundleBee's. A failure here propagates, so Shopify retries rather than the order going uncounted.
  const known = order.discount_applications?.length ? messageIndex((await getOffers(admin)).offers) : {};
  await recordOrder(
    shop,
    order,
    (_shop, lineItemId, cents, description, key) => createUsageCharge(admin, lineItemId, cents, description, key),
    new Date(),
    known,
  );
  // The free orders may have just run out: pause the offers now rather than at the next app open. Any paid order
  // can also be the one that finds a new month has begun and brings them back.
  await reconcilePause(admin, shop);
  // Records past their retention period are removed as part of normal use; a failure here must not fail the order.
  await purgeOldRecords(shop).catch((error: unknown) => console.error(`Could not clean old records for ${shop}`, error));
  return new Response();
};
