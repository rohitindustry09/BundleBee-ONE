import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { blockEditorLink, embedEditorLink, OFFERS_BLOCK_NAME } from "../lib/theme-links";
import { authenticate } from "../shopify.server";

const FAQ: { question: string; answer: string }[] = [
  {
    question: "An offer is on, but shoppers don't see it on the product page.",
    answer:
      "Make sure BundleBee is switched on in your theme (the first button above). Then open a product that is in the offer: offers only show on the products they name. If your theme is an older one that does not use sections, contact support.",
  },
  {
    question: "Can I choose exactly where offers appear?",
    answer: `Yes. By default they appear above Add to cart. To pick the spot yourself, add the "${OFFERS_BLOCK_NAME}" block to your product page (the second button above); BundleBee then uses your spot instead.`,
  },
  {
    question: "How do I change the colours?",
    answer: "In your theme editor, open App embeds, then BundleBee. Pick the accent colour, selected background and corner roundness there.",
  },
  {
    question: "The price at checkout is different from the product page.",
    answer:
      "They should always match. If you just changed a product's price, give it a minute: BundleBee refreshes the price it shows when a product changes. If a difference stays, save the offer again and contact support with the product name.",
  },
  {
    question: "Which offers apply when several match the same items?",
    answer:
      "Each item gets at most one discount. Offers run by priority (a lower number goes first); you can set it under Advanced in the offer. Bundles and sets go first by default, then buy X get Y, then gifts and upsells, then quantity breaks.",
  },
  {
    question: "Why can't I save more offers?",
    answer: "Each plan allows a number of offers on at once. Pause or delete one, or see the Plans page. Offers you pause are kept.",
  },
  {
    question: "Does the countdown timer end the discount?",
    answer: "No, it is display only. Use a start and end date under Advanced for a real end.",
  },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  return {
    embedLink: embedEditorLink(session.shop, apiKey),
    blockLink: blockEditorLink(session.shop, apiKey),
    // eslint-disable-next-line no-undef
    supportEmail: process.env.SUPPORT_EMAIL ?? "",
  };
};

export default function Help() {
  const { embedLink, blockLink, supportEmail } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Help">
      <s-section heading="Show your offers on your product pages">
        <s-stack gap="base">
          <s-paragraph>
            Discounts apply in the cart and at checkout on their own. To show offers on your product pages, switch BundleBee on in your theme.
            That is the only step: every offer appears next to your Add to cart button, and free gifts are added to the cart automatically.
          </s-paragraph>
          <s-stack direction="inline">
            <s-button variant="primary" href={embedLink} target="_blank">
              Turn on BundleBee in my theme
            </s-button>
          </s-stack>
          <s-text color="subdued">Your theme editor opens with the switch ready. Press Save once.</s-text>
        </s-stack>
      </s-section>

      <s-section heading="Choose where offers appear (optional)">
        <s-stack gap="base">
          <s-paragraph>
            By default offers appear above Add to cart. To place them exactly where you want, add the &quot;{OFFERS_BLOCK_NAME}&quot; block to your
            product page and drag it into position.
          </s-paragraph>
          <s-stack direction="inline">
            <s-button href={blockLink} target="_blank">
              Add the block to my product page
            </s-button>
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading="Questions and fixes">
        <s-stack gap="base">
          {FAQ.map((item) => (
            <s-stack key={item.question} gap="small-300">
              <s-text type="strong">{item.question}</s-text>
              <s-text color="subdued">{item.answer}</s-text>
            </s-stack>
          ))}
        </s-stack>
      </s-section>

      <s-section heading="Still stuck?">
        {supportEmail ? (
          <s-paragraph>
            Email us at <s-link href={`mailto:${supportEmail}`}>{supportEmail}</s-link> with your store address and what you expected to see.
          </s-paragraph>
        ) : (
          <s-paragraph>Contact the app&apos;s support from its page in the Shopify App Store.</s-paragraph>
        )}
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
