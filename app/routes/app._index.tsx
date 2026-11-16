import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { getOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const config = await getOffers(admin);
  const quantity = config.offers.filter((offer) => offer.type === "quantity");
  const bundles = config.offers.filter((offer) => offer.type === "bundle");
  return {
    quantityOn: quantity.filter((offer) => offer.enabled).length,
    quantityTotal: quantity.length,
    bundleOn: bundles.filter((offer) => offer.enabled).length,
    bundleTotal: bundles.length,
  };
};

export default function Home() {
  const data = useLoaderData<typeof loader>();
  const hasAnyOffer = data.quantityTotal + data.bundleTotal > 0;

  return (
    <s-page heading="BundleBee">
      <s-section heading="Give shoppers a reason to add more">
        <s-paragraph>
          Quantity breaks reward buying more of one product. Bundle groups reward buying products together, shown
          right on the product page with a &quot;Complete the bundle&quot; picker. Both apply the discount
          automatically in the cart and at checkout.
        </s-paragraph>
      </s-section>

      <s-section heading="What's running">
        <s-grid gridTemplateColumns="1fr 1fr" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-200">
              <s-text color="subdued">Quantity breaks</s-text>
              <s-heading>
                {data.quantityOn} <s-text color="subdued">of {data.quantityTotal} on</s-text>
              </s-heading>
              <s-stack direction="inline">
                <s-button href="/app/offers">Manage quantity breaks</s-button>
              </s-stack>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-200">
              <s-text color="subdued">Bundle groups</s-text>
              <s-heading>
                {data.bundleOn} <s-text color="subdued">of {data.bundleTotal} on</s-text>
              </s-heading>
              <s-stack direction="inline">
                <s-button href="/app/bundles">Manage bundle groups</s-button>
              </s-stack>
            </s-stack>
          </s-box>
        </s-grid>
      </s-section>

      {!hasAnyOffer && (
        <s-section heading="Get started">
          <s-stack gap="base">
            <s-ordered-list>
              <s-list-item>
                Create a <s-link href="/app/offers/templates">quantity break</s-link> or a{" "}
                <s-link href="/app/bundles/templates">bundle group</s-link>.
              </s-list-item>
              <s-list-item>
                Make sure the <s-link href="/app/guide">Bundle offer block</s-link> is on your product page template
                (bundle groups only — quantity breaks need no theme changes).
              </s-list-item>
              <s-list-item>Visit the product page to see it in action.</s-list-item>
            </s-ordered-list>
          </s-stack>
        </s-section>
      )}

      <s-section heading="Add it to your theme">
        <s-paragraph>
          Quantity breaks apply automatically, with nothing to add to your theme. Bundle groups show a &quot;Complete
          the bundle&quot; picker on the main product&apos;s page once the block is added once.
        </s-paragraph>
        <s-stack direction="inline">
          <s-button href="/app/guide">Open the setup guide</s-button>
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
