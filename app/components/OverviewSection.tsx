import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import { formatUsd } from "../lib/billing-fee";
import { RANGES } from "../lib/overview";
import type { Overview, OverviewRange } from "../lib/overview";
import type { loader as overviewLoader } from "../routes/app.overview";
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

export type OverviewByRange = Record<OverviewRange, Overview>;

const SKELETON_METRICS = ["Bundle sales", "Average order value", "Orders with bundles", "Share of revenue"];

/**
 * The Overview itself: the range tabs switch at once because every range is already here, and
 * while the numbers are still on their way each card shows a placeholder in its place.
 */
export function OverviewView({
  stats,
  range,
  onRange,
  widget,
  index = 1,
}: {
  /** All four ranges, or null while they load. */
  stats: OverviewByRange | null;
  range: OverviewRange;
  onRange: (range: OverviewRange) => void;
  widget: WidgetState;
  index?: number;
}) {
  const widgetLabel = WIDGET_LABEL[widget];
  const rangeLabel = RANGES.find((item) => item.id === range)?.label;
  const metrics = stats ? metricsOf(stats[range]) : null;

  // Arrow keys move between the tabs, as in any tab list.
  const move = (event: React.KeyboardEvent, from: number) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = RANGES[(from + step + RANGES.length) % RANGES.length];
    if (next) onRange(next.id);
  };

  return (
    <Card index={index}>
      <div className="bx-ov-head">
        <div className="bx-row" style={{ gap: 10 }}>
          <h2 style={{ margin: 0 }}>Overview</h2>
          <Badge tone={widgetLabel.tone}>{widgetLabel.label}</Badge>
        </div>
        <div className="bx-ov-ranges">
          <div role="tablist" aria-label="Time range" className="bx-ov-tabs">
            {RANGES.map((item, position) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === range}
                tabIndex={item.id === range ? 0 : -1}
                className={item.id === range ? "is-on" : undefined}
                onClick={() => onRange(item.id)}
                onKeyDown={(event) => move(event, position)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <Link to="/app/analytics" className="bx-ov-full">
            View full analytics
          </Link>
        </div>
      </div>
      <div key={metrics ? range : "loading"} className="bx-ov-grid" role="tabpanel" aria-busy={metrics === null}>
        {metrics
          ? metrics.map((metric) => (
              <div key={metric.label} className="bx-ov-metric" title={metric.hint}>
                <span className="bx-ov-label">{metric.label}</span>
                <strong className="bx-ov-value">{metric.value}</strong>
                <div className="bx-ov-foot">
                  <span>{rangeLabel}</span>
                  <Sparkline values={metric.series} />
                </div>
              </div>
            ))
          : SKELETON_METRICS.map((label) => (
              <div key={label} className="bx-ov-metric" aria-hidden="true">
                <span className="bx-ov-label">{label}</span>
                <span className="bx-skel bx-skel--value" />
                <div className="bx-ov-foot">
                  <span className="bx-skel bx-skel--text" />
                  <span className="bx-skel bx-skel--spark" />
                </div>
              </div>
            ))}
      </div>
    </Card>
  );
}

/** How often the numbers are fetched again while the page is open and visible. */
const REFRESH_MS = 30_000;

/** The Home page's Overview: fetches the numbers for every range once, then switches between them instantly. */
export function OverviewSection({ widget, index }: { widget: WidgetState; index?: number }) {
  const fetcher = useFetcher<typeof overviewLoader>();
  const [range, setRange] = useState<OverviewRange>("7d");
  const { load } = fetcher;

  useEffect(() => {
    load("/app/overview");
    const refresh = () => {
      if (document.visibilityState === "visible") load("/app/overview");
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  return <OverviewView stats={fetcher.data?.stats ?? null} range={range} onRange={setRange} widget={widget} index={index} />;
}
