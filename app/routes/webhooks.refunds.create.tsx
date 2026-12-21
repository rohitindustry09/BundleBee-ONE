import type { ActionFunctionArgs } from "react-router";
import { recordRefund } from "../services/billing-ledger.server";
import type { RefundPayload } from "../services/billing-ledger.server";
import { reportCredit } from "../services/fee-reporting.server";
import { authenticate } from "../shopify.server";

/** A refund: the fee on the refunded bundle items is taken off the store's bill. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (!admin) return new Response();
  await recordRefund(shop, payload as RefundPayload, reportCredit(admin));
  return new Response();
};
