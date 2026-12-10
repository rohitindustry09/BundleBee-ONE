import { Link } from "react-router";
import { Card } from "./ui/ui";
import { formatUsd, FREE_ORDERS, PERIOD_CAP_CENTS } from "../lib/billing-fee";
import type { PeriodSummary } from "../lib/billing-report";

const percent = (part: number, whole: number) => `${Math.round(Math.min(1, Math.max(0, part / whole)) * 100)}%`;

/** Home's live view of what the plan has cost this billing period, so there are no surprises. */
export function FeesCard({ period }: { period: PeriodSummary }) {
  const usedFree = FREE_ORDERS - period.freeLeft;
  return (
    <Card index={1}>
      <div className="bx-row" style={{ justifyContent: "space-between" }}>
        <h2>Your fees this billing period</h2>
        <Link to="/app/plans/billing">See every charge</Link>
      </div>
      <div className="bx-pl-tiles">
        <div className="bx-pl-tile">
          <span className="bx-pl-tile-label">Fees so far</span>
          <strong className="bx-pl-tile-value">{formatUsd(period.feeCents)}</strong>
          <div className="bx-pl-bar" role="presentation">
            <i style={{ width: percent(period.feeCents, PERIOD_CAP_CENTS) }} />
          </div>
          <span className="bx-pl-tile-note">
            {period.capHit ? `Limit of ${formatUsd(PERIOD_CAP_CENTS)} reached: the rest of this period is free` : `${formatUsd(period.capLeftCents)} left before the ${formatUsd(PERIOD_CAP_CENTS)} monthly limit`}
          </span>
        </div>
        <div className="bx-pl-tile">
          <span className="bx-pl-tile-label">Free orders left</span>
          <strong className="bx-pl-tile-value">
            {period.freeLeft} of {FREE_ORDERS}
          </strong>
          <div className="bx-pl-bar" role="presentation">
            <i style={{ width: percent(usedFree, FREE_ORDERS) }} />
          </div>
          <span className="bx-pl-tile-note">Resets each billing period</span>
        </div>
        <div className="bx-pl-tile">
          <span className="bx-pl-tile-label">Bundle sales</span>
          <strong className="bx-pl-tile-value">{formatUsd(period.salesCents)}</strong>
          <span className="bx-pl-tile-note">
            {period.orders} paid order{period.orders === 1 ? "" : "s"} with bundles
          </span>
        </div>
      </div>
    </Card>
  );
}
