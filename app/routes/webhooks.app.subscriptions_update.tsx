import type { ActionFunctionArgs } from "react-router";
import { syncBilling } from "../services/billing-status.server";
import { authenticateWebhookSafely } from "../services/webhook-auth.server";

/** The store approved, changed or cancelled its plan: read where its billing stands again, ignoring the last answer. */
export const action = async ({ request }: ActionFunctionArgs) => {
  // A token that cannot be refreshed is logged and answered with success, not retried for hours.
  const checked = await authenticateWebhookSafely(request);
  if (checked instanceof Response) return checked;
  const { admin, shop, topic } = checked;
  console.log(`Received ${topic} webhook for ${shop}`);
  if (admin) {
    // Read again whenever the app opens, so a failure here is logged, not retried.
    await syncBilling(admin, shop, { fresh: true }).catch((error: unknown) => console.error(`Could not read the billing state for ${shop}`, error));
  }
  return new Response();
};
