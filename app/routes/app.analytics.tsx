import { useMemo, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AnalyticsChart } from "../components/analytics/AnalyticsChart";
import { AnalyticsFunnel } from "../components/analytics/AnalyticsFunnel";
import { DateRangePicker } from "../components/analytics/DateRangePicker";
import type { RangeChoice } from "../components/analytics/DateRangePicker";
import { RecentOrders } from "../components/analytics/RecentOrders";
import { useLiveRefresh } from "../components/useLiveRefresh";
import { useNewKeys } from "../components/useNewKeys";
import { SSelect } from "../components/ui/controls";
import { Button, Card, Page } from "../components/ui/ui";
import db from "../db.server";
import {
  addUp,
  analyticsCsv,
  bucketStarts,
  bucketUnit,
  COMPARISONS,
  comparisonRange,
  featureRows,
  funnelSteps,
  inStoreCurrency,
  METRICS,
  metricValue,
  offerRows,
  ordersIn,
  prepareOrders,
  prepareTraffic,
  resolveRange,
  series,
  singleCurrency,
  trafficIn,
} from "../lib/analytics";
import type { Comparison, DateRange, MetricId } from "../lib/analytics";
import { formatBucket, formatChange, formatDay, formatMetric } from "../lib/analytics-format";
import { TYPE_LABEL } from "../lib/offer-templates";
import { recentOrders } from "../lib/recent-orders";
import { shopCurrency } from "../services/billing-status.server";
import { getOffers } from "../services/offers.server";
import { logAndUse } from "../lib/fallback";
import { authenticate } from "../shopify.server";

/** The most recent orders read for the page; far more than a store sells in a year of bundles. */
const ORDER_LIMIT = 5000;
/** The most daily counter rows read: 100 offers for 200 days. */
const TRAFFIC_LIMIT = 20_000;
/** How often the page reads its data again while it is on screen, so a new order shows up by itself. */
const LIVE_MS = 30_000;

/** A card's hover hint. Fees are charged in dollars, so in another currency the Fees card says it shows them converted. */
const hintFor = (id: MetricId, hint: string, currency: string): string =>
  id === "fees" && currency !== "USD" ? `${hint} Fees are charged in US dollars, so they are shown here converted to ${currency} at the rate of each order.` : hint;

