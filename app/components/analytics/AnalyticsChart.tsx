import { useState } from "react";
import type { MetricKind } from "../../lib/analytics";
import { formatAxis, formatMetric, niceMax } from "../../lib/analytics-format";

interface Props {
  kind: MetricKind;
  label: string;
  current: readonly number[];
  /** The comparison period's numbers, one per slice, or null for none. */
  compare: readonly number[] | null;
  /** What each slice is called, for the bottom axis and the tooltip. */
  labels: readonly string[];
  compareLabels: readonly string[] | null;
  currentName: string;
  compareName: string | null;
  /** The currency a money metric is in; dollars when not given. */
  currency?: string;
}

const W = 800;
const H = 260;
const LEFT = 52;
const RIGHT = 14;
const TOP = 12;
const BOTTOM = 30;
const TICKS = 4;
const X_LABELS = 8;

/** A line chart of one metric over time, with the comparison period as a dashed line. */
export function AnalyticsChart({ kind, label, current, compare, labels, compareLabels, currentName, compareName, currency = "USD" }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const count = Math.max(current.length, 1);
  const biggest = Math.max(0, ...current, ...(compare ?? []));
  // With nothing to plot there is nothing to measure, so the side numbers (a made-up $0 to $100) are left off; the dates stay.
  const empty = biggest === 0;
  const top = niceMax(biggest, kind);
  const plotW = W - LEFT - RIGHT;
  const plotH = H - TOP - BOTTOM;
  const x = (index: number) => LEFT + (count > 1 ? (index / (count - 1)) * plotW : plotW / 2);
  const y = (value: number) => TOP + plotH - (value / top) * plotH;
  const line = (values: readonly number[]) => values.map((value, index) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const every = Math.max(1, Math.ceil(count / X_LABELS));
  const move = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setHover(Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1)))));
  };

  return (
    <div className="bx-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} over time`} onPointerLeave={() => setHover(null)}>
        {Array.from({ length: TICKS + 1 }, (_, tick) => {
          const value = (top / TICKS) * tick;
          return (
            <g key={tick}>
              <line className="bx-chart-grid" x1={LEFT} x2={W - RIGHT} y1={y(value)} y2={y(value)} />
              {!empty && (
                <text className="bx-chart-tick" x={LEFT - 8} y={y(value) + 4} textAnchor="end">
                  {formatAxis(kind, value, currency)}
                </text>
              )}
            </g>
          );
        })}
        {labels.map((text, index) =>
          index % every === 0 ? (
            <text key={index} className="bx-chart-tick" x={x(index)} y={H - 8} textAnchor={index === 0 ? "start" : "middle"}>
              {text}
            </text>
          ) : null,
        )}
        {compare && <polyline className="bx-chart-line bx-chart-line--compare" points={line(compare.slice(0, count))} fill="none" />}
        <polyline className="bx-chart-line" points={line(current)} fill="none" />
        {hover !== null && (
          <g>
            <line className="bx-chart-cursor" x1={x(hover)} x2={x(hover)} y1={TOP} y2={TOP + plotH} />
            <circle className="bx-chart-dot" cx={x(hover)} cy={y(current[hover] ?? 0)} r="4.5" />
            {compare && <circle className="bx-chart-dot bx-chart-dot--compare" cx={x(hover)} cy={y(compare[hover] ?? 0)} r="4" />}
          </g>
        )}
        <rect className="bx-chart-hit" x={LEFT} y={TOP} width={plotW} height={plotH} fill="transparent" onPointerMove={move} />
      </svg>
      {hover !== null && (
        <div className="bx-chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }} role="status">
          <strong>{labels[hover]}</strong>
          <span>
            <i className="bx-chart-key" /> {currentName}: {formatMetric(kind, current[hover] ?? 0, currency)}
          </span>
          {compare && compareName && (
            <span>
              <i className="bx-chart-key bx-chart-key--compare" /> {compareName}
              {compareLabels?.[hover] ? ` (${compareLabels[hover]})` : ""}: {formatMetric(kind, compare[hover] ?? 0, currency)}
            </span>
          )}
        </div>
      )}
      <div className="bx-chart-legend">
        <span>
          <i className="bx-chart-key" /> {currentName}
        </span>
        {compare && compareName && (
          <span>
            <i className="bx-chart-key bx-chart-key--compare" /> {compareName}
          </span>
        )}
      </div>
    </div>
  );
}
