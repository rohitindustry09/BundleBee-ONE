import { describe, expect, test } from "vitest";
import { feedTime, recentOrders } from "./recent-orders";

const event = (orderId: string, at: string, byOffer = "{}") => ({ orderId, createdAt: at, byOffer });
const TITLES = { a: "Buy 3, save 10%", b: "Free gift on 2 or more" };

describe("recentOrders", () => {
  test("lists the newest order first, whatever order they arrive in", () => {
    const rows = recentOrders([event("1", "2026-12-05T10:00:00Z"), event("3", "2026-12-07T09:00:00Z"), event("2", "2026-12-06T08:00:00Z")], TITLES);
    expect(rows.map((row) => row.key)).toEqual(["3", "2", "1"]);
  });

  test("names the offers an order held, biggest first, and says nothing for an order without one", () => {
    const rows = recentOrders([event("1", "2026-12-05T10:00:00Z", '{"a":1000,"b":2500}'), event("2", "2026-12-04T10:00:00Z")], TITLES);
    expect(rows[0]?.offers).toEqual(["Free gift on 2 or more", "Buy 3, save 10%"]);
    expect(rows[1]?.offers).toEqual([]);
  });

  test("calls an offer that was deleted by that name, and leaves out lines that belong to no offer", () => {
    const [row] = recentOrders([event("1", "2026-12-05T10:00:00Z", '{"gone":900,"other":400,"a":0}')], TITLES);
    expect(row?.offers).toEqual(["A deleted offer"]);
  });

  test("carries no money at all", () => {
    const [row] = recentOrders([event("1", "2026-12-05T10:00:00Z", '{"a":1000}')], TITLES);
    expect(Object.keys(row ?? {}).sort()).toEqual(["at", "key", "offers"]);
  });

  test("shows only the latest few", () => {
    const events = Array.from({ length: 40 }, (_, index) => event(String(index), new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString()));
    expect(recentOrders(events, TITLES)).toHaveLength(15);
    expect(recentOrders(events, TITLES, 5).map((row) => row.key)).toEqual(["39", "38", "37", "36", "35"]);
  });

  test("leaves out an order with an unreadable time and reads unreadable offer data as no offers", () => {
    const rows = recentOrders([event("1", "not a date"), event("2", "2026-12-05T10:00:00Z", "not json")], TITLES);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.offers).toEqual([]);
  });

  test("keeps a steady order for orders that came in the same second", () => {
    const rows = recentOrders([event("1", "2026-12-05T10:00:00Z"), event("2", "2026-12-05T10:00:00Z")], TITLES);
    expect(rows.map((row) => row.key)).toEqual(["2", "1"]);
  });
});

describe("feedTime", () => {
  const NOW = Date.parse("2026-12-09T15:30:00Z");
  const at = (iso: string) => Date.parse(iso);

  test("is the clock time and says Today for this day", () => {
    expect(feedTime(at("2026-12-09T14:32:00Z"), NOW, "utc")).toEqual({ clock: "14:32", day: "Today" });
  });

  test("says Yesterday, then the date", () => {
    expect(feedTime(at("2026-12-08T23:59:00Z"), NOW, "utc")).toEqual({ clock: "23:59", day: "Yesterday" });
    expect(feedTime(at("2026-12-03T07:05:00Z"), NOW, "utc")).toEqual({ clock: "07:05", day: "Dec 3" });
  });

  test("writes just after midnight as 00:05, never 24:05", () => {
    expect(feedTime(at("2026-12-09T00:05:00Z"), NOW, "utc").clock).toBe("00:05");
  });

  test("works in the viewer's own time zone too, and agrees with UTC about the minute", () => {
    const local = feedTime(at("2026-12-09T14:32:00Z"), NOW, "local");
    expect(local.clock).toMatch(/^\d{2}:\d{2}$/);
    expect(local.clock.slice(3)).toMatch(/^(32|02|17|47)$/);
  });
});
