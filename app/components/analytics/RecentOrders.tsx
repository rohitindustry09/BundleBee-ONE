import { useSyncExternalStore } from "react";
import { feedTime } from "../../lib/recent-orders";
import type { FeedRow } from "../../lib/recent-orders";

const subscribe = () => () => {};

/** False while the server draws the page and while the browser first takes it over, true after: so both agree on the first draw. */
const useInBrowser = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

interface Props {
  rows: readonly FeedRow[];
  /** The time of the page's data, in milliseconds, for Today and Yesterday. */
  now: number;
  /** The orders that arrived after the page opened. */
  fresh: ReadonlySet<string>;
}

/** The latest orders, newest on top: the time, the day and the offers, never a price. */
export function RecentOrders({ rows, now, fresh }: Props) {
  // Times are in UTC until the browser has taken over, then in the viewer's own time zone.
  const zone = useInBrowser() ? "local" : "utc";
  if (rows.length === 0) return <p className="bx-muted bx-an-empty">No orders yet. A new order appears here by itself, at the top, as soon as it is paid.</p>;
  return (
    <ul className="bx-feed" aria-live="polite" aria-label="Recent orders">
      {rows.map((row) => {
        const time = feedTime(row.at, now, zone);
        return (
          <li key={row.key} className={`bx-feed-row${fresh.has(row.key) ? " is-new" : ""}`}>
            <time className="bx-feed-time" dateTime={new Date(row.at).toISOString()}>
              {zone === "utc" ? `${time.clock} UTC` : time.clock}
            </time>
            <span className="bx-feed-day">{time.day}</span>
            <span className="bx-feed-what">{row.offers.length > 0 ? row.offers.join(", ") : "No bundle offer"}</span>
          </li>
        );
      })}
    </ul>
  );
}
