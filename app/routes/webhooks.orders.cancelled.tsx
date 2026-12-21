import type { ActionFunctionArgs } from "react-router";
import { recordRefund } from "../services/billing-ledger.server";
import { reportCredit } from "../services/fee-reporting.server";
import { authenticate } from "../shopify.server";

/** A cancelled order's fee is taken off the bill in full. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (!admin) return new Response();
  const orderGid = (payload as { admin_graphql_api_id?: string }).admin_graphql_api_id;
  await recordRefund(shop, {}, reportCredit(admin), { orderGid, full: true });
  return new Response();
};
