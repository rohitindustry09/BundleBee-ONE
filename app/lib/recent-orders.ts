/**
 * The Recent orders list on the Analytics page: the latest paid orders, newest first, with the time each one came in and the
 * offers it held. It carries no money at all, only when and what, so it stays the same in every currency.
 */
import { monthName } from "./analytics-format";

/** What the list needs of a recorded order. */
export interface FeedEvent {
  orderId: string;
  createdAt: Date | string;
  /** JSON: {"<offer id>": cents}. Only the ids matter here. */
  byOffer: string;
}

export interface FeedRow {
  /** The order's id, which stays the same, so a row can be told apart from one that has just arrived. */
  key: string;
  /** When the order was recorded, in milliseconds. */
  at: number;
  /** The names of the offers it held, biggest first; none for an order without one. */
  offers: string[];
}

/** How many orders the list shows. */
export const FEED_LIMIT = 15;

/** The names of the offers in an order. Lines that belong to no offer are left out; unreadable offer data counts as no offers. */
function offerNames(byOffer: string, titles: Readonly<Record<string, string>>): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(byOffer);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object") return [];
  return Object.entries(parsed as Record<string, unknown>)
    .filter((entry): entry is [string, number] => entry[0] !== "other" && typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => titles[id] ?? "A deleted offer");
}

/** The latest orders, newest first. An order with an unreadable time is left out. */
export function recentOrders(events: readonly FeedEvent[], titles: Readonly<Record<string, string>>, limit = FEED_LIMIT): FeedRow[] {
  return events
    .map((event) => ({ key: event.orderId, at: new Date(event.createdAt).getTime(), byOffer: event.byOffer }))
    .filter((event) => Number.isFinite(event.at))
    .sort((a, b) => b.at - a.at || b.key.localeCompare(a.key))
    .slice(0, limit)
    .map((event) => ({ key: event.key, at: event.at, offers: offerNames(event.byOffer, titles) }));
}

/** UTC, which the server and the browser agree on, or the viewer's own time zone. */
export type Zone = "utc" | "local";

interface Calendar {
  year: number;
  month: number;
  day: number;
  hour: string;
  minute: string;
}

function calendarOf(ms: number, zone: Zone): Calendar {
  const format = new Intl.DateTimeFormat("en-GB", { ...(zone === "utc" ? { timeZone: "UTC" } : {}), year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const part = Object.fromEntries(format.formatToParts(ms).map((piece) => [piece.type, piece.value]));
  return { year: Number(part.year), month: Number(part.month), day: Number(part.day), hour: part.hour ?? "00", minute: part.minute ?? "00" };
}

const dayNumber = (date: Pick<Calendar, "year" | "month" | "day">): number => date.year * 10_000 + date.month * 100 + date.day;

/** The calendar day before, found by counting days on the calendar, so a day with a clock change in it is no trouble. */
function dayBefore(date: Pick<Calendar, "year" | "month" | "day">): number {
  const earlier = new Date(Date.UTC(date.year, date.month - 1, date.day - 1));
  return earlier.getUTCFullYear() * 10_000 + (earlier.getUTCMonth() + 1) * 100 + earlier.getUTCDate();
}

/** An order's clock time ("14:32") and its day ("Today", "Yesterday", or "Dec 3"), as seen on the day of `now`. */
export function feedTime(at: number, now: number, zone: Zone): { clock: string; day: string } {
  const when = calendarOf(at, zone);
  const today = calendarOf(now, zone);
  const day = dayNumber(when) === dayNumber(today) ? "Today" : dayNumber(when) === dayBefore(today) ? "Yesterday" : `${monthName(when.month - 1)} ${when.day}`;
  return { clock: `${when.hour}:${when.minute}`, day };
}
