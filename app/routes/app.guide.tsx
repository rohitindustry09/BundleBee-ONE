import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { PRODUCT_BLOCKS, blockEditorLink, embedEditorLink } from "../lib/theme-links";
import { authenticate } from "../shopify.server";

const BLOCK_NOTES: Record<string, string> = {
  quantity_offer: "The “1 pack / 2 pack / 3 pack” rows for quantity breaks.",
  bundle_offer: "The choice between one product and the whole bundle.",
  bogo_offer: "Buy X get Y: two choices, or a tick box for a different reward product.",
  fbt_offer: "Frequently bought together, with five layouts to choose from.",
  mix_offer: "Mix and match: shows how many of the group the shopper has.",
  upsell_offer: "A single checkbox that adds a second product at a special price.",
};

const FAQ: { question: string; answer: string }[] = [
  {
    question: "An offer is on, but shoppers don't see it on the product page.",
    answer:
      "Offers that show on the product page need their block added once to your product page template. Use the Add buttons above, drag the block where you want it, and save. Open the product that is in the offer: the block only shows on products the offer names.",
  },
  {
    question: "The price at checkout is different from the product page.",
    answer:
      "They should always match. If you changed a product's price, give it a minute: BundleBee refreshes the price it shows when a product changes. If a difference stays, save the offer again and contact support with the product name.",
  },
  {
    question: "Can an offer combine with discount codes?",
    answer:
      "Yes, if you leave “Can combine with other discounts and discount codes” on in the offer's Conditions step. Turn it off and Shopify applies only the better of the two.",
  },
  {
    question: "Which offers apply when several match the same items?",
    answer:
      "Each item gets at most one discount. Offers run in priority order: the lower number first. Bundles and sets are first by default, then buy X get Y, then free gifts and upsells, then quantity breaks.",
  },
  {
    question: "Why can't I save more offers?",
    answer: "Each plan allows a number of offers on at once. Pause or delete one, or see the Plans page. Offers you pause are kept.",
  },
  {
    question: "Does the countdown timer end the discount?",
    answer: "No. It is display only. Use a start and end date in the Conditions step for a real end.",
  },
  {
    question: "What happens when I delete a product that is in an offer?",
    answer:
      "BundleBee takes the product out of the offer. If the offer can't work without it (a gift, or a bundle left with one product), the offer is paused and kept, so you can repair it.",
  },
];

const CHANGELOG: { date: string; text: string }[] = [
  { date: "2026-11", text: "Seven offer types, a step-by-step editor with live preview, templates, the Dashboard with results, free gifts and frequently bought together." },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  return {
    blocks: PRODUCT_BLOCKS.map((block) => ({
      ...block,
      note: BLOCK_NOTES[block.handle] ?? "",
      link: blockEditorLink(session.shop, apiKey, "current", block.handle),
    })),
    embedLink: embedEditorLink(session.shop, apiKey),
    // eslint-disable-next-line no-undef
    supportEmail: process.env.SUPPORT_EMAIL ?? "",
  };
};

export default function Help() {
  const { blocks, embedLink, supportEmail } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Help">
      <s-section heading="Add offers to your product page">
        <s-stack gap="base">
          <s-paragraph>
            Discounts apply in the cart and at checkout on their own. To show an offer on a product page, add its block once to your product
            page template. Each button opens your theme editor with the block ready; drag it where you want it and press Save.
          </s-paragraph>
          <s-stack gap="small-300">
            {blocks.map((block) => (
              <s-box key={block.handle} padding="base" borderWidth="base" borderRadius="base">
                <s-stack direction="inline" justifyContent="space-between" alignItems="center" gap="base">
                  <s-stack gap="small-300">
                    <s-text type="strong">{block.name}</s-text>
                    <s-text color="subdued">{block.note}</s-text>
                  </s-stack>
                  <s-button href={block.link} target="_blank">
                    Add to theme
                  </s-button>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
          <s-text color="subdued">
            Already added a block? Opening its button again adds another copy. If you only want one, remove the extra in the theme editor.
          </s-text>
        </s-stack>
      </s-section>

      <s-section heading="Free gifts: turn on the app embed">
        <s-stack gap="base">
          <s-paragraph>
            Free gifts are added to the cart (and removed again if the cart drops below the amount) by the BundleBee core app embed. Turn it on
            once. It can also show a bar telling shoppers how close they are to the gift.
          </s-paragraph>
          <s-stack direction="inline">
            <s-button variant="primary" href={embedLink} target="_blank">
              Turn on the app embed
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
        <s-stack gap="small-200">
          {supportEmail ? (
            <s-paragraph>
              Email us at <s-link href={`mailto:${supportEmail}`}>{supportEmail}</s-link> with your store address and what you expected to see.
            </s-paragraph>
          ) : (
            <s-paragraph>Contact the app&apos;s support from its page in the Shopify App Store.</s-paragraph>
          )}
          <s-text color="subdued">If your theme does not use sections everywhere (an older, non-Online Store 2.0 theme), app blocks cannot be added; contact support.</s-text>
        </s-stack>
      </s-section>

      <s-section heading="What's new">
        <s-stack gap="small-200">
          {CHANGELOG.map((entry) => (
            <s-paragraph key={entry.date}>
              <s-text type="strong">{entry.date}</s-text> {entry.text}
            </s-paragraph>
          ))}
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
