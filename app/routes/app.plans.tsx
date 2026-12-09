import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { Badge, Button, Card, Notice, Page } from "../components/ui/ui";
import db from "../db.server";
import { estimateMonth, formatUsd, FREE_ORDERS, ORDER_CAP_CENTS, PERIOD_CAP_CENTS, RATE_HIGH_BP, RATE_LOW_BP, SLAB_CENTS } from "../lib/billing-fee";
import { offerSales, periodSummary } from "../lib/billing-report";
import { periodKeyFor } from "../lib/billing-period";
import { createSubscription } from "../services/billing-shopify.server";
import { isTestBilling, syncBilling } from "../services/billing-status.server";
import type { BillingStatus } from "../services/billing-status.server";
import { getOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  // If Shopify cannot be asked right now, the last saved state is used.
  const status: BillingStatus =
    (await syncBilling(admin, shop).catch(() => null)) ?? ((await db.billingShop.findUnique({ where: { shop } }))?.status as BillingStatus | undefined) ?? "pending";
  const billing = await db.billingShop.findUnique({ where: { shop } });
  const periodKey = periodKeyFor(billing?.periodStart ?? null, new Date());
  const [usage, events, config] = await Promise.all([
    db.billingUsage.findUnique({ where: { shop_periodKey: { shop, periodKey } } }),
    db.billingEvent.findMany({ where: { shop, periodKey }, select: { byOffer: true, bundleCents: true, free: true }, take: 2000 }),
    getOffers(admin),
  ]);
  const titles = Object.fromEntries(config.offers.map((offer) => [offer.id, offer.title]));
  const orders = events.length;
  return {
    status,
    period: periodSummary(usage),
    ordersThisPeriod: orders,
    bundleSalesThisPeriod: events.reduce((sum, event) => sum + event.bundleCents, 0),
    offers: offerSales(events, titles),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  if (form.get("intent") !== "subscribe") return { url: null, error: "" };
  try {
    // eslint-disable-next-line no-undef
    const base = process.env.SHOPIFY_APP_URL ?? "";
    return { url: await createSubscription(admin, `${base}/app/plans`, isTestBilling()), error: "" };
  } catch (error) {
    return { url: null, error: error instanceof Error ? error.message : "The plan could not be started." };
  }
};

const STATUS: Record<BillingStatus, { tone: "ok" | "info" | "warn" | "plain"; label: string }> = {
  dev_free: { tone: "info", label: "Development store: free" },
  active: { tone: "ok", label: "Active" },
  pending: { tone: "warn", label: "Not started" },
  inactive: { tone: "plain", label: "Cancelled" },
};

const EXAMPLES = [500, 1000, 2000, 3000, 5000, 7000, 10000, 30000];

export default function Plans() {
  const { status, period, ordersThisPeriod, bundleSalesThisPeriod, offers } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const [dollars, setDollars] = useState("3000");
  const estimate = estimateMonth(Math.round((Number.parseFloat(dollars) || 0) * 100));

  useEffect(() => {
    // The approval page belongs to Shopify, so it opens in the top window, not inside the app's frame.
    if (fetcher.data?.url) window.open(fetcher.data.url, "_top");
  }, [fetcher.data]);

  const free = status === "dev_free";
  const label = STATUS[status];

  return (
    <Page title="Plan & results" subtitle="What BundleBee costs, and what your bundles sold this billing period.">
      {fetcher.data?.error && <Notice tone="bad" title="The plan could not be started">{fetcher.data.error}</Notice>}

      <Card>
        <h2>Performance plan <Badge tone={label.tone}>{label.label}</Badge></h2>
        <p>
          No monthly fee and no trial: you pay only when bundles sell. {FREE_ORDERS} bundle orders a month are free, then {RATE_LOW_BP / 100}% of bundle sales up to {formatUsd(SLAB_CENTS)}, and {RATE_HIGH_BP / 100}% above that.
          Never more than {formatUsd(ORDER_CAP_CENTS)} for one order or {formatUsd(PERIOD_CAP_CENTS)} for a month. Only the bundle items count, not the whole cart. Refunded or cancelled orders are credited back. Development stores are always free.
        </p>
        {status === "pending" && (
          <Button variant="primary" loading={fetcher.state !== "idle"} onClick={() => fetcher.submit({ intent: "subscribe" }, { method: "post" })}>
            Start the Performance plan
          </Button>
        )}
        {free && <p>This is a development store, so nothing is charged. Fees start once the store is on a paid Shopify plan and you start the plan.</p>}
      </Card>

      <Card>
        <h2>This billing period</h2>
        <ul>
          <li>Bundle sales: <strong>{formatUsd(bundleSalesThisPeriod)}</strong> from {ordersThisPeriod} order{ordersThisPeriod === 1 ? "" : "s"}</li>
          {!free && <li>Fees so far: <strong>{formatUsd(period.feeCents)}</strong> of {formatUsd(PERIOD_CAP_CENTS)} at most{period.capHit ? " (limit reached: no more fees this period)" : ""}</li>}
          {!free && <li>Free orders left: <strong>{period.freeLeft}</strong> of {FREE_ORDERS}</li>}
        </ul>
      </Card>

      <Card>
        <h2>Sales by offer</h2>
        {offers.length === 0 ? (
          <p>No bundle orders yet this period. Sales appear here as soon as a shopper buys an offer.</p>
        ) : (
          <table>
            <thead><tr><th>Offer</th><th>Bundle sales</th><th>Share</th></tr></thead>
            <tbody>
              {offers.map((offer) => (
                <tr key={offer.id}><td>{offer.title}</td><td>{formatUsd(offer.cents)}</td><td>{Math.round(offer.share * 100)}%</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card>
        <h2>Estimate a month</h2>
        <label>
          Monthly bundle sales ($){" "}
          <input type="number" min="0" value={dollars} onChange={(event) => setDollars(event.target.value)} />
        </label>
        <p>
          About <strong>{formatUsd(estimate.final)}</strong> a month{estimate.beforeCap > estimate.final ? ` (${formatUsd(estimate.beforeCap)} before the monthly limit)` : ""}. The free orders and the per-order limit can lower it.
        </p>
        <table>
          <thead><tr><th>Monthly bundle sales</th><th>Monthly bill</th></tr></thead>
          <tbody>
            {EXAMPLES.map((amount) => (
              <tr key={amount}><td>{formatUsd(amount * 100)}</td><td>{formatUsd(estimateMonth(amount * 100).final)}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>

      <p>Charges are billed by Shopify on your Shopify invoice, in US dollars. BundleBee reads each order&apos;s bundle items and totals to work out the fee, and never reads customer details.</p>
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
