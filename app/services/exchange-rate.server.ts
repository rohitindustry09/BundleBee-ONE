/**
 * What one unit of a store's currency is worth in US dollars. BundleBee bills in dollars, so an order placed in rupees, euros
 * or yen is turned into dollars once, at today's rate, and the rate is kept with the order.
 *
 * Two free sources are asked in turn: the European Central Bank's daily rates (30 currencies, no key needed), then a wider
 * list (about 160). A rate is kept for hours, so a busy store does not ask on every order. If every source is down the last
 * good rate is used for up to a week; after that an error is thrown instead of a guess, so the order is retried later rather
 * than billed at the wrong rate.
 */

export class RateUnavailableError extends Error {
  constructor(currency: string) {
    super(`No exchange rate for ${currency || "an empty currency"} is available right now.`);
    this.name = "RateUnavailableError";
  }
}

export interface RateOptions {
  fetchFn?: typeof fetch;
  now?: Date;
  /** How long each source gets before the next is tried. */
  timeoutMs?: number;
}

const FRESH_MS = 6 * 3_600_000;
const STALE_MS = 7 * 24 * 3_600_000;
const DEFAULT_TIMEOUT_MS = 4_000;
/** The strongest currencies (the Kuwaiti dinar, near 3.3 dollars) are far below this; anything above is not a rate. */
const MAX_RATE = 1_000;

const cache = new Map<string, { rate: number; at: number }>();
const inFlight = new Map<string, Promise<number | null>>();

export function clearRateCache(): void {
  cache.clear();
  inFlight.clear();
}

const sane = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0 && value < MAX_RATE;

/** The sources, in the order they are asked. Each returns the dollar value of one unit, or null when it has no usable answer. */
const SOURCES: ReadonlyArray<{ url: (code: string) => string; read: (body: unknown) => unknown }> = [
  {
    url: (code) => `https://api.frankfurter.dev/v1/latest?base=${code}&symbols=USD`,
    read: (body) => (body as { rates?: { USD?: unknown } } | null)?.rates?.USD,
  },
  {
    url: (code) => `https://open.er-api.com/v6/latest/${code}`,
    read: (body) => {
      const data = body as { result?: unknown; rates?: { USD?: unknown } } | null;
      return data?.result === "success" ? data.rates?.USD : undefined;
    },
  },
];

async function askSources(code: string, fetchFn: typeof fetch, timeoutMs: number): Promise<number | null> {
  for (const source of SOURCES) {
    try {
      const response = await fetchFn(source.url(code), { signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/json" } });
      if (!response.ok) continue;
      const rate = source.read(await response.json());
      if (sane(rate)) return rate;
    } catch {
      // This source is down or slow: try the next.
    }
  }
  return null;
}

/** The dollar value of one unit of the currency. Throws `RateUnavailableError` when no usable rate can be had. */
export async function rateToUsd(currency: string, options: RateOptions = {}): Promise<number> {
  const { fetchFn = fetch, now = new Date(), timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const code = currency.trim().toUpperCase();
  if (code === "USD") return 1;
  // The code goes into an address, so only three letters are ever accepted.
  if (!/^[A-Z]{3}$/.test(code)) throw new RateUnavailableError(code);

  const held = cache.get(code);
  if (held && now.getTime() - held.at < FRESH_MS) return held.rate;

  let pending = inFlight.get(code);
  if (!pending) {
    pending = askSources(code, fetchFn, timeoutMs).finally(() => inFlight.delete(code));
    inFlight.set(code, pending);
  }
  const fresh = await pending;
  if (fresh !== null) {
    cache.set(code, { rate: fresh, at: now.getTime() });
    return fresh;
  }
  // Every source failed: the last good rate will do for a week, but not longer.
  if (held && now.getTime() - held.at < STALE_MS) return held.rate;
  throw new RateUnavailableError(code);
}

/** Like `rateToUsd`, but null instead of an error, for a page that can carry on without the rate. */
export async function tryRateToUsd(currency: string, options: RateOptions = {}): Promise<number | null> {
  try {
    return await rateToUsd(currency, options);
  } catch {
    return null;
  }
}
