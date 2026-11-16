import type { ActionFunctionArgs } from "react-router";
import { refreshProductInfo } from "../services/offers.server";
import { authenticate } from "../shopify.server";

/** A product changed: keep the price and picture the theme blocks show in step with it. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, topic, shop } = await authenticate.webhook(request);
  const id = typeof payload.admin_graphql_api_id === "string" ? payload.admin_graphql_api_id : null;
  if (!admin || !id) return new Response();

  try {
    // Refreshing is the same write every time, so a webhook that arrives twice does no harm.
    await refreshProductInfo(admin, id);
  } catch (error) {
    // A failure is answered with an error so Shopify retries; it is logged here with the shop.
    console.error(`Could not refresh product ${id} for ${shop} (${topic})`, error);
    return new Response(undefined, { status: 500 });
  }
  return new Response();
};
