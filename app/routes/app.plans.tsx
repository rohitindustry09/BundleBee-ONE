import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { FreePlanMeter, useApprovePlan } from "../components/FreePlanBanner";
import { Icon, IconTile } from "../components/ui/icons";
import { Badge, Button, Card, Notice, Page } from "../components/ui/ui";
import db from "../db.server";
import { estimateMonth, formatUsd, FREE_ORDERS, ORDER_CAP_CENTS, PERIOD_CAP_CENTS, RATE_HIGH_BP, RATE_LOW_BP, SLAB_CENTS, UNLIMITED_PRICE_CENTS } from "../lib/billing-fee";
import { offerSales, periodSummary } from "../lib/billing-report";
import { freePlan } from "../lib/free-plan";
import { periodKeyFor } from "../lib/billing-period";
import { approxLocal, currencySymbol, usdCents } from "../lib/currency";
import { ESTIMATE_MAX, ESTIMATE_STEP, niceStep, stepEstimate } from "../lib/estimate-step";
import type { PlanKind } from "../lib/plan-from-subscription";
import { statusCopy } from "../lib/plan-copy";
import { planSelectionUrl } from "../lib/plan-url";
import { DEV_STORES_FREE, shopCurrency, syncBilling } from "../services/billing-status.server";
import { tryRateToUsd } from "../services/exchange-rate.server";
import type { BillingStatus } from "../services/billing-status.server";
import { getOffers } from "../services/offers.server";
import { logAndUse } from "../lib/fallback";
import { authenticate } from "../shopify.server";

/** The longest the page waits for today's exchange rate: without it the page still loads, showing dollars only. */
const RATE_WAIT_MS = 3_000;

/** The store's currency and what one unit of it is worth in dollars (null when that cannot be had in time). */
async function currencyAndRate(code: string | null): Promise<{ currency: string; rate: number | null }> {
  const currency = (code ?? "USD").trim().toUpperCase() || "USD";
  if (currency === "USD") return { currency, rate: 1 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), RATE_WAIT_MS);
  });
  try {
    return { currency, rate: await Promise.race([tryRateToUsd(currency, { timeoutMs: RATE_WAIT_MS }), timeout]) };
  } finally {
    clearTimeout(timer);
  }
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  // The currency and the offers do not depend on the plan, so they are asked for while it is synced: one wait, not two.
  const [synced, money, config] = await Promise.all([
    // Coming back from Shopify's plan page (it adds plan_handle) must show the new plan, not the last one read.
    syncBilling(admin, shop, { fresh: new URL(request.url).searchParams.has("plan_handle") }).catch(logAndUse(`Could not read the plan for ${shop}`, null)),
    shopCurrency(admin)
      .catch(logAndUse(`Could not read the currency for ${shop}`, null))
      .then(currencyAndRate),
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
    plan: (status === "active" ? (billing?.plan ?? "free") : "free") as PlanKind,
    // Which plan ended and when, only for a store whose plan has ended (the saved row's last change is the uninstall).
    ended: status === "inactive" && billing ? { plan: billing.plan as PlanKind, at: billing.updatedAt.toISOString() } : null,
    devStoresFree: DEV_STORES_FREE,
    // Billing is in dollars whatever the store sells in; the page also shows amounts in the store's own currency.
    currency: money.currency,
    rate: money.rate,
    period: periodSummary(usage),
    free: status === "pending" || status === "inactive" ? freePlan(usage?.orders ?? 0) : null,
    ordersThisPeriod: orders,
    bundleSalesThisPeriod: events.reduce((sum, event) => sum + event.bundleCents, 0),
    offers: offerSales(events, titles),
  };
};

