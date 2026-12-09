import type { ActionFunctionArgs } from "react-router";
import { syncBilling } from "../services/billing-status.server";
import { authenticate } from "../shopify.server";

/** The store approved, changed or cancelled its plan: read where its billing stands again. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);
  if (admin) {
    // Read again whenever the app opens, so a failure here is logged, not retried.
    await syncBilling(admin, shop).catch((error: unknown) => console.error(`Could not read the billing state for ${shop}`, error));
  }
  return new Response();
};
