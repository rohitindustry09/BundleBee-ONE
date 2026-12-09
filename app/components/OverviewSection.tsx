import { Link } from "react-router";
import { formatUsd } from "../lib/billing-fee";
import { RANGES } from "../lib/overview";
import type { Overview, OverviewRange } from "../lib/overview";
import { Badge, Card } from "./ui/ui";

export type WidgetState = "enabled" | "disabled" | "unknown";

/** A small line of how a number moved across the range; flat when there is nothing to show. */
export function Sparkline({ values }: { values: readonly number[] }) {
  const width = 120;
  const height = 28;
  const max = Math.max(...values, 0);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => `${(index * step).toFixed(1)},${(max > 0 ? height - 2 - (value / max) * (height - 4) : height - 2).toFixed(1)}`).join(" ");
  return (
    <svg className="bx-spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" focusable="false">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const percent = (value: number) => `${Math.round(value * 100)}%`;

interface Metric {
  label: string;
  hint: string;
  value: string;
  series: readonly number[];
}

function metricsOf(stats: Overview): Metric[] {
  return [
    { label: "Bundle sales", hint: "What shoppers paid for the items in your offers, after the discount.", value: formatUsd(stats.bundleSalesCents), series: stats.series.sales },
    {
      label: "Average order value",
      hint: "The average total of orders that had an offer in them.",
      value: stats.averageBundleOrderCents === null ? "$0.00" : formatUsd(stats.averageBundleOrderCents),
      series: stats.series.averageOrder,
    },
    { label: "Orders with bundles", hint: "The share of all paid orders that had an offer in them.", value: percent(stats.bundleOrderShare), series: stats.series.orderShare },
    { label: "Share of revenue", hint: "The share of everything your store sold that came from offer items.", value: percent(stats.bundleRevenueShare), series: stats.series.revenueShare },
  ];
}

const WIDGET_LABEL: Record<WidgetState, { tone: "ok" | "warn" | "plain"; label: string }> = {
  enabled: { tone: "ok", label: "Store widget is enabled" },
  disabled: { tone: "warn", label: "Store widget is disabled" },
  unknown: { tone: "plain", label: "Store widget status unknown" },
};

/** The Home page's Overview: how the offers are selling, over a range the merchant picks. */
export function OverviewSection({ stats, range, widget, index = 1 }: { stats: Overview; range: OverviewRange; widget: WidgetState; index?: number }) {
  const widgetLabel = WIDGET_LABEL[widget];
  return (
    <Card index={index}>
      <div className="bx-ov-head">
        <div className="bx-row" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>Overview</h2>
          <Badge tone={widgetLabel.tone}>{widgetLabel.label}</Badge>
        </div>
        <nav className="bx-ov-ranges" aria-label="Time range">
          {RANGES.map((item) => (
            <Link key={item.id} to={`?range=${item.id}`} preventScrollReset replace className={item.id === range ? "is-on" : undefined} aria-current={item.id === range ? "true" : undefined}>
              {item.label}
            </Link>
          ))}
          <Link to="/app/plans" className="bx-ov-full">
            View full analytics
          </Link>
        </nav>
      </div>
      <div className="bx-ov-grid">
        {metricsOf(stats).map((metric) => (
          <div key={metric.label} className="bx-ov-metric" title={metric.hint}>
            <span className="bx-ov-label">{metric.label}</span>
            <strong className="bx-ov-value">{metric.value}</strong>
            <div className="bx-ov-foot">
              <span>{RANGES.find((item) => item.id === range)?.label}</span>
              <Sparkline values={metric.series} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
