import type { ActionFunctionArgs } from "react-router";
import { recordRefund } from "../services/billing-ledger.server";
import { createCredit } from "../services/billing-shopify.server";
import { isTestBilling } from "../services/billing-status.server";
import { authenticate } from "../shopify.server";

/** A cancelled order is credited back in full. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (!admin) return new Response();
  const orderGid = (payload as { admin_graphql_api_id?: string }).admin_graphql_api_id;
  await recordRefund(shop, {}, (_shop, cents, description) => createCredit(admin, cents, description, isTestBilling()), { orderGid, full: true });
  return new Response();
};
