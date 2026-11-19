import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRevalidator, useRouteError } from "react-router";
import { SProgress } from "../components/ui/controls";
import { Badge, Button, Card, ConfirmDialog, Notice, Page, Section, Stat, stagger } from "../components/ui/ui";
import { boundary } from "@shopify/shopify-app-react-router/server";
import type { Analytics } from "../lib/analytics";
import { IconTile } from "../components/ui/icons";
import { iconOf } from "../lib/offer-icons";
import { TYPE_LABEL } from "../lib/offer-templates";
import { PLANS } from "../lib/plans";
import { setupProgress, setupSteps } from "../lib/setup-steps";
import type { StepStatus } from "../lib/setup-steps";
import { embedEditorLink } from "../lib/theme-links";
import { offerWarnings, overlapWarnings } from "../lib/offer-health";
import { deleteAutomaticDiscount, fetchProductInfo, findStrayDiscounts, getDiscountIds, getOffers, listActiveDiscounts, removeStrayDiscounts, storefrontProductIds } from "../services/offers.server";
import { getDiscountsStatus, getPlan } from "../services/store-status.server";
import { listThemes } from "../services/themes.server";
import { authenticate } from "../shopify.server";
import type { loader as analyticsLoader } from "./app.analytics";

/** How often the setup status re-checks the store while the page is open and visible. */
const REFRESH_MS = 30_000;
/** How often the order numbers are read again (they are slower to get). */
const ANALYTICS_MS = 5 * 60_000;

