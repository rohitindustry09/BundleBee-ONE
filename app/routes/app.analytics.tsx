import { useMemo, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AnalyticsChart } from "../components/analytics/AnalyticsChart";
import { DateRangePicker } from "../components/analytics/DateRangePicker";
import type { RangeChoice } from "../components/analytics/DateRangePicker";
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
  METRICS,
  metricValue,
  offerRows,
  ordersIn,
  prepareOrders,
  resolveRange,
  series,
} from "../lib/analytics";
import type { Comparison, DateRange, MetricId } from "../lib/analytics";
import { formatBucket, formatChange, formatDay, formatMetric } from "../lib/analytics-format";
import { formatUsd } from "../lib/billing-fee";
import { TYPE_LABEL } from "../lib/offer-templates";
import { getOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

/** The most recent orders read for the page; far more than a store sells in a year of bundles. */
const ORDER_LIMIT = 5000;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [rows, config] = await Promise.all([
    db.billingEvent
      .findMany({
        where: { shop: session.shop },
        select: { createdAt: true, bundleCents: true, orderCents: true, feeCents: true, creditedCents: true, byOffer: true },
        orderBy: { createdAt: "desc" },
        take: ORDER_LIMIT,
      })
      .catch(() => []),
    getOffers(admin).catch(() => null),
  ]);
  return {
    now: new Date().toISOString(),
    truncated: rows.length >= ORDER_LIMIT,
    events: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    offers: (config?.offers ?? []).map((offer) => ({ id: offer.id, title: offer.title, type: offer.type })),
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
  const now = useMemo(() => new Date(data.now), [data.now]);
  const orders = useMemo(() => prepareOrders(data.events), [data.events]);
  const [choice, setChoice] = useState<RangeChoice>({ preset: "30d", custom: null });
  const [comparison, setComparison] = useState<Comparison>("previous");
  const [offerId, setOfferId] = useState("all");
  const [metricId, setMetricId] = useState<MetricId>("bundleSales");

  const offer = offerId === "all" ? null : offerId;
  const range = resolveRange(choice.preset, now, choice.custom ?? undefined);
  const earlier = comparisonRange(range, comparison);
  const inRange = ordersIn(orders, range);
  const totals = addUp(inRange, offer);
  const earlierTotals = earlier ? addUp(ordersIn(orders, earlier), offer) : null;
  const metric = METRICS.find((item) => item.id === metricId) ?? METRICS[0]!;
  const unit = bucketUnit(range);
  const labels = bucketStarts(range).map((start) => formatBucket(start, unit));
  const compareLabels = earlier ? bucketStarts(earlier).map((start) => formatBucket(start, bucketUnit(earlier))) : null;

  const titles = Object.fromEntries(data.offers.map((item) => [item.id, item.title]));
  const types = Object.fromEntries(data.offers.map((item) => [item.id, item.type]));
  const offerOptions = [{ value: "all", label: "All bundle offers" }, ...data.offers.map((item) => ({ value: item.id, label: item.title }))];

  return (
    <Page
      title="Analytics"
      subtitle="How your bundle offers sell. Numbers come from every paid order, in UTC days."
      actions={
        <Button onClick={() => download(`bundlebee-analytics-${range.start.toISOString().slice(0, 10)}.csv`, analyticsCsv(orders, range, offer))}>Export as CSV</Button>
      }
    >
      <div className="bx-an-filters">
        <SSelect label="Offer" value={offerId} options={offerOptions} onChange={setOfferId} />
        <DateRangePicker value={choice} now={now} onApply={setChoice} />
        <SSelect label="Compare with" value={comparison} options={COMPARISONS.map((item) => ({ value: item.id, label: item.label }))} onChange={(next) => setComparison(next)} />
      </div>

      {data.truncated && <p className="bx-muted">Showing your latest {data.events.length.toLocaleString("en-US")} orders.</p>}

      <Card index={0}>
        <h2>Metrics over time</h2>
        <div className="bx-an-cards">
          {METRICS.map((item) => {
            const value = metricValue(item.id, totals);
            const moved = earlierTotals ? formatChange(value, metricValue(item.id, earlierTotals)) : null;
            return (
              <button key={item.id} type="button" className={`bx-an-card${item.id === metricId ? " is-on" : ""}`} aria-pressed={item.id === metricId} title={item.hint} onClick={() => setMetricId(item.id)}>
                <span className="bx-an-label">{item.label}</span>
                <strong className="bx-an-value">{formatMetric(item.kind, value)}</strong>
                {moved && <span className={`bx-an-delta bx-an-delta--${item.id === "fees" ? "flat" : moved.direction}`}>{moved.text}</span>}
              </button>
            );
          })}
        </div>
        <AnalyticsChart
          kind={metric.kind}
          label={metric.label}
          current={series(orders, range, metric.id, offer)}
          compare={earlier ? series(orders, earlier, metric.id, offer).slice(0, labels.length) : null}
          labels={labels}
          compareLabels={compareLabels}
          currentName={spanLabel(range)}
          compareName={earlier ? spanLabel(earlier) : null}
        />
        {inRange.length === 0 && <p className="bx-muted bx-an-empty">No orders in this period yet. Paid orders appear here as they come in.</p>}
      </Card>

      <Card index={1}>
        <h2>Offers</h2>
        <div className="bx-log-scroll">
          <table className="bx-pl-table bx-log">
            <thead>
              <tr>
                <th>Offer</th>
                <th className="is-num">Bundle sales</th>
                <th className="is-num">Bundle orders</th>
                <th className="is-num">AOV</th>
                <th className="is-num">Share of sales</th>
              </tr>
            </thead>
            <tbody>
              {offerRows(inRange, titles).map((row) => (
                <tr key={row.id}>
                  <td>{row.title}</td>
                  <td className="is-num">{formatUsd(row.sales)}</td>
                  <td className="is-num">{row.bundleOrders}</td>
                  <td className="is-num">{formatMetric("money", row.aov)}</td>
                  <td className="is-num">{formatMetric("percent", row.share)}</td>
                </tr>
              ))}
              {data.offers.length === 0 && (
                <tr>
                  <td colSpan={5} className="bx-muted">
                    No offers yet. Create one and its results appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card index={2}>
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
                  <td className="is-num">{formatUsd(row.sales)}</td>
                  <td className="is-num">{formatMetric("money", row.aov)}</td>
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
