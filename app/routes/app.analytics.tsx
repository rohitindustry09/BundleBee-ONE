import type { LoaderFunctionArgs } from "react-router";
import { getAnalytics } from "../services/analytics.server";
import { getOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

/**
 * The Dashboard's order numbers. A separate request so the page itself opens straight away and the
 * (slower) read of recent orders fills in after.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const config = await getOffers(admin);
  return { result: await getAnalytics(admin, config.offers) };
};
