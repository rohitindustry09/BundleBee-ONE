import { useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useRevalidator, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import type { Analytics } from "../lib/analytics";
import { PLANS } from "../lib/plans";
import { setupProgress, setupSteps } from "../lib/setup-steps";
import type { NeededBlock, StepStatus } from "../lib/setup-steps";
import { BLOCK_FOR_TYPE, blockEditorLink, embedEditorLink } from "../lib/theme-links";
import { TYPE_LABEL } from "../lib/offer-templates";
import type { OfferType } from "../lib/offers";
import { getDiscountIds, getOffers } from "../services/offers.server";
import { getDiscountsStatus, getPlan } from "../services/store-status.server";
import { listThemes } from "../services/themes.server";
import { authenticate } from "../shopify.server";
import type { loader as analyticsLoader } from "./app.analytics";

/** How often the setup status re-checks the store while the page is open and visible. */
const REFRESH_MS = 30_000;
/** How often the order numbers are read again (they are slower to get). */
const ANALYTICS_MS = 5 * 60_000;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const config = await getOffers(admin);
  const [discountIds, themes, plan] = await Promise.all([getDiscountIds(admin), listThemes(admin), getPlan(admin)]);
  const discount = await getDiscountsStatus(admin, discountIds);

  const enabled = config.offers.filter((offer) => offer.enabled);
  const live = themes?.find((theme) => theme.live) ?? null;
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";

  const typesInUse = [...new Set(enabled.map((offer) => offer.type))];
  const neededBlocks: NeededBlock[] = [];
  for (const type of typesInUse) {
    const block = BLOCK_FOR_TYPE[type];
    if (block && !neededBlocks.some((item) => item.handle === block.handle)) {
      neededBlocks.push({ ...block, status: live ? (live.blocks[block.handle] ?? null) : null });
    }
  }
  const giftCount = enabled.filter((offer) => offer.type === "gift").length;

  const steps = setupSteps({
    offerCount: config.offers.length,
    enabledCount: enabled.length,
    discountState: discount.state,
    themeReadable: themes !== null,
    neededBlocks,
    giftCount,
    embed: live?.embed ?? null,
  });

  const counts = Object.fromEntries(
    (Object.keys(TYPE_LABEL) as OfferType[]).map((type) => [
      type,
      { on: config.offers.filter((offer) => offer.type === type && offer.enabled).length, total: config.offers.filter((offer) => offer.type === type).length },
    ]),
  ) as Record<OfferType, { on: number; total: number }>;

  const limit = plan ? PLANS[plan].activeOffers : null;
  return {
    // Shown to ask for a review, but only once an offer has actually been used in an order.
    // eslint-disable-next-line no-undef
    reviewUrl: process.env.APP_STORE_REVIEW_URL ?? null,
    discount,
    steps,
    progress: setupProgress(steps),
    themesReadable: themes !== null,
    counts,
    plan: plan ? { name: PLANS[plan].name, limit, used: enabled.length } : null,
    missingBlocks: neededBlocks
      .filter((block) => block.status !== "added" && live?.supportsBlocks !== false)
      .map((block) => ({ name: block.name, link: blockEditorLink(session.shop, apiKey, "current", block.handle) })),
    embedLink: giftCount > 0 && live?.embed !== "added" ? embedEditorLink(session.shop, apiKey) : null,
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

function formatMoney(amount: number | null, currency: string | null): string {
  if (amount === null) return "–";
  if (!currency) return amount.toFixed(2);
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

function LiveIndicator() {
  const revalidator = useRevalidator();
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
    // The revalidator object changes identity as it moves between idle and loading; re-subscribing
    // on every change would reset the timer, and only its revalidate function is used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <s-button variant="tertiary" loading={revalidator.state === "loading" ? true : undefined} onClick={() => revalidator.revalidate()}>
      Refresh
    </s-button>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack gap="small-300">
        <s-text color="subdued">{label}</s-text>
        <s-heading>{value}</s-heading>
        {note && <s-text color="subdued">{note}</s-text>}
      </s-stack>
    </s-box>
  );
}

function OrderNumbers({ analytics, currency, sampled, days }: { analytics: Analytics; currency: string | null; sampled: boolean; days: number }) {
  const lift = analytics.liftPercent;
  return (
    <s-stack gap="base">
      <s-grid gridTemplateColumns="repeat(auto-fit, minmax(190px, 1fr))" gap="base">
        <Stat label="Orders with an offer" value={String(analytics.ordersWithOffers)} note={`of ${analytics.orders} orders`} />
        <Stat label="Revenue from those orders" value={formatMoney(analytics.revenueWithOffers, currency)} />
        <Stat label="Discounts given" value={formatMoney(analytics.discountGiven, currency)} />
        <Stat
          label="Average order value"
          value={formatMoney(analytics.aovWith, currency)}
          note={lift === null ? "No orders without an offer to compare" : `${lift >= 0 ? "+" : ""}${lift}% vs ${formatMoney(analytics.aovWithout, currency)} without`}
        />
      </s-grid>
      {sampled && <s-text color="subdued">Based on the newest orders from the last {days} days.</s-text>}
      {analytics.topOffers.length > 0 && (
        <s-table>
          <s-table-header-row>
            <s-table-header listSlot="primary">Top offers</s-table-header>
            <s-table-header>Orders</s-table-header>
            <s-table-header>Discount given</s-table-header>
          </s-table-header-row>
          <s-table-body>
            {analytics.topOffers.map((offer) => (
              <s-table-row key={offer.offerId ?? "other"}>
                <s-table-cell>{offer.offerId ? <s-link href={`/app/offers/${offer.offerId}`}>{offer.title}</s-link> : offer.title}</s-table-cell>
                <s-table-cell>{offer.orders}</s-table-cell>
                <s-table-cell>{formatMoney(offer.discount, currency)}</s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      )}
    </s-stack>
  );
}

function Results({ reviewUrl }: { reviewUrl: string | null }) {
  const fetcher = useFetcher<typeof analyticsLoader>();
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!started) {
      setStarted(true);
      fetcher.load("/app/analytics");
    }
    const timer = window.setInterval(() => fetcher.load("/app/analytics"), ANALYTICS_MS);
    return () => window.clearInterval(timer);
    // fetcher.load is stable for the life of the page; the timer must not restart when state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!fetcher.data) {
    return <s-text color="subdued">{fetcher.state === "idle" && started ? "Could not load order numbers." : "Loading order numbers…"}</s-text>;
  }
  const { result } = fetcher.data;
  if (!result) {
    return (
      <s-banner tone="warning" heading="Approve order access to see results">
        BundleBee shows how your offers perform from your recent orders. Reopen the app and approve the updated permissions to turn this on.
      </s-banner>
    );
  }
  if (result.analytics.orders === 0) return <s-text color="subdued">No orders in the last {result.days} days yet.</s-text>;
  if (result.analytics.ordersWithOffers === 0) {
    return <s-text color="subdued">{`None of the ${result.analytics.orders} orders in the last ${result.days} days used an offer yet.`}</s-text>;
  }
  return (
    <s-stack gap="base">
      <OrderNumbers analytics={result.analytics} currency={result.currency} sampled={result.sampled} days={result.days} />
      {reviewUrl && (
        <s-text color="subdued">
          Glad your offers are working? <s-link href={reviewUrl} target="_blank">Leave a review</s-link> so other merchants can find BundleBee.
        </s-text>
      )}
    </s-stack>
  );
}

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const discountBadge = DISCOUNT_BADGE[data.discount.state];
  const allDone = data.progress.done === data.progress.total;
  const atLimit = data.plan && data.plan.limit !== null && data.plan.used >= data.plan.limit;

  return (
    <s-page heading="Dashboard">
      <s-button slot="primary-action" variant="primary" href="/app/templates">
        Create offer
      </s-button>
      <s-button slot="secondary-actions" href="/app/offers">
        All offers
      </s-button>

      {data.discount.hasErrors && (
        <s-banner tone="critical" heading="Shopify reported an error running your discount">
          Your offers may not be applying at checkout. Open an offer and save it again to rebuild the discount; if this keeps happening, check
          Discounts in your Shopify admin.
        </s-banner>
      )}
      {!data.themesReadable && (
        <s-banner tone="warning" heading="Approve the theme permission">
          BundleBee checks whether its blocks are on your product page. Reopen the app and approve the updated permissions to turn this on.
        </s-banner>
      )}
      {data.missingBlocks.length > 0 && (
        <s-banner tone="warning" heading="Some offers are not on your product page yet">
          <s-stack gap="small-200">
            <s-text>Add these blocks so shoppers can see the offers:</s-text>
            <s-stack direction="inline" gap="small-200">
              {data.missingBlocks.map((block) => (
                <s-button key={block.name} href={block.link} target="_blank">
                  Add {block.name}
                </s-button>
              ))}
            </s-stack>
          </s-stack>
        </s-banner>
      )}
      {data.embedLink && (
        <s-banner tone="warning" heading="Turn on the BundleBee app embed">
          Free gifts are added to the cart by the app embed.{" "}
          <s-link href={data.embedLink} target="_blank">
            Turn it on in your theme
          </s-link>
        </s-banner>
      )}
      {atLimit && data.plan && (
        <s-banner tone="info" heading={`You are using all ${data.plan.limit} offers on the ${data.plan.name} plan`}>
          <s-link href="/app/plans">See plans</s-link> to run more offers at once.
        </s-banner>
      )}

      <s-section heading="Results, last 30 days">
        <Results reviewUrl={data.reviewUrl} />
      </s-section>

      <s-section>
        <s-stack gap="base">
          <s-stack direction="inline" justifyContent="space-between" alignItems="center">
            <s-heading>{allDone ? "You're all set" : "Get BundleBee running"}</s-heading>
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-badge tone={discountBadge.tone}>Discount: {discountBadge.label}</s-badge>
              <LiveIndicator />
            </s-stack>
          </s-stack>
          <s-stack gap="small-200">
            <progress value={data.progress.done} max={data.progress.total} aria-label={`Setup progress: ${data.progress.done} of ${data.progress.total} steps done`} style={{ width: "100%", height: 8 }} />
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

      <s-section heading="Your offers">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(190px, 1fr))" gap="base">
          {(Object.keys(data.counts) as OfferType[]).map((type) => (
            <s-box key={type} padding="base" borderWidth="base" borderRadius="base">
              <s-stack gap="small-300">
                <s-text color="subdued">{TYPE_LABEL[type]}</s-text>
                <s-heading>
                  {data.counts[type].on} <s-text color="subdued">of {data.counts[type].total} on</s-text>
                </s-heading>
                <s-link href={`/app/offers?type=${type}`}>Manage</s-link>
              </s-stack>
            </s-box>
          ))}
        </s-grid>
        {data.plan && (
          <s-box paddingBlockStart="base">
            <s-text color="subdued">
              {data.plan.name} plan: {data.plan.used}
              {data.plan.limit === null ? " offers on" : ` of ${data.plan.limit} offers on`} · <s-link href="/app/plans">Plans</s-link>
            </s-text>
          </s-box>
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
