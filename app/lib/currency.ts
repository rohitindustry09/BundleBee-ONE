/**
 * Money in more than one currency. BundleBee bills in US dollars, but a store can sell in any currency, so an order's
 * amounts are turned into dollars once, at the rate of the day, and the rate is kept with the order.
 *
 * "Cents" here means hundredths of a whole currency unit, whatever the currency: 1,000 rupees is 100,000 and 15,000 yen
 * is 1,500,000. That keeps one rule for every currency, whether or not it has a minor unit.
 */

/** How a currency's own country groups digits: rupees are written 4,53,704, most others 453,704. Everything else uses US style. */
const LOCALE: Readonly<Record<string, string>> = { INR: "en-IN" };
const localeFor = (currency: string) => LOCALE[currency] ?? "en-US";

/** A rate is how many US dollars one unit of the currency buys. Only a positive, finite number can be used. */
const usable = (rate: number | null | undefined): rate is number => typeof rate === "number" && Number.isFinite(rate) && rate > 0;

/** The currency an order was placed in, in capitals; an order that names none is in dollars. */
export function currencyOf(order: { currency?: string | undefined }): string {
  const code = (order.currency ?? "").trim().toUpperCase();
  return code === "" ? "USD" : code;
}

/** US cents for an amount in the store's currency. An unusable rate gives 0, so a bad rate can never produce a charge. */
export function usdCents(cents: number, rate: number): number {
  return usable(rate) ? Math.round(cents * rate) : 0;
}

/** The store's currency for an amount in US cents: the reverse of `usdCents`. */
export function localCents(cents: number, rate: number): number {
  return usable(rate) ? Math.round(cents / rate) : 0;
}

/** An amount written the way the store's country writes it: symbol, grouping and decimals. */
export function formatMoney(cents: number, currency: string): string {
  const units = cents / 100;
  try {
    return new Intl.NumberFormat(localeFor(currency), { style: "currency", currency }).format(units);
  } catch {
    // A code the browser does not know: show the code in front of the amount rather than fail.
    return `${currency} ${units.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

/** The sign for a currency ("₹"), or its code when none is known. */
export function currencySymbol(currency: string): string {
  try {
    const part = new Intl.NumberFormat(localeFor(currency), { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((piece) => piece.type === "currency");
    return part?.value ?? currency;
  } catch {
    return currency;
  }
}

/**
 * "about ₹4,537" for a dollar figure, in the store's own currency, or an empty string when the store sells in dollars or no
 * rate is known: nothing is guessed. Whole units, except for a very small amount, which keeps its decimals.
 */
export function approxLocal(usd: number, currency: string, rate: number | null): string {
  if (currency === "USD" || !usable(rate)) return "";
  const local = localCents(usd, rate);
  try {
    const whole = Math.abs(local) >= 100;
    const text = new Intl.NumberFormat(localeFor(currency), { style: "currency", currency, maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 }).format(local / 100);
    return `about ${text}`;
  } catch {
    return `about ${currency} ${(local / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  }
}
