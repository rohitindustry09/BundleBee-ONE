import { useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRevalidator, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { productIdsOf } from "../lib/offer-products";
import { setupProgress, setupSteps } from "../lib/setup-steps";
import type { StepStatus } from "../lib/setup-steps";
import { blockEditorLink } from "../lib/theme-links";
import { getDiscountId, getOffers } from "../services/offers.server";
import { getDiscountStatus } from "../services/store-status.server";
import { listThemes } from "../services/themes.server";
import { authenticate } from "../shopify.server";

/** How often the page re-checks the store while it is open and visible, so it stays live. */
const REFRESH_MS = 15_000;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [config, discountId, themes] = await Promise.all([getOffers(admin), getDiscountId(admin), listThemes(admin)]);
  const discount = await getDiscountStatus(admin, discountId);

  const quantity = config.offers.filter((offer) => offer.type === "quantity");
  const bundles = config.offers.filter((offer) => offer.type === "bundle");
  const enabledCount = config.offers.filter((offer) => offer.enabled).length;
  const liveBlock = themes?.find((theme) => theme.live)?.block ?? null;
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";

  const steps = setupSteps({
    offerCount: config.offers.length,
    enabledCount,
    bundleCount: bundles.length,
    discountState: discount.state,
    liveBlock,
  });

  return {
    checkedAt: new Date().toISOString(),
    quantityOn: quantity.filter((offer) => offer.enabled).length,
    quantityTotal: quantity.length,
    bundleOn: bundles.filter((offer) => offer.enabled).length,
    bundleTotal: bundles.length,
    productsCovered: productIdsOf(config.offers).length,
    discount,
    steps,
    progress: setupProgress(steps),
    themesReadable: themes !== null,
    themes: (themes ?? []).map((theme) => ({
      ...theme,
      editorLink: blockEditorLink(session.shop, apiKey, theme.id),
    })),
  };
};

const STEP_BADGE: Record<StepStatus, { tone: "success" | "caution" | "neutral"; label: string }> = {
  done: { tone: "success", label: "Done" },
  todo: { tone: "caution", label: "To do" },
  unknown: { tone: "neutral", label: "Can't check" },
};

const DISCOUNT_BADGE = {
  ACTIVE: { tone: "success", label: "Live" },
  SCHEDULED: { tone: "caution", label: "Scheduled" },
  EXPIRED: { tone: "critical", label: "Expired" },
  MISSING: { tone: "neutral", label: "Not created yet" },
} as const;

const BLOCK_BADGE = {
  added: { tone: "success", label: "Block added" },
  disabled: { tone: "caution", label: "Block switched off" },
  missing: { tone: "caution", label: "Block not added" },
  unreadable: { tone: "neutral", label: "Can't add blocks" },
} as const;

function LiveIndicator({ checkedAt }: { checkedAt: string }) {
  const revalidator = useRevalidator();
  const [time, setTime] = useState("");

  useEffect(() => {
    setTime(new Date(checkedAt).toLocaleTimeString());
  }, [checkedAt]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") revalidator.revalidate();
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
    // The revalidator object changes identity as it moves between idle and loading; its
    // revalidate function is what is used, and re-subscribing on every change would reset the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <s-stack direction="inline" gap="small-200" alignItems="center">
      <s-badge tone="success">Live</s-badge>
      <s-text color="subdued">{time ? `Checked ${time}` : "Checking…"}</s-text>
      <s-button
        variant="tertiary"
        loading={revalidator.state === "loading" ? true : undefined}
        onClick={() => revalidator.revalidate()}
      >
        Refresh
      </s-button>
    </s-stack>
  );
}

