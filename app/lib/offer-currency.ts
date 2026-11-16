import type { Offer, OffersConfig } from "./offers";

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Merchants type fixed money amounts (an amount off, a set price, a minimum spend) in the store's
 * currency; a cart in another currency (Shopify Markets) is priced in that currency. This turns the
 * amounts into the cart's currency with Shopify's own rate, so "$5 off" is the right amount of
 * euros. Percentages and quantities never change.
 */
export function scaleOffer(offer: Offer, rate: number): Offer {
  if (!(rate > 0) || rate === 1) return offer;
  const money = (n: number) => round(n * rate);
  const conditions = { ...offer.conditions, minSubtotal: money(offer.conditions.minSubtotal) };
  const base = { ...offer, conditions };

  switch (base.type) {
    case "quantity":
      return { ...base, tiers: base.tiers.map((tier) => (tier.kind === "amount" || tier.kind === "fixed_price" ? { ...tier, value: money(tier.value) } : tier)) };
    case "bundle":
    case "mix_match":
    case "fbt":
      return base.kind === "amount" || base.kind === "fixed_price" ? { ...base, value: money(base.value) } : base;
    case "bogo":
    case "checkbox_upsell":
      return base.reward.kind === "amount" || base.reward.kind === "fixed_price"
        ? { ...base, reward: { ...base.reward, value: money(base.reward.value) } }
        : base;
    case "gift":
      return base.trigger.kind === "subtotal" ? { ...base, trigger: { ...base.trigger, value: money(base.trigger.value) } } : base;
  }
}

export function scaleConfig(config: OffersConfig, rate: number): OffersConfig {
  return { ...config, offers: config.offers.map((offer) => scaleOffer(offer, rate)) };
}
