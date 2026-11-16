import type { HeadersFunction } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { BundleTemplateGrid } from "../components/TemplateGallery";

export default function BundleTemplates() {
  return (
    <s-page heading="Choose a bundle layout">
      <s-button slot="secondary-actions" href="/app/bundles">
        Back to bundle groups
      </s-button>
      <s-section>
        <s-paragraph>Each layout shows what shoppers see on the product page. Pick one, then choose your products.</s-paragraph>
      </s-section>
      <s-section>
        <BundleTemplateGrid />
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
