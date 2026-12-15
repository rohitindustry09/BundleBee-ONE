import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { CancelPlan } from "../components/CancelPlan";
import { FreePlanMeter, useApprovePlan } from "../components/FreePlanBanner";
import { Icon, IconTile } from "../components/ui/icons";
import { Badge, Button, Card, Notice, Page } from "../components/ui/ui";
import db from "../db.server";
import { estimateMonth, formatUsd, FREE_ORDERS, ORDER_CAP_CENTS, PERIOD_CAP_CENTS, RATE_HIGH_BP, RATE_LOW_BP, SLAB_CENTS } from "../lib/billing-fee";
import { offerSales, periodSummary } from "../lib/billing-report";
import { freePlan } from "../lib/free-plan";
import { periodKeyFor } from "../lib/billing-period";
import { ESTIMATE_MAX, stepEstimate } from "../lib/estimate-step";
import { approvalReturnUrl } from "../lib/billing-return";
import { cancelSubscription, createSubscription, getActiveSubscription } from "../services/billing-shopify.server";
import { DEV_STORES_FREE, isTestBilling, shopCurrency, syncBilling } from "../services/billing-status.server";
import type { BillingStatus } from "../services/billing-status.server";
import { getOffers } from "../services/offers.server";
import { logAndUse } from "../lib/fallback";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  // The currency and the offers do not depend on the plan, so they are asked for while it is synced: one wait, not two.
  const [synced, currency, config] = await Promise.all([
    syncBilling(admin, shop).catch(logAndUse(`Could not read the plan for ${shop}`, null)),
    shopCurrency(admin),
    getOffers(admin),
  ]);
  const billing = await db.billingShop.findUnique({ where: { shop } });
  // If Shopify cannot be asked right now, the last saved state is used.
  const status: BillingStatus = synced ?? (billing?.status as BillingStatus | undefined) ?? "pending";
  const periodKey = periodKeyFor(billing?.periodStart ?? null, new Date());
  const [usage, events] = await Promise.all([
    db.billingUsage.findUnique({ where: { shop_periodKey: { shop, periodKey } } }),
    db.billingEvent.findMany({ where: { shop, periodKey }, select: { byOffer: true, bundleCents: true, free: true }, take: 2000 }),
  ]);
  const titles = Object.fromEntries(config.offers.map((offer) => [offer.id, offer.title]));
  const orders = events.length;
  return {
    status,
    // BundleBee measures bundle sales in US dollars only, so a store that sells in another currency is told so.
    devStoresFree: DEV_STORES_FREE,
    otherCurrency: currency && currency.toUpperCase() !== "USD" ? currency.toUpperCase() : null,
    test: isTestBilling(),
    period: periodSummary(usage),
    free: status === "pending" || status === "inactive" ? freePlan(usage?.orders ?? 0) : null,
    ordersThisPeriod: orders,
    bundleSalesThisPeriod: events.reduce((sum, event) => sum + event.bundleCents, 0),
    offers: offerSales(events, titles),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const intent = (await request.formData()).get("intent");
  if (intent === "cancel") return cancelPlan(admin, session.shop);
  if (intent !== "subscribe") return { url: null, error: "" };
  try {
    // eslint-disable-next-line no-undef
    const { SHOPIFY_APP_URL: base = "", SHOPIFY_API_KEY: apiKey = "" } = process.env;
    return { url: await createSubscription(admin, approvalReturnUrl(session.shop, apiKey, base), isTestBilling()), error: "" };
  } catch (error) {
    return { url: null, error: error instanceof Error ? error.message : "The plan could not be started." };
  }
};

/** Ends the paid plan: the store goes back to the free plan, and the page then reads the new state. */
async function cancelPlan(admin: Parameters<typeof cancelSubscription>[0], shop: string) {
  try {
    const subscription = await getActiveSubscription(admin);
    if (subscription) await cancelSubscription(admin, subscription.id);
    await syncBilling(admin, shop);
    return { url: null, error: "" };
  } catch (error) {
    console.error(`Could not cancel the plan for ${shop}`, error);
    return { url: null, error: error instanceof Error ? error.message : "The plan could not be cancelled." };
  }
}

interface StatusCopy {
  tone: "ok" | "info" | "warn" | "plain";
  badge: string;
  title: string;
  text: string;
}

