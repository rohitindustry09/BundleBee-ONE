import type { HeadersFunction } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { QuantityTemplateGrid } from "../components/TemplateGallery";

export default function QuantityTemplates() {
  return (
    <s-page heading="Choose a quantity-break layout">
      <s-button slot="secondary-actions" href="/app/offers">
        Back to quantity breaks
      </s-button>
      <s-section>
        <s-paragraph>Each layout shows how the tiers look to a shopper. You can change every number after choosing.</s-paragraph>
      </s-section>
      <s-section>
        <QuantityTemplateGrid />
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