/**
 * Picking, changing or cancelling a plan happens on Shopify's own plan page, so this only says where that page is.
 * The merchant is sent there in the top window, since it lives outside the app's frame.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const intent = (await request.formData()).get("intent");
  if (intent !== "subscribe") return { url: null, error: "" };
  const url = planSelectionUrl(session.shop);
  return url ? { url, error: "" } : { url: null, error: "The plan page could not be opened for this store." };
};

const EXAMPLES = [500, 1000, 2000, 3000, 5000, 7000, 10000, 30000];

/** A row of the price table: what it is, the amount as written, and the amount in dollar cents when it is money. */
const RULES: [string, string, number?][] = [
  [`Free bundle orders each month`, String(FREE_ORDERS)],
  [`Fee on bundle sales up to ${formatUsd(SLAB_CENTS)} a month`, `${RATE_LOW_BP / 100}%`],
  [`Fee on bundle sales above ${formatUsd(SLAB_CENTS)} a month`, `${RATE_HIGH_BP / 100}%`],
  ["Fee on one order never goes above (only matters for bundle items over $500 in one order)", formatUsd(ORDER_CAP_CENTS), ORDER_CAP_CENTS],
  ["Fees for the whole month never go above (all orders added up)", formatUsd(PERIOD_CAP_CENTS), PERIOD_CAP_CENTS],
];

const PROMISES = [
  "Only the bundle items count, not the whole cart",
  `Performance has no monthly fee; Unlimited is a flat ${formatUsd(UNLIMITED_PRICE_CENTS)} a month`,
  "The fee on a refunded or cancelled order is taken off",
  "Change or cancel any time on Shopify's plan page; uninstall and the plan ends at once",
  "Reinstall within 48 hours and your count carries on",
];

/** Said only while development stores really are free (see DEV_STORES_FREE), so the page never promises what it does not do. */
const DEV_STORE_PROMISE = "Development stores are always free";

/** The row of the example table the entered sales fall in: the biggest example not above them. */
const highlightedExample = (dollars: number) => [...EXAMPLES].reverse().find((amount) => amount <= dollars) ?? null;

/** The store's own currency and the dollar value of one unit of it, when both are known. */
interface LocalMoney {
  code: string;
  rate: number;
}

/** A dollar amount's worth in the store's own currency, small and muted next to it; nothing for a dollar store. */
function Also({ usd, local }: { usd: number; local: LocalMoney | null }) {
  const text = local ? approxLocal(usd, local.code, local.rate) : "";
  return text ? <small className="bx-local">{text}</small> : null;
}

