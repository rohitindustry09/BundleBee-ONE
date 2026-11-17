import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { redirect, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { PLANS, PLANS_ENABLED } from "../lib/plans";
import type { PlanKey } from "../lib/plans";
import { getOffers } from "../services/offers.server";
import { getPlan } from "../services/store-status.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  if (!PLANS_ENABLED) throw redirect("/app");
  const [plan, config] = await Promise.all([getPlan(admin), getOffers(admin)]);
  // eslint-disable-next-line no-undef
  const appHandle = process.env.SHOPIFY_APP_HANDLE ?? "";
  const storeHandle = session.shop.replace(".myshopify.com", "");
  return {
    plan,
    active: config.offers.filter((offer) => offer.enabled).length,
    // Plans and prices are set in the Partner Dashboard (managed pricing); Shopify hosts the page to change plan.
    pricingUrl: appHandle ? `https://admin.shopify.com/store/${storeHandle}/charges/${appHandle}/pricing_plans` : null,
  };
};

export default function Plans() {
  const { plan, active, pricingUrl } = useLoaderData<typeof loader>();
  const current: PlanKey | null = plan;

  return (
    <s-page heading="Plans">
      <s-section>
        <s-stack gap="base">
          <s-text color="subdued">
            {current
              ? `You are on the ${PLANS[current].name} plan, with ${active} offer${active === 1 ? "" : "s"} on.`
              : "BundleBee could not check your plan right now. Nothing is blocked while that is the case."}
          </s-text>
          <s-grid gridTemplateColumns="repeat(auto-fit, minmax(260px, 1fr))" gap="base">
            {(Object.keys(PLANS) as PlanKey[]).map((key) => (
              <s-box key={key} padding="base" borderWidth={current === key ? "large" : "base"} borderRadius="base">
                <s-stack gap="base">
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <s-heading>{PLANS[key].name}</s-heading>
                    {current === key && <s-badge tone="success">Current plan</s-badge>}
                  </s-stack>
                  <s-unordered-list>
                    {PLANS[key].features.map((feature) => (
                      <s-list-item key={feature}>{feature}</s-list-item>
                    ))}
                  </s-unordered-list>
                </s-stack>
              </s-box>
            ))}
          </s-grid>
          {pricingUrl ? (
            <s-stack direction="inline">
              <s-button variant="primary" href={pricingUrl} target="_top">
                {current === "paid" ? "Manage your plan" : "See prices and upgrade"}
              </s-button>
            </s-stack>
          ) : (
            <s-text color="subdued">Prices are shown on Shopify&apos;s plan page once the app is listed.</s-text>
          )}
          <s-text color="subdued">Plans are billed by Shopify, on your Shopify invoice, and can be changed or cancelled at any time.</s-text>
        </s-stack>
      </s-section>
    </s-page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