/** "Remove the extras": deletes leftover BundleBee discounts that stack on the real one. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "delete-discount") {
    const result = await deleteAutomaticDiscount(admin, String(form.get("id") ?? ""), await getDiscountIds(admin));
    return { removed: result.ok ? 1 : 0, message: result.ok ? "" : result.message };
  }
  if (intent !== "cleanup") return { removed: 0, message: "" };
  return { removed: await removeStrayDiscounts(admin, await getDiscountIds(admin)), message: "" };
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const config = await getOffers(admin);
  const [discountIds, themes, plan] = await Promise.all([getDiscountIds(admin), listThemes(admin), getPlan(admin)]);
  const discount = await getDiscountsStatus(admin, discountIds);
  const strays = (await findStrayDiscounts(admin, discountIds)).length;
  const storeDiscounts = await listActiveDiscounts(admin, discountIds);

  const enabled = config.offers.filter((offer) => offer.enabled);
  const live = themes?.find((theme) => theme.live) ?? null;
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";

  const embedLink = embedEditorLink(session.shop, apiKey);
  const embed = live?.embed ?? null;

  const steps = setupSteps({
    enabledCount: enabled.length,
    discountState: discount.state,
    themeReadable: themes !== null,
    embed,
    embedLink,
  });

  // Offers with a product that is gone or out of stock quietly show less: count them for a banner.
  const info = await fetchProductInfo(admin, storefrontProductIds(enabled)).catch(() => null);
  const overlaps = overlapWarnings(config.offers);
  const needAttention = enabled.filter((offer) => (info ? offerWarnings(offer, info).length > 0 : false) || (overlaps[offer.id]?.length ?? 0) > 0).length;

  const recent = config.offers.slice(-6).reverse().map((offer) => ({
    id: offer.id,
    title: offer.title,
    type: TYPE_LABEL[offer.type],
    icon: iconOf(offer),
    enabled: offer.enabled,
    warned: (info ? offerWarnings(offer, info).length > 0 : false) || (overlaps[offer.id]?.length ?? 0) > 0,
  }));

  const limit = plan ? PLANS[plan].activeOffers : null;
  return {
    // Shown to ask for a review, but only once an offer has actually been used in an order.
    // eslint-disable-next-line no-undef
    reviewUrl: process.env.APP_STORE_REVIEW_URL ?? null,
    discount,
    needAttention,
    strays,
    storeDiscounts,
    recent,
    totalOffers: config.offers.length,
    activeOffers: enabled.length,
    steps,
    progress: setupProgress(steps),
    themesReadable: themes !== null,
    plan: plan ? { name: PLANS[plan].name, limit, used: enabled.length } : null,
    // Offers are on but the one theme switch is not: the single thing to fix.
    embedLink: enabled.length > 0 && themes !== null && embed !== "added" ? embedLink : null,
  };
};

const DISCOUNT_BADGE = {
  ACTIVE: { tone: "ok", label: "Discount live" },
  SCHEDULED: { tone: "warn", label: "Discount scheduled" },
  EXPIRED: { tone: "bad", label: "Discount expired" },
  MISSING: { tone: "plain", label: "Discount not created yet" },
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

function RefreshButton() {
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
    // Only revalidate is used, and its identity changes between idle and loading: do not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Button variant="ghost" small loading={revalidator.state === "loading"} onClick={() => revalidator.revalidate()}>
      Refresh
    </Button>
  );
}

function Skeletons() {
  return (
    <div className="bx-grid" aria-busy="true" aria-label="Loading order numbers">
      {[0, 1, 2, 3].map((n) => (
        <Card key={n} index={n}>
          <div className="bx-skel" style={{ height: 14, width: "55%" }} />
          <div className="bx-skel" style={{ height: 32, width: "70%", marginTop: 12 }} />
        </Card>
      ))}
    </div>
  );
}

function OrderNumbers({ analytics, currency, sampled, days }: { analytics: Analytics; currency: string | null; sampled: boolean; days: number }) {
  const lift = analytics.liftPercent;
  const money = (value: number) => formatMoney(value, currency);
  return (
    <div className="bx-stack">
      <div className="bx-grid">
        <Stat index={0} icon="bag" label="Orders with an offer" value={analytics.ordersWithOffers} note={`of ${analytics.orders} orders`} />
        <Stat index={1} icon="trending-up" label="Revenue from those orders" value={analytics.revenueWithOffers ?? 0} format={money} />
        <Stat index={2} icon="tag" label="Discounts given" value={analytics.discountGiven ?? 0} format={money} />
        <Stat
          index={3}
          icon="layers"
          label="Average order value"
          value={analytics.aovWith ?? 0}
          format={money}
          note={
            lift === null ? (
              "No orders without an offer to compare"
            ) : (
              <>
                <span className={lift >= 0 ? "bx-trend-up" : undefined}>
                  {lift >= 0 ? "▲ +" : "▼ "}
                  {lift}%
                </span>{" "}
                vs {formatMoney(analytics.aovWithout, currency)} without
              </>
            )
          }
        />
      </div>
      {sampled && <span className="bx-muted">Based on the newest orders from the last {days} days.</span>}
      {analytics.topOffers.length > 0 && (
        <Card index={4}>
          <h2>Top offers</h2>
          <ol className="bx-rank">
            {analytics.topOffers.map((offer, index) => (
              <li key={offer.offerId ?? "other"} style={stagger(index)}>
                <span className="bx-rank-n">{index + 1}</span>
                {offer.offerId ? (
                  <Link className="bx-rank-title" to={`/app/offers/${offer.offerId}`}>
                    {offer.title}
                  </Link>
                ) : (
                  <strong className="bx-rank-title">{offer.title}</strong>
                )}
                <span className="bx-muted">
                  {offer.orders} orders · {formatMoney(offer.discount, currency)} off
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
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
    return fetcher.state === "idle" && started ? <span className="bx-muted">Could not load order numbers.</span> : <Skeletons />;
  }
  const { result } = fetcher.data;
  if ("blocked" in result) {
    return result.blocked === "protected-data" ? (
      <Notice tone="warn" title="Order results need Shopify's approval">
        To show how your offers perform, BundleBee reads your orders, which Shopify treats as protected customer data. The app has to be approved for it once, in the Shopify Dev Dashboard (your app, then API access requests, then Protected customer data access). Offers keep working in the meantime.
      </Notice>
    ) : (
      <Notice tone="warn" title="Could not read your orders">
        Results could not be loaded just now. Reopen the app and approve any updated permissions, then try again.
      </Notice>
    );
  }
  if (result.analytics.orders === 0) {
    return (
      <Card>
        <span className="bx-muted">No orders in the last {result.days} days yet. Results appear here as soon as shoppers use an offer.</span>
      </Card>
    );
  }
  if (result.analytics.ordersWithOffers === 0) {
    return (
      <Card>
        <span className="bx-muted">{`None of the ${result.analytics.orders} orders in the last ${result.days} days used an offer yet.`}</span>
      </Card>
    );
  }
  return (
    <div className="bx-stack">
      <OrderNumbers analytics={result.analytics} currency={result.currency} sampled={result.sampled} days={result.days} />
      {reviewUrl && (
        <span className="bx-muted">
          Glad your offers are working?{" "}
          <a href={reviewUrl} target="_blank" rel="noopener noreferrer">
            Leave a review
          </a>{" "}
          so other merchants can find BundleBee.
        </span>
      )}
    </div>
  );
}

/** Everything that discounts orders in the store: what else could be stacking on a BundleBee offer. */
function StoreDiscounts({ discounts }: { discounts: { id: string; title: string; how: "automatic" | "code"; ours: boolean; madeBy: string | null }[] }) {
  const fetcher = useFetcher<typeof action>();
  const [asking, setAsking] = useState<{ id: string; title: string } | null>(null);
  return (
    <Card index={3}>
      <h2>Discounts active in your store</h2>
      <p className="bx-muted" style={{ margin: "0 0 12px" }}>
        BundleBee should be the only one discounting these products. If a cart comes out cheaper than an offer says, look for another discount here. Another app's discount keeps working at checkout even after its widgets are turned off in your theme, until you turn it off in that app or deactivate it in Shopify Discounts.
      </p>
      {fetcher.data?.message && (
        <div style={{ marginBottom: 12 }}>
          <Notice tone="warn" title="That discount could not be removed here">
            {fetcher.data.message}
          </Notice>
        </div>
      )}
      <div className="bx-stack" style={{ gap: 8 }}>
        {discounts.map((discount) => (
          <div key={discount.id} className="bx-spread">
            <span className="bx-row">
              <strong>{discount.title}</strong>
              <Badge tone={discount.ours ? "ok" : discount.madeBy ? "warn" : "plain"} dot={false}>
                {discount.ours ? "BundleBee" : discount.madeBy ? `Made by ${discount.madeBy}` : discount.how === "automatic" ? "Automatic" : "Discount code"}
              </Badge>
            </span>
            {!discount.ours && discount.madeBy && (
              <Button variant="ghost" to={`shopify://admin/discounts/${discount.id.split("/").pop()}`}>
                Open in Shopify
              </Button>
            )}
            {!discount.ours && !discount.madeBy && discount.how === "automatic" && (
              <Button variant="ghost" disabled={fetcher.state !== "idle"} onClick={() => setAsking({ id: discount.id, title: discount.title })}>
                Delete
              </Button>
            )}
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={asking !== null}
        title="Delete this discount?"
        confirm="Delete discount"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) {
            const form = new FormData();
            form.set("intent", "delete-discount");
            form.set("id", asking.id);
            fetcher.submit(form, { method: "POST" });
          }
          setAsking(null);
        }}
      >
        {asking ? `"${asking.title}"` : "This discount"} will stop applying to orders right away. It will also be removed from your Shopify Discounts page.
      </ConfirmDialog>
    </Card>
  );
}

