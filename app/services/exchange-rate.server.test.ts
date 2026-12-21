import { beforeEach, describe, expect, test, vi } from "vitest";
import { clearRateCache, RateUnavailableError, rateToUsd, tryRateToUsd } from "./exchange-rate.server";

type Reply = { status?: number; body?: unknown } | "throw";

/** A fetch that answers by address: the first entry whose key the address contains. Records every address asked for. */
function fakeFetch(replies: Record<string, Reply>) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    const key = Object.keys(replies).find((k) => url.includes(k));
    const reply = key ? replies[key] : "throw";
    if (reply === "throw" || reply === undefined) throw new Error("network down");
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
  });
}

const ecb = (rate: number) => ({ "api.frankfurter.dev": { body: { rates: { USD: rate } } } });
const NOW = new Date("2026-12-21T10:00:00Z");
const HOURS = 3_600_000;
const later = (hours: number) => new Date(NOW.getTime() + hours * HOURS);

beforeEach(() => clearRateCache());

describe("rateToUsd", () => {
  test("a dollar needs no lookup", async () => {
    const fetchFn = fakeFetch({});
    expect(await rateToUsd("USD", { fetchFn, now: NOW })).toBe(1);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("asks the European Central Bank's rates first, for the store's own currency", async () => {
    const fetchFn = fakeFetch(ecb(0.0108));
    expect(await rateToUsd("INR", { fetchFn, now: NOW })).toBe(0.0108);
    expect(String(fetchFn.mock.calls[0]?.[0])).toBe("https://api.frankfurter.dev/v1/latest?base=INR&symbols=USD");
  });

  test("keeps the rate for hours, so a busy store does not ask on every order", async () => {
    const fetchFn = fakeFetch(ecb(0.0108));
    await rateToUsd("INR", { fetchFn, now: NOW });
    await rateToUsd("INR", { fetchFn, now: later(5) });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  test("asks again once the rate is old", async () => {
    const fetchFn = fakeFetch(ecb(0.0108));
    await rateToUsd("INR", { fetchFn, now: NOW });
    await rateToUsd("INR", { fetchFn, now: later(7) });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  test("two orders at the same moment share one lookup", async () => {
    const fetchFn = fakeFetch(ecb(0.0108));
    const [a, b] = await Promise.all([rateToUsd("INR", { fetchFn, now: NOW }), rateToUsd("INR", { fetchFn, now: NOW })]);
    expect([a, b]).toEqual([0.0108, 0.0108]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  test("falls back to the wider source for a currency the first does not list", async () => {
    const fetchFn = fakeFetch({ "api.frankfurter.dev": { status: 404 }, "open.er-api.com": { body: { result: "success", rates: { USD: 0.2723 } } } });
    expect(await rateToUsd("AED", { fetchFn, now: NOW })).toBe(0.2723);
    expect(String(fetchFn.mock.calls[1]?.[0])).toBe("https://open.er-api.com/v6/latest/AED");
  });

  test("falls back when the first source is down, slow or sends nonsense", async () => {
    const second = { "open.er-api.com": { body: { result: "success", rates: { USD: 0.5 } } } };
    for (const first of ["throw", { status: 500 }, { body: { rates: { USD: 0 } } }, { body: { rates: { USD: -2 } } }, { body: { rates: { USD: "x" } } }, { body: {} }] as Reply[]) {
      clearRateCache();
      expect(await rateToUsd("GBP", { fetchFn: fakeFetch({ "api.frankfurter.dev": first, ...second }), now: NOW })).toBe(0.5);
    }
  });

  test("uses the last good rate for up to a week when every source is down", async () => {
    const good = fakeFetch(ecb(0.0108));
    await rateToUsd("INR", { fetchFn: good, now: NOW });
    const down = fakeFetch({});
    expect(await rateToUsd("INR", { fetchFn: down, now: later(48) })).toBe(0.0108);
  });

  test("gives up, rather than guess, when every source is down and the last rate is over a week old", async () => {
    await rateToUsd("INR", { fetchFn: fakeFetch(ecb(0.0108)), now: NOW });
    await expect(rateToUsd("INR", { fetchFn: fakeFetch({}), now: later(24 * 8) })).rejects.toBeInstanceOf(RateUnavailableError);
  });

  test("gives up when nothing was ever fetched and every source is down", async () => {
    await expect(rateToUsd("INR", { fetchFn: fakeFetch({}), now: NOW })).rejects.toThrow(/exchange rate/i);
  });

  test("never puts anything but a three-letter code in an address", async () => {
    const fetchFn = fakeFetch(ecb(1));
    for (const code of ["", "IN", "INRR", "in r", "../x", "INR&symbols=EUR", "IN1"]) {
      await expect(rateToUsd(code, { fetchFn, now: NOW })).rejects.toBeInstanceOf(RateUnavailableError);
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("accepts the code in any letter case", async () => {
    expect(await rateToUsd("inr", { fetchFn: fakeFetch(ecb(0.0108)), now: NOW })).toBe(0.0108);
  });
});

describe("tryRateToUsd", () => {
  test("is the rate when there is one", async () => {
    expect(await tryRateToUsd("INR", { fetchFn: fakeFetch(ecb(0.0108)), now: NOW })).toBe(0.0108);
  });

  test("is null, not an error, when there is none, so a page can carry on without it", async () => {
    expect(await tryRateToUsd("INR", { fetchFn: fakeFetch({}), now: NOW })).toBeNull();
  });
});