const STATUS: Record<BillingStatus, StatusCopy> = {
  dev_free: { tone: "info", badge: "Free", title: "Development store", text: "Free while this store is in development. When it launches, choose the plan to keep using the app." },
  pending: { tone: "info", badge: "Free plan", title: "Free plan", text: "Your first 10 bundle orders each month are free. Approve the Performance plan any time so offers never pause: you pay only when bundles sell." },
  active: { tone: "ok", badge: "Active", title: "Performance plan", text: "You pay only when bundles sell. Fees and credits appear on your Shopify invoice." },
  inactive: { tone: "plain", badge: "Cancelled", title: "Plan cancelled", text: "Nothing is charged. You're back on the free plan; approve the Performance plan again whenever you like." },
};

const EXAMPLES = [500, 1000, 2000, 3000, 5000, 7000, 10000, 30000];

const RULES: [string, string][] = [
  [`Free bundle orders each month`, String(FREE_ORDERS)],
  [`Fee on bundle sales up to ${formatUsd(SLAB_CENTS)} a month`, `${RATE_LOW_BP / 100}%`],
  [`Fee on bundle sales above ${formatUsd(SLAB_CENTS)} a month`, `${RATE_HIGH_BP / 100}%`],
  ["Fee on one order never goes above (only matters for bundle items over $500 in one order)", formatUsd(ORDER_CAP_CENTS)],
  ["Fees for the whole month never go above (all orders added up)", formatUsd(PERIOD_CAP_CENTS)],
];

const PROMISES = [
  "Only the bundle items count, not the whole cart",
  "No monthly fee and no trial",
  "Refunded or cancelled orders are credited back",
  "Cancel or uninstall and charges stop at once",
  "Reinstall within 48 hours and your count carries on",
];

/** Said only while development stores really are free (see DEV_STORES_FREE), so the page never promises what it does not do. */
const DEV_STORE_PROMISE = "Development stores are always free";

/** The row of the example table the entered sales fall in: the biggest example not above them. */
const highlightedExample = (dollars: number) => [...EXAMPLES].reverse().find((amount) => amount <= dollars) ?? null;

function Tile({ label, value, note, progress }: { label: string; value: string; note?: string; progress?: number }) {
  return (
    <div className="bx-pl-tile">
      <span className="bx-pl-tile-label">{label}</span>
      <strong className="bx-pl-tile-value">{value}</strong>
      {progress !== undefined && (
        <div className="bx-pl-bar" role="presentation">
          <i style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} />
        </div>
      )}
      {note && <span className="bx-pl-tile-note">{note}</span>}
    </div>
  );
}

