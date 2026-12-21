import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { Badge, Card, Notice, Page } from "../components/ui/ui";
import db from "../db.server";
import { formatUsd, PERIOD_CAP_CENTS } from "../lib/billing-fee";
import { approxLocal } from "../lib/currency";
import { billingLogRows, logTotals } from "../lib/billing-log";
import { periodKeyFor } from "../lib/billing-period";
import { periodSummary } from "../lib/billing-report";
import { authenticate } from "../shopify.server";

/** The most orders listed at once; a period is far below this. */
const LOG_LIMIT = 500;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const billing = await db.billingShop.findUnique({ where: { shop } });
  const periodKey = periodKeyFor(billing?.periodStart ?? null, new Date());
  const [usage, events] = await Promise.all([
    db.billingUsage.findUnique({ where: { shop_periodKey: { shop, periodKey } } }),
    db.billingEvent.findMany({
      where: { shop, periodKey, bundleCents: { gt: 0 } },
      select: { orderId: true, createdAt: true, bundleCents: true, feeCents: true, creditedCents: true, free: true, currency: true, rateToUsd: true },
      orderBy: { createdAt: "desc" },
      take: LOG_LIMIT,
    }),
  ]);
  const rows = billingLogRows(events);
  return {
    status: billing?.status ?? "pending",
    period: periodSummary(usage),
    totals: logTotals(rows),
    rows: rows.map((row) => ({ ...row, date: row.date.toISOString() })),
  };
};

/** Fixed locale and zone, so the server and the browser print the same date. */
const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function BillingLog() {
  const { status, period, totals, rows } = useLoaderData<typeof loader>();
  const free = status === "dev_free";

  return (
    <Page title="Billing log" back={{ to: "/app/plans", label: "Plan & results" }} subtitle="Every order that was charged this billing period, so you can check each fee against your Shopify invoice.">
      {free && (
        <Notice tone="info" title="Nothing here is billed">
          This store is in development, so it is always free.
        </Notice>
      )}
      {period.capHit && (
        <Notice tone="info" title={`You have reached the ${formatUsd(PERIOD_CAP_CENTS)} monthly limit`}>
          Orders for the rest of this billing period are free.
        </Notice>
      )}

      <Card index={0}>
        <h2>This billing period</h2>
        <div className="bx-pl-tiles">
          <div className="bx-pl-tile">
            <span className="bx-pl-tile-label">Orders with bundles</span>
            <strong className="bx-pl-tile-value">{rows.length}</strong>
          </div>
          <div className="bx-pl-tile">
            <span className="bx-pl-tile-label">Bundle sales</span>
            <strong className="bx-pl-tile-value">{formatUsd(totals.bundleCents)}</strong>
          </div>
          <div className="bx-pl-tile">
            <span className="bx-pl-tile-label">Fees after credits</span>
            <strong className="bx-pl-tile-value">{formatUsd(totals.netFeeCents)}</strong>
            {totals.creditCents > 0 && <span className="bx-pl-tile-note">{formatUsd(totals.creditCents)} credited back for refunds</span>}
          </div>
        </div>
      </Card>

      <Card index={1}>
        <h2>Orders</h2>
        {rows.length === 0 ? (
          <p className="bx-muted">No bundle orders yet this billing period. Each paid order with an offer appears here with its fee.</p>
        ) : (
          <div className="bx-log-scroll">
            <table className="bx-pl-table bx-log">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Date</th>
                  <th className="is-num">Bundle items</th>
                  <th className="is-num">Fee</th>
                  <th className="is-num">Credit</th>
                  <th className="is-num">You pay</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.orderId}>
                    <td>#{row.orderRef}</td>
                    <td>{formatDate(row.date)}</td>
                    <td className="is-num">
                      {formatUsd(row.bundleCents)}
                      {row.currency !== "USD" && <small className="bx-local">{approxLocal(row.bundleCents, row.currency, row.rate)}</small>}
                    </td>
                    <td className="is-num">{row.free ? <Badge tone="ok">Free</Badge> : formatUsd(row.feeCents)}</td>
                    <td className="is-num">{row.creditCents > 0 ? `-${formatUsd(row.creditCents)}` : "-"}</td>
                    <td className="is-num">
                      <strong>{formatUsd(row.netFeeCents)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="bx-pl-foot">
          Only the bundle items count. Amounts are in US dollars, the way Shopify bills; for an order placed in another currency the amount in that currency is shown too. Fees and credits appear on your Shopify invoice. <Link to="/app/plans">See how fees are worked out</Link>
        </p>
      </Card>
    </Page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