function Tile({ label, value, also, note, progress }: { label: string; value: string; also?: string; note?: string; progress?: number }) {
  return (
    <div className="bx-pl-tile">
      <span className="bx-pl-tile-label">{label}</span>
      <strong className="bx-pl-tile-value">{value}</strong>
      {also && <span className="bx-pl-tile-also">{also}</span>}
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
  const { status, plan, ended, devStoresFree, currency, rate, period, free: freeState, ordersThisPeriod, bundleSalesThisPeriod, offers } = useLoaderData<typeof loader>();
  const { approve, loading: approving, error: approveError } = useApprovePlan();
  // A store that sells in another currency sees amounts in it as well, when today's rate is known; billing stays in dollars.
  const local: LocalMoney | null = currency !== "USD" && rate ? { code: currency, rate } : null;
  const step = local ? niceStep(ESTIMATE_STEP / local.rate) : ESTIMATE_STEP;
  const max = local ? Math.round(ESTIMATE_MAX / local.rate) : ESTIMATE_MAX;
  const [dollars, setDollars] = useState(local ? String(niceStep(3000 / local.rate)) : "3000");
  const [open, setOpen] = useState(true);
  const entered = Math.max(0, Number.parseFloat(dollars) || 0);
  const enteredCents = Math.round(entered * 100);
  const enteredUsdCents = local ? usdCents(enteredCents, local.rate) : enteredCents;
  const estimate = estimateMonth(enteredUsdCents);
  const highlighted = highlightedExample(enteredUsdCents / 100);

  const copy = statusCopy(status, plan, ended);
  const free = status === "dev_free";
  const flat = status === "active" && plan === "unlimited";

  return (
    <Page title="Plan & results" subtitle="What BundleBee costs, and what your bundles sold this billing period.">
      {currency !== "USD" && (
        <Notice tone="info" title={`Your store sells in ${currency}`}>
          {local
            ? `Every order counts, in any currency. Plan prices are set in US dollars; Shopify shows them to you in your billing currency and converts each charge when it is issued. Amounts in ${currency} on this page are only a guide, at today's rate (1 ${currency} is about $${local.rate.toPrecision(3)}), so the dollar figure is the price.`
            : `Every order counts, in any currency. Plan prices are set in US dollars; Shopify shows them to you in your billing currency and converts each charge when it is issued. Today's exchange rate for ${currency} could not be loaded, so only dollar amounts are shown here for now.`}
        </Notice>
      )}
      {approveError && (
        <Notice tone="bad" title="The plan page could not be opened">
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
              Choose a plan
            </Button>
          ) : null}
          {status === "active" ? (
            <Button variant="secondary" loading={approving} onClick={approve}>
              Change or cancel plan
            </Button>
          ) : null}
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
                  <th>How the Performance plan charges</th>
                  <th className="is-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {RULES.map(([rule, value, cents]) => (
                  <tr key={rule}>
                    <td>{rule}</td>
                    <td className="is-num">
                      {cents !== undefined && <Also usd={cents} local={local} />}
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
      </Card>

      <Card index={1}>
        <div className="bx-row" style={{ justifyContent: "space-between" }}>
          <h2>This billing period</h2>
          <Link to="/app/plans/billing">See every charge</Link>
        </div>
        <div className="bx-pl-tiles">
          <Tile label="Bundle sales" value={formatUsd(bundleSalesThisPeriod)} also={local ? approxLocal(bundleSalesThisPeriod, local.code, local.rate) : undefined} note={`${ordersThisPeriod} order${ordersThisPeriod === 1 ? "" : "s"} in total`} />
          {flat && <Tile label="Plan charge" value={formatUsd(UNLIMITED_PRICE_CENTS)} also={local ? approxLocal(UNLIMITED_PRICE_CENTS, local.code, local.rate) : undefined} note="A month, flat. No fee per order." />}
          {!free && !flat && <Tile label="Fees so far" value={formatUsd(period.feeCents)} also={local ? approxLocal(period.feeCents, local.code, local.rate) : undefined} progress={period.feeCents / PERIOD_CAP_CENTS} note={period.capHit ? "Limit reached: no more fees this period" : `${formatUsd(period.capLeftCents)} left before the ${formatUsd(PERIOD_CAP_CENTS)} limit`} />}
          {!free && !flat && <Tile label="Free orders left" value={`${period.freeLeft} of ${FREE_ORDERS}`} progress={(FREE_ORDERS - period.freeLeft) / FREE_ORDERS} note="Resets each billing period" />}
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
                    <Also usd={offer.cents} local={local} /> <strong>{formatUsd(offer.cents)}</strong> <em>{Math.round(offer.share * 100)}%</em>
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
              <i aria-hidden="true">{local ? currencySymbol(local.code) : "$"}</i>
              <input id="bx-estimate" type="number" inputMode="decimal" min="0" max={max} step={step} value={dollars} onChange={(event) => setDollars(event.target.value)} />
              <span className="bx-pl-stepper">
                <button type="button" aria-label="Increase monthly bundle sales" onClick={() => setDollars(String(stepEstimate(dollars, 1, step, max)))}>
                  <svg viewBox="0 0 12 12" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 7.5L6 4l3.5 3.5" />
                  </svg>
                </button>
                <button type="button" aria-label="Decrease monthly bundle sales" onClick={() => setDollars(String(stepEstimate(dollars, -1, step, max)))}>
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
            <Also usd={estimate.final} local={local} />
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
                <td>
                  <Also usd={amount * 100} local={local} /> {formatUsd(amount * 100)}
                </td>
                <td className="is-num">
                  <Also usd={estimateMonth(amount * 100).final} local={local} /> <strong>{formatUsd(estimateMonth(amount * 100).final)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="bx-muted bx-pl-note">The free orders and the per-order limit depend on order counts and can lower the bill. Unlimited is a flat {formatUsd(UNLIMITED_PRICE_CENTS)} a month, so it never costs less than Performance: choose it if you prefer one fixed bill. Prices are set in US dollars, and Shopify converts each charge to your billing currency when it is issued, so the amount on your invoice follows that day&apos;s exchange rate.{local ? ` Amounts in ${local.code} are only a guide, at today's rate from the European Central Bank and ExchangeRate-API.` : ""} BundleBee reads each order&apos;s bundle items and totals to work out the fee, and never reads customer details.</p>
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
