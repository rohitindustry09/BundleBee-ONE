import { change } from "./analytics";
import type { BucketUnit, MetricKind } from "./analytics";
import { currencySymbol, formatMoney } from "./currency";

/** A metric's number as text: money in the given currency (dollars unless told otherwise), a count or a percentage. A missing number shows a dash. */
export function formatMetric(kind: MetricKind, value: number | null, currency = "USD"): string {
  if (value === null) return "–";
  if (kind === "money") return formatMoney(value, currency);
  if (kind === "percent") return `${(value * 100).toFixed(value > 0 && value < 0.1 ? 1 : 0)}%`;
  return new Intl.NumberFormat("en-US").format(value);
}

/** The chart's side numbers, short: $1.2k instead of $1,200.00, or ₹1.2k for a store that sells in rupees. */
export function formatAxis(kind: MetricKind, value: number, currency = "USD"): string {
  if (kind === "percent") return `${Math.round(value * 100)}%`;
  const amount = kind === "money" ? value / 100 : value;
  const prefix = kind === "money" ? currencySymbol(currency) : "";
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

/** A round step: 1, 2, 5 or 10 times a power of ten, at or above the value. */
function niceStep(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * magnitude;
}

/**
 * The chart's top number: at or above the biggest value, and four round steps, so the four gridlines
 * are 25%, 50%, 75% and 100% of it and read as whole numbers. With nothing to show, a sensible empty scale.
 */
export function niceMax(value: number, kind: MetricKind = "money"): number {
  if (!(value > 0)) return kind === "money" ? 10_000 : kind === "percent" ? 1 : 4;
  const top = 4 * niceStep(value / 4);
  // A count's gridlines are whole numbers, so its top is never under 4.
  return kind === "count" ? Math.max(4, top) : top;
}
