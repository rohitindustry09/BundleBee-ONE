import type { ActionFunctionArgs } from "react-router";
import { recordRefund } from "../services/billing-ledger.server";
import type { RefundPayload } from "../services/billing-ledger.server";
import { createCredit } from "../services/billing-shopify.server";
import { isTestBilling } from "../services/billing-status.server";
import { authenticate } from "../shopify.server";

/** A refund: the fee on the refunded bundle items is credited back to the store. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (!admin) return new Response();
  await recordRefund(shop, payload as RefundPayload, (_shop, cents, description) => createCredit(admin, cents, description, isTestBilling()));
  return new Response();
};
