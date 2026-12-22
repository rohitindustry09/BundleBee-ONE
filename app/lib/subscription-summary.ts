import { planFromSubscription } from "./plan-from-subscription";
import type { PartnerSubscription } from "./plan-from-subscription";

/**
 * One line saying what Shopify's plan answer holds and which plan the app read from it: item names, price types and
 * flags, never an amount of money owed or anything about the store's people. It is written to the log so a plan that
 * reads wrongly can be explained from what Shopify actually sent.
 */
export function summariseSubscription(subscription: PartnerSubscription | null): string {
  if (!subscription) return "no subscription";
  const items = subscription.items ?? [];
  const parts = items.map((item) => {
    const price = item.price;
    if (!price) return `${item.handle ?? "(no handle)"} (no price)`;
    const active = price.active === false ? "inactive" : "active";
    const amount = price.amount ? ` ${price.amount}` : "";
    return `${item.handle ?? "(no handle)"} ${price.__typename ?? "(no type)"} ${active}${amount}`;
  });
  const plan = planFromSubscription(subscription).plan;
  return `plan read as ${plan}; period ${subscription.billingPeriod ?? "unknown"}; cancels at end of cycle: ${subscription.cancelAtEndOfCycle ? "yes" : "no"}; items: ${parts.length > 0 ? parts.join("; ") : "none"}`;
}
