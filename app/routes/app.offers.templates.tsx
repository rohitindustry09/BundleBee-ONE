import type { HeadersFunction } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { QUANTITY_TEMPLATES } from "../lib/offer-templates";

export default function QuantityTemplates() {
  return (
    <s-page heading="Choose a starting point">
      <s-button slot="secondary-actions" href="/app/offers">
        Back to quantity breaks
      </s-button>
      <s-section>
        <s-grid gridTemplateColumns="1fr 1fr" gap="base">
          {QUANTITY_TEMPLATES.map((template) => (
            <s-box key={template.id} padding="base" borderWidth="base" borderRadius="base">
              <s-stack gap="small-300">
                <s-heading>{template.name}</s-heading>
                <s-text color="subdued">{template.description}</s-text>
                <s-stack gap="small-200">
                  {template.tiers.map((tier, index) => (
                    <s-text key={index} color="subdued">
                      Buy {tier.quantity}+, save {tier.value}
                      {tier.kind === "percent" ? "%" : " each"}
                    </s-text>
                  ))}
                </s-stack>
                <s-stack direction="inline">
                  <s-button variant="primary" href={`/app/offers/new?template=${template.id}`}>
                    Choose
                  </s-button>
                </s-stack>
              </s-stack>
            </s-box>
          ))}
        </s-grid>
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
