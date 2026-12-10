import { change } from "./analytics";
import type { BucketUnit, MetricKind } from "./analytics";
import { formatUsd } from "./billing-fee";

/** A metric's number as text: dollars, a count or a percentage. A missing number shows a dash. */
export function formatMetric(kind: MetricKind, value: number | null): string {
  if (value === null) return "–";
  if (kind === "money") return formatUsd(value);
  if (kind === "percent") return `${(value * 100).toFixed(value > 0 && value < 0.1 ? 1 : 0)}%`;
  return new Intl.NumberFormat("en-US").format(value);
}

/** The chart's side numbers, short: $1.2k instead of $1,200.00. */
export function formatAxis(kind: MetricKind, value: number): string {
  if (kind === "percent") return `${Math.round(value * 100)}%`;
  const amount = kind === "money" ? value / 100 : value;
  const prefix = kind === "money" ? "$" : "";
  if (amount >= 1_000_000) return `${prefix}${+(amount / 1_000_000).toFixed(1)}m`;
  if (amount >= 10_000) return `${prefix}${Math.round(amount / 1_000)}k`;
  if (amount >= 1_000) return `${prefix}${+(amount / 1_000).toFixed(1)}k`;
  return `${prefix}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

/** "+12%", "-8%", or null when there is nothing to compare with. */
export function formatChange(current: number | null, earlier: number | null): { text: string; direction: "up" | "down" | "flat" } | null {
  const moved = change(current, earlier);
  if (moved === null) return null;
  const percent = Math.round(Math.abs(moved) * 100);
  if (percent === 0) return { text: "0%", direction: "flat" };
  return { text: `${moved > 0 ? "+" : "-"}${percent}%`, direction: moved > 0 ? "up" : "down" };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Nov 11" for days and weeks, "09:00" for hours: a fixed format so the server and browser agree. */
export function formatBucket(date: Date, unit: BucketUnit): string {
  if (unit === "hour") return `${String(date.getUTCHours()).padStart(2, "0")}:00`;
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export const formatDay = (date: Date): string => `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;

export const monthName = (month: number): string => MONTHS[((month % 12) + 12) % 12] ?? "";

/** A round number at or above the biggest value, so the chart's top line is tidy. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * magnitude;
}
