import { describe, expect, test } from "vitest";
import { dayKey, MAX_BODY_BYTES, MAX_EVENTS, parseEvents, tally } from "./track";

describe("parseEvents", () => {
  test("reads views, interactions and adds", () => {
    expect(parseEvents('{"e":[["o1a","v"],["o1a","i"],["o2b","a"]]}')).toEqual([
      { offerId: "o1a", kind: "views" },
      { offerId: "o1a", kind: "interacts" },
      { offerId: "o2b", kind: "adds" },
    ]);
  });

  test("drops anything that does not fit, keeping the good events", () => {
    const body = JSON.stringify({ e: [["o1a", "v"], ["O1A", "v"], ["o1a", "x"], ["o1 a", "v"], [5, "v"], "nope", ["o1a"], ["", "v"], ["o1a", "a"]] });
    expect(parseEvents(body)).toEqual([
      { offerId: "o1a", kind: "views" },
      { offerId: "o1a", kind: "adds" },
    ]);
  });

  test("returns nothing for empty, broken or oversized bodies", () => {
    expect(parseEvents("")).toEqual([]);
    expect(parseEvents("not json")).toEqual([]);
    expect(parseEvents("null")).toEqual([]);
    expect(parseEvents('{"e":"x"}')).toEqual([]);
    expect(parseEvents(`{"e":[["o1a","v"]],"pad":"${"x".repeat(MAX_BODY_BYTES)}"}`)).toEqual([]);
  });

  test("reads no more than the most events per request", () => {
    const e = Array.from({ length: MAX_EVENTS + 20 }, () => ["o1a", "v"]);
    expect(parseEvents(JSON.stringify({ e }))).toHaveLength(MAX_EVENTS);
  });
});

describe("tally", () => {
  test("adds events up per offer", () => {
    const rows = tally(parseEvents('{"e":[["o1a","v"],["o1a","v"],["o1a","a"],["o2b","i"]]}'));
    expect(rows).toEqual([
      { offerId: "o1a", views: 2, interacts: 0, adds: 1 },
      { offerId: "o2b", views: 0, interacts: 1, adds: 0 },
    ]);
  });

  test("is empty without events", () => {
    expect(tally([])).toEqual([]);
  });
});

describe("dayKey", () => {
  test("is the UTC day", () => {
    expect(dayKey(new Date("2026-12-10T23:59:59Z"))).toBe("2026-12-10");
    expect(dayKey(new Date("2026-12-11T00:00:00Z"))).toBe("2026-12-11");
  });
});