/** A currency code from Shopify, or dollars when it is missing or not a three-letter code. */
const validCurrency = (code: string | null): string => {
  const upper = (code ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : "USD";
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [rows, counters, config, currency] = await Promise.all([
    db.billingEvent
      .findMany({
        where: { shop: session.shop },
        select: { orderId: true, createdAt: true, bundleCents: true, orderCents: true, feeCents: true, creditedCents: true, byOffer: true, currency: true, rateToUsd: true },
        orderBy: { createdAt: "desc" },
        take: ORDER_LIMIT,
      })
      .catch(logAndUse(`Could not read the orders for ${session.shop}`, [])),
    db.offerStat
      .findMany({ where: { shop: session.shop }, select: { offerId: true, day: true, views: true, interacts: true, adds: true }, orderBy: { day: "desc" }, take: TRAFFIC_LIMIT })
      .catch(logAndUse(`Could not read the offer counters for ${session.shop}`, [])),
    getOffers(admin).catch(logAndUse(`Could not read the offers for ${session.shop}`, null)),
    shopCurrency(admin),
  ]);
  return {
    now: new Date().toISOString(),
    truncated: rows.length >= ORDER_LIMIT,
    traffic: counters,
    events: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    offers: (config?.offers ?? []).map((offer) => ({ id: offer.id, title: offer.title, type: offer.type })),
    /** The currency the store sells in, for a store with no orders yet. */
    currency: validCurrency(currency),
  };
};

const lastDayOf = (range: DateRange) => new Date(range.end.getTime() - 86_400_000);
const spanLabel = (range: DateRange) => `${formatDay(range.start)} – ${formatDay(lastDayOf(range))}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Analytics() {
  const data = useLoaderData<typeof loader>();
  useLiveRefresh(LIVE_MS);
  const now = useMemo(() => new Date(data.now), [data.now]);
  const recorded = useMemo(() => prepareOrders(data.events), [data.events]);
  const days = useMemo(() => prepareTraffic(data.traffic), [data.traffic]);
  const [choice, setChoice] = useState<RangeChoice>({ preset: "30d", custom: null });
  const [comparison, setComparison] = useState<Comparison>("previous");
  const [offerId, setOfferId] = useState("all");
  const [metricId, setMetricId] = useState<MetricId>("bundleSales");
  const [view, setView] = useState<"store" | "usd">("store");

  // Orders are kept in dollars. A store that sells in another currency can see them back in it, each at the rate it was billed at,
  // but only when every order was placed in that one currency: amounts in different currencies cannot be added up.
  const storeCurrency = singleCurrency(recorded, data.currency);
  const canSwitch = storeCurrency !== null && storeCurrency !== "USD";
  const currency = storeCurrency !== null && storeCurrency !== "USD" && view === "store" ? storeCurrency : "USD";
  const orders = useMemo(() => (currency === "USD" ? recorded : inStoreCurrency(recorded)), [recorded, currency]);

  const offer = offerId === "all" ? null : offerId;
  const range = resolveRange(choice.preset, now, choice.custom ?? undefined);
  const earlier = comparisonRange(range, comparison);
  const inRange = ordersIn(orders, range);
  const rangeDays = trafficIn(days, range);
  const totals = addUp(inRange, offer, rangeDays);
  const earlierTotals = earlier ? addUp(ordersIn(orders, earlier), offer, trafficIn(days, earlier)) : null;
  const metric = METRICS.find((item) => item.id === metricId) ?? METRICS[0]!;
  const unit = bucketUnit(range, metric.id);
  const labels = bucketStarts(range, unit).map((start) => formatBucket(start, unit));
  const compareUnit = earlier ? bucketUnit(earlier, metric.id) : unit;
  const compareLabels = earlier ? bucketStarts(earlier, compareUnit).map((start) => formatBucket(start, compareUnit)) : null;
  const hasTraffic = data.traffic.length > 0;

  const titles = useMemo(() => Object.fromEntries(data.offers.map((item) => [item.id, item.title])), [data.offers]);
  const types = Object.fromEntries(data.offers.map((item) => [item.id, item.type]));
  // The latest orders, whatever the date range or offer chosen above: a feed of what is happening now.
  const feed = useMemo(() => recentOrders(data.events, titles), [data.events, titles]);
  const arrived = useNewKeys(feed.map((row) => row.key));
  const offerOptions = [{ value: "all", label: "All bundle offers" }, ...data.offers.map((item) => ({ value: item.id, label: item.title }))];

  return (
    <Page
      title="Analytics"
      subtitle="How your bundle offers are seen and how they sell. Orders come from every paid order; views from the storefront. All in UTC days."
      actions={
        <Button onClick={() => download(`bundlebee-analytics-${range.start.toISOString().slice(0, 10)}.csv`, analyticsCsv(orders, range, offer, days, currency))}>Export as CSV</Button>
      }
    >
      <div className="bx-an-filters">
        <SSelect label="Offer" value={offerId} options={offerOptions} onChange={setOfferId} />
        <DateRangePicker value={choice} now={now} onApply={setChoice} />
        <SSelect label="Compare with" value={comparison} options={COMPARISONS.map((item) => ({ value: item.id, label: item.label }))} onChange={(next) => setComparison(next)} />
        {canSwitch && (
          <SSelect
            label="Show amounts in"
            value={view}
            options={[
              { value: "store", label: `Store currency (${storeCurrency})` },
              { value: "usd", label: "US dollars (USD)" },
            ]}
            onChange={setView}
          />
        )}
      </div>

      {storeCurrency === null && <p className="bx-muted">Your orders were placed in more than one currency, so amounts are shown in US dollars.</p>}
      {data.truncated && <p className="bx-muted">Showing your latest {data.events.length.toLocaleString("en-US")} orders.</p>}

      <Card index={0}>
        <h2>Metrics over time</h2>
        <div className="bx-an-cards">
          {METRICS.map((item) => {
            const value = metricValue(item.id, totals);
            const moved = earlierTotals ? formatChange(value, metricValue(item.id, earlierTotals)) : null;
            return (
              <button key={item.id} type="button" className={`bx-an-card${item.id === metricId ? " is-on" : ""}`} aria-pressed={item.id === metricId} title={hintFor(item.id, item.hint, currency)} onClick={() => setMetricId(item.id)}>
                <span className="bx-an-label">{item.label}</span>
                <strong className="bx-an-value">{formatMetric(item.kind, value, currency)}</strong>
                {moved && <span className={`bx-an-delta bx-an-delta--${item.id === "fees" ? "flat" : moved.direction}`}>{moved.text}</span>}
              </button>
            );
          })}
        </div>
        <AnalyticsChart
          kind={metric.kind}
          label={metric.label}
          current={series(orders, range, metric.id, offer, days)}
          compare={earlier ? series(orders, earlier, metric.id, offer, days).slice(0, labels.length) : null}
          labels={labels}
          compareLabels={compareLabels}
          currentName={spanLabel(range)}
          compareName={earlier ? spanLabel(earlier) : null}
          currency={currency}
        />
        {inRange.length === 0 && !hasTraffic && <p className="bx-muted bx-an-empty">Nothing in this period yet. Views appear as shoppers see your offers, and paid orders as they come in.</p>}
        {inRange.length === 0 && hasTraffic && totals.views === 0 && <p className="bx-muted bx-an-empty">No offer views or orders in this period.</p>}
      </Card>

      <Card index={1}>
        <h2>Recent orders</h2>
        <p className="bx-muted bx-an-note">The latest paid orders, newest first. This list updates by itself while the page is open.</p>
        <RecentOrders rows={feed} now={now.getTime()} fresh={arrived} />
      </Card>

      <Card index={2}>
        <h2>Funnel</h2>
        <p className="bx-muted bx-an-note">From a shopper seeing an offer to a paid order with it. Counted anonymously: no cookies and no visitor identity, only how often each step happens.</p>
        <AnalyticsFunnel steps={funnelSteps(totals)} />
        {!hasTraffic && <p className="bx-muted bx-an-empty">Views start counting once your offers are on a live product page with the BundleBee app embed on. Turn it on from the Help page.</p>}
      </Card>

      <Card index={3}>
        <h2>Offers</h2>
        <div className="bx-log-scroll">
          <table className="bx-pl-table bx-log">
            <thead>
              <tr>
                <th>Offer</th>
                <th className="is-num">Views</th>
                <th className="is-num">Added to cart</th>
                <th className="is-num">Conversion</th>
                <th className="is-num">Bundle sales</th>
                <th className="is-num">Bundle orders</th>
                <th className="is-num">AOV</th>
                <th className="is-num">Share of sales</th>
              </tr>
            </thead>
            <tbody>
              {offerRows(inRange, titles, rangeDays).map((row) => (
                <tr key={row.id}>
                  <td>{row.title}</td>
                  <td className="is-num">{formatMetric("count", row.views)}</td>
                  <td className="is-num">{formatMetric("count", row.adds)}</td>
                  <td className="is-num">{formatMetric("percent", row.conversion)}</td>
                  <td className="is-num">{formatMetric("money", row.sales, currency)}</td>
                  <td className="is-num">{row.bundleOrders}</td>
                  <td className="is-num">{formatMetric("money", row.aov, currency)}</td>
                  <td className="is-num">{formatMetric("percent", row.share)}</td>
                </tr>
              ))}
              {data.offers.length === 0 && (
                <tr>
                  <td colSpan={8} className="bx-muted">
                    No offers yet. Create one and its results appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card index={4}>
        <h2>Offer types</h2>
        <div className="bx-log-scroll">
          <table className="bx-pl-table bx-log">
            <thead>
              <tr>
                <th>Type</th>
                <th className="is-num">Orders with offer</th>
                <th className="is-num">% of orders</th>
                <th className="is-num">Bundle sales</th>
                <th className="is-num">AOV with offer</th>
              </tr>
            </thead>
            <tbody>
              {featureRows(inRange, types, TYPE_LABEL).map((row) => (
                <tr key={row.type}>
                  <td>{row.label}</td>
                  <td className="is-num">{row.ordersWith}</td>
                  <td className="is-num">{formatMetric("percent", row.shareOfOrders)}</td>
                  <td className="is-num">{formatMetric("money", row.sales, currency)}</td>
                  <td className="is-num">{formatMetric("money", row.aov, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
