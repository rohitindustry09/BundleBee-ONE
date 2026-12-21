import { createContext, useContext } from "react";
import { currencySymbol, formatMoney } from "../lib/currency";

/**
 * The currency the store sells in. Merchants type every fixed amount (an amount off, a set price, a minimum spend)
 * in this currency, so the editor and its preview show amounts in it too. Without a provider it is US dollars.
 */
export const CurrencyContext = createContext("USD");

export const useCurrency = (): string => useContext(CurrencyContext);

/** The sign for the store's currency ("₹"), for labels. */
export const useCurrencySign = (): string => currencySymbol(useCurrency());

/** Writes an amount in the store's currency; `cents` is hundredths of a whole unit, and below zero reads as zero. */
export function useMoney(): (cents: number) => string {
  const currency = useCurrency();
  return (cents) => formatMoney(Math.max(0, cents), currency);
}
