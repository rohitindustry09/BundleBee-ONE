import { formatMoney } from "./currency";
import { tierLabel } from "./offers";
import type { Offer } from "./offers";

/** Writes an amount typed in whole currency units (5 or 4537.04) the way the store's country writes it. */
export function moneyIn(currency: string): (units: number) => string {
  return (units) => formatMoney(Math.round(units * 100), currency);
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function discountWords(kind: string, value: number, money: (units: number) => string): string {
  if (kind === "percent") return `${value}% off`;
  if (kind === "amount") return `${money(value)} off`;
  if (kind === "fixed_price") return `for ${money(value)}`;
  return "no discount";
}

/** One line about an offer for the offers list. Fixed amounts are in the store's currency, so `money` writes them with its sign. */
export function summary(offer: Offer, money: (units: number) => string): string {
  const reward = (kind: string, value: number) => (kind === "free" ? "free" : discountWords(kind, value, money));
  switch (offer.type) {
    case "quantity":
      return `${count(offer.productIds.length, "product")} · ${offer.tiers.map((tier) => tierLabel(tier, money)).join(", ")}`;
    case "bundle":
      return `Main product + ${offer.items.length - 1} more · ${discountWords(offer.kind, offer.value, money)}`;
    case "bogo":
      return `Buy ${offer.buyQuantity}, get ${offer.getQuantity} · ${reward(offer.reward.kind, offer.reward.value)}`;
    case "mix_match":
      return `Any ${offer.choose} of ${count(offer.productIds.length, "product")} · ${discountWords(offer.kind, offer.value, money)}`;
    case "fbt":
      return `Main product + ${offer.productIds.length} suggested · ${discountWords(offer.kind, offer.value, money)}`;
    case "gift":
      if (offer.trigger.kind === "subtotal") return `Free gift over ${money(offer.trigger.value)}`;
      return offer.trigger.value > 1 ? `Free gift with ${count(offer.trigger.value, "item")}` : "Free gift with any purchase";
    case "checkbox_upsell":
      return `Checkbox on ${count(offer.hostProductIds.length, "product")} · ${reward(offer.reward.kind, offer.reward.value)}`;
  }
}
