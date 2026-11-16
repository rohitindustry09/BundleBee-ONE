import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { blockEditorLink, QUANTITY_BLOCK_HANDLE } from "../lib/theme-links";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return {
    // eslint-disable-next-line no-undef
    blockLink: blockEditorLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
    // eslint-disable-next-line no-undef
    quantityLink: blockEditorLink(session.shop, process.env.SHOPIFY_API_KEY || "", "current", QUANTITY_BLOCK_HANDLE),
  };
};

export default function Guide() {
  const { blockLink, quantityLink } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Help: add BundleBee to your theme">
      <s-section heading="Quantity breaks">
        <s-stack gap="base">
          <s-paragraph>
            The discount applies automatically in the cart and at checkout. To also show shoppers the &quot;1 pack /
            2 pack / 3 pack&quot; choice on the product page, add the Quantity offer block once, the same way as the
            bundle block below. It uses your theme&apos;s own quantity field and Add to cart button.
          </s-paragraph>
          <s-stack direction="inline">
            <s-button variant="primary" href={quantityLink} target="_blank">
              Open the theme editor
            </s-button>
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading="Bundle groups">
        <s-stack gap="base">
          <s-paragraph>
            Bundle groups show a &quot;Complete the bundle&quot; picker on the main product&apos;s page. It needs
            the Bundle offer block added once, on your product page template.
          </s-paragraph>
          <s-ordered-list>
            <s-list-item>
              Press the button below. The theme editor opens on a product page with the block ready to add.
            </s-list-item>
            <s-list-item>
              Drag it to where you want it to show, for example under the Add to cart button.
            </s-list-item>
            <s-list-item>Press Save in the theme editor.</s-list-item>
          </s-ordered-list>
          <s-stack direction="inline">
            <s-button variant="primary" href={blockLink} target="_blank">
              Open the theme editor
            </s-button>
          </s-stack>
          <s-text color="subdued">
            Already added it? Opening this link again adds another copy of the block. If you only want one, add it
            once, or remove the extra copy yourself in the theme editor (select it, then the delete icon).
          </s-text>
          <s-paragraph>
            Nothing shows on a product&apos;s page until a bundle group is set up with that product as the main
            product. Create one under <s-link href="/app/offers">Offers</s-link>.
          </s-paragraph>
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
