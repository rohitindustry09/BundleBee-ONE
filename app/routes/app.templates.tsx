import type { HeadersFunction } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { TemplateGallery } from "../components/TemplateGallery";

export default function Templates() {
  return (
    <s-page heading="Templates">
      <s-button slot="secondary-actions" href="/app/offers">
        Back to offers
      </s-button>
      <s-section>
        <s-stack gap="base">
          <s-text color="subdued">
            Start from a proven layout. Each card shows what shoppers will see; you can change everything after.
          </s-text>
          <TemplateGallery />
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