export default function Home() {
  const data = useLoaderData<typeof loader>();
  const discountBadge = DISCOUNT_BADGE[data.discount.state];
  const allDone = data.progress.done === data.progress.total;

  return (
    <s-page heading="BundleBee">
      <s-button slot="primary-action" variant="primary" href="/app/bundles/templates">
        Create bundle group
      </s-button>
      <s-button slot="secondary-actions" href="/app/offers/templates">
        Create quantity break
      </s-button>

      {data.discount.hasErrors && (
        <s-banner tone="critical" heading="Shopify reported an error running your discount">
          Your offers may not be applying at checkout. Open an offer and save it again to rebuild the discount; if
          this keeps happening, check Settings, then Discounts, in your Shopify admin.
        </s-banner>
      )}
      {!data.themesReadable && (
        <s-banner tone="warning" heading="Approve the new theme permission">
          BundleBee now checks whether the Bundle offer block is on your product page. Reopen the app and approve
          the updated permissions to turn this on. Everything else keeps working in the meantime.
        </s-banner>
      )}

      <s-section>
        <s-stack gap="base">
          <s-stack direction="inline" justifyContent="space-between" alignItems="center">
            <s-heading>{allDone ? "You're all set" : "Get BundleBee running"}</s-heading>
            <LiveIndicator checkedAt={data.checkedAt} />
          </s-stack>
          <s-stack gap="small-200">
            <progress
              value={data.progress.done}
              max={data.progress.total}
              aria-label={`Setup progress: ${data.progress.done} of ${data.progress.total} steps done`}
              style={{ width: "100%", height: 8 }}
            />
            <s-text color="subdued">
              {data.progress.done} of {data.progress.total} steps done
            </s-text>
          </s-stack>
          <s-stack gap="small-300">
            {data.steps.map((step) => {
              const badge = STEP_BADGE[step.status];
              return (
                <s-box key={step.id} padding="base" borderWidth="base" borderRadius="base">
                  <s-stack direction="inline" justifyContent="space-between" alignItems="center" gap="base">
                    <s-stack gap="small-300">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-badge tone={badge.tone}>{badge.label}</s-badge>
                        <s-text type="strong">{step.title}</s-text>
                      </s-stack>
                      <s-text color="subdued">{step.detail}</s-text>
                    </s-stack>
                    {step.status !== "done" && <s-button href={step.href}>{step.action}</s-button>}
                  </s-stack>
                </s-box>
              );
            })}
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading="Right now">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-300">
              <s-text color="subdued">Quantity breaks on</s-text>
              <s-heading>
                {data.quantityOn} <s-text color="subdued">of {data.quantityTotal}</s-text>
              </s-heading>
              <s-link href="/app/offers">Manage</s-link>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-300">
              <s-text color="subdued">Bundle groups on</s-text>
              <s-heading>
                {data.bundleOn} <s-text color="subdued">of {data.bundleTotal}</s-text>
              </s-heading>
              <s-link href="/app/bundles">Manage</s-link>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-300">
              <s-text color="subdued">Products covered</s-text>
              <s-heading>{data.productsCovered}</s-heading>
              <s-text color="subdued">across all offers</s-text>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-300">
              <s-text color="subdued">Times applied to orders</s-text>
              <s-heading>{data.discount.timesUsed}</s-heading>
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-badge tone={discountBadge.tone}>{discountBadge.label}</s-badge>
              </s-stack>
            </s-stack>
          </s-box>
        </s-grid>
      </s-section>

      {data.bundleTotal > 0 && (
        <s-section heading="Your themes">
          {data.themes.length === 0 ? (
            <s-text color="subdued">Theme status will show here once the theme permission is approved.</s-text>
          ) : (
            <s-stack gap="small-300">
              {data.themes.map((theme) => {
                const badge = theme.block ? BLOCK_BADGE[theme.block] : null;
                return (
                  <s-box key={theme.id} padding="base" borderWidth="base" borderRadius="base">
                    <s-stack direction="inline" justifyContent="space-between" alignItems="center" gap="base">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-text type="strong">{theme.name}</s-text>
                        {theme.live && <s-badge tone="info">Live theme</s-badge>}
                        {badge && <s-badge tone={badge.tone}>{badge.label}</s-badge>}
                      </s-stack>
                      {theme.supportsBlocks && theme.block !== "added" && (
                        <s-button href={theme.editorLink} target="_blank">
                          Add the block
                        </s-button>
                      )}
                    </s-stack>
                  </s-box>
                );
              })}
            </s-stack>
          )}
        </s-section>
      )}

      <s-section heading="Start from a template">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-200">
              <s-heading>Quantity breaks</s-heading>
              <s-text color="subdued">Volume discount, Buy 1 get 1 free, Buy 2 get 3 free.</s-text>
              <s-button href="/app/offers/templates">Browse templates</s-button>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-200">
              <s-heading>Complete the bundle</s-heading>
              <s-text color="subdued">A main product plus partners, shown on the product page.</s-text>
              <s-button href="/app/bundles/templates">Browse templates</s-button>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack gap="small-200">
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-heading>Build a box, subscriptions, gifts</s-heading>
                <s-badge tone="neutral">Coming soon</s-badge>
              </s-stack>
              <s-text color="subdued">On the roadmap; they need a different kind of Shopify extension.</s-text>
            </s-stack>
          </s-box>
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
