import type { HeadersFunction } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { BundleTemplateGrid, QuantityTemplateGrid } from "../components/TemplateGallery";

export default function Templates() {
  return (
    <s-page heading="Templates">
      <s-section heading="Bundle layouts (shown on the product page)">
        <s-stack gap="base">
          <s-paragraph>
            The picker added by the Bundle offer block: this product alone, or the whole bundle at the discounted
            price. Pick a layout, then choose your products.
          </s-paragraph>
          <BundleTemplateGrid />
        </s-stack>
      </s-section>
      <s-section heading="Quantity-break layouts (applied at checkout)">
        <s-stack gap="base">
          <s-paragraph>
            Tiers that reward buying more of one product. Shown here as shoppers would see the price ladder; the
            discount applies automatically in the cart.
          </s-paragraph>
          <QuantityTemplateGrid />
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