function StrayDiscounts({ count }: { count: number }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <Notice
      tone="bad"
      title={`${count} extra BundleBee ${count === 1 ? "discount is" : "discounts are"} stacking on your offers`}
      action={
        <Button
          variant="primary"
          loading={fetcher.state !== "idle"}
          onClick={() => {
            const form = new FormData();
            form.set("intent", "cleanup");
            fetcher.submit(form, { method: "POST" });
          }}
        >
          Remove the extras
        </Button>
      }
    >
      Old copies of your offers are still running at checkout, even ones you paused. That is why a deal like buy 1 get 1 free can make everything free. Removing them is safe: the offers you see here keep working.
    </Notice>
  );
}

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const discountBadge = DISCOUNT_BADGE[data.discount.state];
  const allDone = data.progress.done === data.progress.total;
  const atLimit = data.plan && data.plan.limit !== null && data.plan.used >= data.plan.limit;

  return (
    <Page title="Dashboard" actions={<RefreshButton />}>
      <section className="bx-hero">
        <div className="bx-hero-main">
          <span className={`bx-live${allDone ? "" : " bx-live--setup"}`}>
            <i aria-hidden="true" />
            {allDone ? "Live" : "Setup in progress"}
          </span>
          <h1>{allDone ? "Your offers are live" : "Finish setting up BundleBee"}</h1>
          <p>
            {allDone
              ? "Everything is set up. Create another offer, or see how shoppers use the ones you have."
              : `${data.progress.done} of ${data.progress.total} steps done. Your offers show on product pages and apply at checkout once these are finished.`}
          </p>
          <div className="bx-actions">
            <Button variant="primary" to="/app/templates">
              Create offer
            </Button>
            <Button to="/app/offers">All offers</Button>
          </div>
        </div>
        <dl className="bx-hero-facts">
          <div>
            <dt>Active offers</dt>
            <dd>{data.activeOffers}</dd>
          </div>
          <div>
            <dt>Total offers</dt>
            <dd>{data.totalOffers}</dd>
          </div>
          <div>
            <dt>Need attention</dt>
            <dd className={data.needAttention > 0 ? "is-warn" : undefined}>{data.needAttention}</dd>
          </div>
        </dl>
      </section>

      {data.strays > 0 && <StrayDiscounts count={data.strays} />}
      {data.discount.hasErrors && (
        <Notice tone="bad" title="Shopify reported an error running your discount">
          Your offers may not be applying at checkout. Open an offer and save it again to rebuild the discount; if this keeps happening, check Discounts in your Shopify admin.
        </Notice>
      )}
      {!data.themesReadable && (
        <Notice tone="warn" title="Approve the theme permission">
          BundleBee checks whether it is switched on in your theme. Reopen the app and approve the updated permissions to turn this on.
        </Notice>
      )}
      {data.embedLink && (
        <Notice
          tone="warn"
          title="Your offers are not showing on your product pages yet"
          action={
            <Button variant="primary" href={data.embedLink}>
              Turn on BundleBee
            </Button>
          }
        >
          Turn on BundleBee in your theme. It is one switch, and offers appear on their own.
        </Notice>
      )}
      {data.needAttention > 0 && (
        <Notice
          tone="warn"
          title={`${data.needAttention} ${data.needAttention === 1 ? "offer needs" : "offers need"} attention`}
          action={
            <Button to="/app/offers" small>
              See which
            </Button>
          }
        >
          A product in {data.needAttention === 1 ? "it is" : "them is"} out of stock or deleted, or it overlaps another offer, so {data.needAttention === 1 ? "it does" : "they do"} less than you set up.
        </Notice>
      )}
      {atLimit && data.plan && (
        <Notice
          tone="info"
          title={`You are using all ${data.plan.limit} offers on the ${data.plan.name} plan`}
          action={
            <Button to="/app/plans" small>
              See plans
            </Button>
          }
        >
          Upgrade to run more offers at once.
        </Notice>
      )}

      <Section title="Results" note="How your offers did over the last 30 days" action={<Badge tone={discountBadge.tone}>{discountBadge.label}</Badge>} />
      <Results reviewUrl={data.reviewUrl} />

      {data.storeDiscounts.length > 0 && <StoreDiscounts discounts={data.storeDiscounts} />}

      {data.recent.length > 0 && (
        <Card index={1}>
          <div className="bx-spread" style={{ marginBottom: 14 }}>
            <h2>Your offers</h2>
            <Button variant="ghost" small to="/app/offers">
              {data.totalOffers > data.recent.length ? `See all ${data.totalOffers}` : "Manage"} →
            </Button>
          </div>
          <div className="bx-offers bx-offers--rows">
            {data.recent.map((offer, index) => (
              <div key={offer.id} className={`bx-offer${offer.enabled ? "" : " bx-offer--off"}`} style={stagger(index)}>
                <IconTile name={offer.icon} />
                <div className="bx-offer-main">
                  <Link className="bx-offer-title" to={`/app/offers/${offer.id}`}>
                    {offer.title}
                  </Link>
                  <span className="bx-offer-sum">{offer.type}</span>
                </div>
                <Badge tone={offer.warned ? "warn" : offer.enabled ? "ok" : "plain"}>{offer.warned ? "Needs attention" : offer.enabled ? "Active" : "Paused"}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!allDone && (
        <Card index={2}>
          <h2>Setup</h2>
          <p className="bx-muted" style={{ margin: "0 0 14px" }}>
            {data.progress.done} of {data.progress.total} steps done
          </p>
          <div style={{ margin: "-6px 0 8px" }}>
            <SProgress value={data.progress.total ? data.progress.done / data.progress.total : 0} label="Setup progress" doneLabel="All set ✓" />
          </div>
          <ol className="bx-steps">
            {data.steps.map((step, index) => (
              <li key={step.id} className={`bx-step${step.status === "done" ? " bx-step--done" : ""}`} style={stagger(index)}>
                <span className="bx-step-mark" aria-hidden="true">
                  {step.status === "done" ? "✓" : index + 1}
                </span>
                <div className="bx-step-body">
                  <div className="bx-step-title">{step.title}</div>
                  <div className="bx-step-detail">{step.detail}</div>
                </div>
                {step.status !== "done" &&
                  (step.external ? (
                    <Button href={step.href} small>
                      {step.action}
                    </Button>
                  ) : (
                    <Button to={step.href} small>
                      {step.action}
                    </Button>
                  ))}
              </li>
            ))}
          </ol>
        </Card>
      )}

      {data.plan && (
        <span className="bx-muted">
          {data.plan.name} plan: {data.plan.used}
          {data.plan.limit === null ? " offers on" : ` of ${data.plan.limit} offers on`} · <Link to="/app/plans">Plans</Link>
        </span>
      )}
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