export default function Plans() {
  const { status, devStoresFree, otherCurrency, test, period, free: freeState, ordersThisPeriod, bundleSalesThisPeriod, offers } = useLoaderData<typeof loader>();
  const { approve, loading: approving, error: approveError } = useApprovePlan();
  const [dollars, setDollars] = useState("3000");
  const [open, setOpen] = useState(true);
  const entered = Math.max(0, Number.parseFloat(dollars) || 0);
  const estimate = estimateMonth(Math.round(entered * 100));
  const highlighted = highlightedExample(entered);

  const copy = STATUS[status];
  const free = status === "dev_free";

  return (
    <Page title="Plan & results" subtitle="What BundleBee costs, and what your bundles sold this billing period.">
      {otherCurrency && (
        <Notice tone="warn" title={`Your store sells in ${otherCurrency}`}>
          BundleBee measures bundle sales in US dollars, so orders in other currencies are not counted yet. They are never charged and do not use up your free orders.
        </Notice>
      )}
      {approveError && (
        <Notice tone="bad" title="The plan could not be started">
          {approveError}
        </Notice>
      )}

      <Card index={0}>
        <div className="bx-pl-head">
          <h2>Plan management</h2>
        </div>
        <div className="bx-pl-status">
          <IconTile name="tag" />
          <div className="bx-pl-status-text">
            <div className="bx-row" style={{ gap: 8 }}>
              <strong>{copy.title}</strong>
              <Badge tone={copy.tone}>{copy.badge}</Badge>
            </div>
            <p>{copy.text}</p>
          </div>
          {status === "pending" || status === "inactive" ? (
            <Button variant="primary" loading={approving} onClick={approve}>
              Approve the Performance plan
            </Button>
          ) : null}
          {status === "active" ? <CancelPlan /> : null}
        </div>
        {freeState && <FreePlanMeter plan={freeState} />}

        <button type="button" className="bx-pl-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide pricing details" : "Show pricing details"}
          <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : undefined }}>
            <path d="M2.5 4.5L6 8l3.5-3.5" />
          </svg>
        </button>

        <div className={`bx-collapse${open ? " is-open" : ""}`} aria-hidden={!open}>
          <div className="bx-pl-detail">
            <table className="bx-pl-table">
              <thead>
                <tr>
                  <th>How you are charged</th>
                  <th className="is-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {RULES.map(([rule, value]) => (
                  <tr key={rule}>
                    <td>{rule}</td>
                    <td className="is-num">
                      <strong>{value}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="bx-pl-promises">
              {(devStoresFree ? [...PROMISES, DEV_STORE_PROMISE] : PROMISES).map((promise) => (
                <li key={promise}>
                  <span className="bx-pl-check" aria-hidden="true">
                    <Icon name="check" size={12} />
                  </span>
                  {promise}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {free && <p className="bx-pl-foot bx-pl-foot--center">Test charge - you won&apos;t be billed while this store is in development.</p>}
        {!free && test && <p className="bx-pl-foot bx-pl-foot--center">Test charges are on - nothing here is billed.</p>}
      </Card>

      <Card index={1}>
        <div className="bx-row" style={{ justifyContent: "space-between" }}>
          <h2>This billing period</h2>
          <Link to="/app/plans/billing">See every charge</Link>
        </div>
        <div className="bx-pl-tiles">
          <Tile label="Bundle sales" value={formatUsd(bundleSalesThisPeriod)} note={`${ordersThisPeriod} order${ordersThisPeriod === 1 ? "" : "s"} in total`} />
          {!free && <Tile label="Fees so far" value={formatUsd(period.feeCents)} progress={period.feeCents / PERIOD_CAP_CENTS} note={period.capHit ? "Limit reached: no more fees this period" : `${formatUsd(period.capLeftCents)} left before the ${formatUsd(PERIOD_CAP_CENTS)} limit`} />}
          {!free && <Tile label="Free orders left" value={`${period.freeLeft} of ${FREE_ORDERS}`} progress={(FREE_ORDERS - period.freeLeft) / FREE_ORDERS} note="Resets each billing period" />}
        </div>
      </Card>

      <Card index={2}>
        <h2>Sales by offer</h2>
        {offers.length === 0 ? (
          <p className="bx-muted">No bundle orders yet this period. Sales appear here as soon as a shopper buys an offer.</p>
        ) : (
          <ul className="bx-pl-offers">
            {offers.map((offer) => (
              <li key={offer.id}>
                <div className="bx-pl-offer-row">
                  <span>{offer.title}</span>
                  <span>
                    <strong>{formatUsd(offer.cents)}</strong> <em>{Math.round(offer.share * 100)}%</em>
                  </span>
                </div>
                <div className="bx-pl-bar" role="presentation">
                  <i style={{ width: `${Math.round(offer.share * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card index={3}>
        <h2>Estimate a month</h2>
        <div className="bx-pl-estimate">
          <div className="bx-pl-input">
            <label htmlFor="bx-estimate">Monthly bundle sales</label>
            <div>
              <i aria-hidden="true">$</i>
              <input id="bx-estimate" type="number" inputMode="decimal" min="0" max={ESTIMATE_MAX} step="100" value={dollars} onChange={(event) => setDollars(event.target.value)} />
              <span className="bx-pl-stepper">
                <button type="button" aria-label="Increase monthly bundle sales" onClick={() => setDollars(String(stepEstimate(dollars, 1)))}>
                  <svg viewBox="0 0 12 12" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 7.5L6 4l3.5 3.5" />
                  </svg>
                </button>
                <button type="button" aria-label="Decrease monthly bundle sales" onClick={() => setDollars(String(stepEstimate(dollars, -1)))}>
                  <svg viewBox="0 0 12 12" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 4.5L6 8l3.5-3.5" />
                  </svg>
                </button>
              </span>
            </div>
          </div>
          <div className="bx-pl-result" aria-live="polite">
            <span>About</span>
            <strong>{formatUsd(estimate.final)}</strong>
            <span>a month</span>
            <small>{estimate.beforeCap > estimate.final ? `${formatUsd(estimate.beforeCap)} before the ${formatUsd(PERIOD_CAP_CENTS)} monthly cap` : "Below the monthly cap"}</small>
          </div>
        </div>
        <table className="bx-pl-table">
          <thead>
            <tr>
              <th>Monthly bundle sales</th>
              <th className="is-num">Monthly bill</th>
            </tr>
          </thead>
          <tbody>
            {EXAMPLES.map((amount) => (
              <tr key={amount} className={amount === highlighted ? "is-on" : undefined}>
                <td>{formatUsd(amount * 100)}</td>
                <td className="is-num">
                  <strong>{formatUsd(estimateMonth(amount * 100).final)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="bx-muted bx-pl-note">The free orders and the per-order limit depend on order counts and can lower the bill. Charges are billed by Shopify in US dollars. BundleBee reads each order&apos;s bundle items and totals to work out the fee, and never reads customer details.</p>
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
