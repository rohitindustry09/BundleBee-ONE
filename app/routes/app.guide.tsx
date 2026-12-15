import { useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useLiveRefresh } from "../components/useLiveRefresh";
import { Badge, Button, Card, Page } from "../components/ui/ui";
import { blockEditorLink, embedEditorLink, OFFERS_BLOCK_NAME } from "../lib/theme-links";
import { blockPill, embedPill } from "../lib/theme-pill";
import { listThemes } from "../services/themes.server";
import { authenticate } from "../shopify.server";

/** How often the setup status re-checks the theme while the page is open: quick, so it follows the merchant's clicks. */
const LIVE_MS = 5_000;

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
    question: "Is there a limit on how many offers I can run?",
    answer: "No. You can run as many offers as you like. Pausing an offer keeps it, so you can turn it back on later.",
  },
  {
    question: "Where can I see what I have been charged?",
    answer: "Open Billing log (from Plan & results, or See every charge on the Hive). It lists every charged order with its fee and any refund credit, and the total appears on your Shopify invoice.",
  },
  {
    question: "Does the countdown timer end the discount?",
    answer: "No, it is display only. Use a start and end date under Advanced for a real end.",
  },
];

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  const id = `faq-${question.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
  return (
    <div className={`bx-faq${open ? " is-open" : ""}`}>
      <button type="button" className="bx-faq-q" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{question}</span>
        <span className="bx-faq-icon" aria-hidden="true" />
      </button>
      <div id={id} role="region" className={`bx-collapse${open ? " is-open" : ""}`} aria-hidden={!open}>
        <div>
          <p className="bx-faq-a">{answer}</p>
        </div>
      </div>
    </div>
  );
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";
  const live = (await listThemes(admin))?.find((theme) => theme.live) ?? null;
  return {
    embed: embedPill(live?.embed ?? null),
    block: blockPill(live?.offersBlock ?? null),
    embedLink: embedEditorLink(session.shop, apiKey),
    blockLink: blockEditorLink(session.shop, apiKey),
    // eslint-disable-next-line no-undef
    supportEmail: process.env.SUPPORT_EMAIL ?? "",
  };
};

export default function Help() {
  const { embed, block, embedLink, blockLink, supportEmail } = useLoaderData<typeof loader>();
  useLiveRefresh(LIVE_MS);

  return (
    <Page title="Help" subtitle="Everything to get your offers on your product pages, and answers when something looks off.">
      <div className="bx-grid" style={{ ["--min" as string]: "340px" }}>
        <Card index={0} lift>
          <div className="bx-step-head">
            <Badge tone="info" dot={false}>
              Step 1 · Required
            </Badge>
            <Badge tone={embed.tone}>{embed.label}</Badge>
          </div>
          <h2 style={{ marginTop: 10 }}>Turn BundleBee on in your theme</h2>
          <p className="bx-muted">
            Discounts apply in the cart and at checkout on their own. This one switch shows offers next to your Add to cart button and adds free gifts to the cart automatically.
          </p>
          <div className="bx-row" style={{ marginTop: 16 }}>
            <Button variant={embed.tone === "active" ? "secondary" : "primary"} href={embedLink}>
              {embed.tone === "active" ? "Open theme editor" : "Turn on BundleBee"}
            </Button>
            <span className="bx-muted">{embed.tone === "active" ? "BundleBee is on in your live theme." : "Press Save once in the theme editor."}</span>
          </div>
        </Card>
        <Card index={1} lift>
          <div className="bx-step-head">
            <Badge dot={false}>Step 2 · Optional</Badge>
            <Badge tone={block.tone}>{block.label}</Badge>
          </div>
          <h2 style={{ marginTop: 10 }}>Choose where offers appear</h2>
          <p className="bx-muted">
            By default offers sit above Add to cart. To place them yourself, add the &quot;{OFFERS_BLOCK_NAME}&quot; block to your product page and drag it into position.
          </p>
          <div className="bx-row" style={{ marginTop: 16 }}>
            <Button href={blockLink}>{block.tone === "active" ? "Move the block" : "Add the block"}</Button>
          </div>
        </Card>
      </div>

      <Card index={2}>
        <h2>Questions and fixes</h2>
        <div style={{ marginTop: 8 }}>
          {FAQ.map((item) => (
            <FaqItem key={item.question} {...item} />
          ))}
        </div>
      </Card>

      <Card index={3}>
        <h2>Still stuck?</h2>
        {supportEmail ? (
          <p className="bx-muted" style={{ margin: "4px 0 0" }}>
            Email us at <a href={`mailto:${supportEmail}`}>{supportEmail}</a> with your store address and what you expected to see.
          </p>
        ) : (
          <p className="bx-muted" style={{ margin: "4px 0 0" }}>
            Contact the app&apos;s support from its page in the Shopify App Store.
          </p>
        )}
        <p className="bx-muted" style={{ margin: "8px 0 0" }}>
          <a href="/privacy" target="_blank" rel="noreferrer">
            Privacy policy
          </a>
          {" · "}
          <a href="/terms" target="_blank" rel="noreferrer">
            Terms of use
          </a>
        </p>
      </Card>
    </Page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
