import type { Offer } from "./offers";

/**
 * Plans. Prices live in the Shopify Partner Dashboard (managed pricing), not here: this only says
 * what each plan allows, so more plans can be added by adding a row.
 */
export type PlanKey = "free" | "paid";

/**
 * Plans are switched off while the app is being tested: no Plans page, no limits, nothing blocked.
 * Turn this on (and nothing else) to bring them back.
 */
export const PLANS_ENABLED = false;

export interface PlanInfo {
  key: PlanKey;
  name: string;
  /** The most offers that can be on at once; null for no limit. */
  activeOffers: number | null;
  features: string[];
}

export const PLANS: Record<PlanKey, PlanInfo> = {
  free: {
    key: "free",
    name: "Free",
    activeOffers: 2,
    features: ["Up to 2 offers on at once", "Every offer type", "Live preview and templates"],
  },
  paid: {
    key: "paid",
    name: "Unlimited",
    activeOffers: null,
    features: ["Unlimited offers on at once", "Every offer type", "Priority support"],
  },
};

export interface Subscription {
  name: string;
  status: string;
}

/** The plan a store is on: any active paid subscription means the paid plan. */
export function planFromSubscriptions(subscriptions: readonly Subscription[]): PlanKey {
  return subscriptions.some((subscription) => subscription.status === "ACTIVE") ? "paid" : "free";
}

const activeCount = (offers: readonly Offer[]) => offers.filter((offer) => offer.enabled).length;

/**
 * What to tell a merchant when a change would put more offers on than their plan allows, or null
 * when it is fine. A change that does not add to the offers that are on (pausing, deleting, editing)
 * is always allowed, so a store that is over the limit can still fix things.
 */
export function limitProblem(plan: PlanKey, before: readonly Offer[], after: readonly Offer[]): string | null {
  const limit = PLANS[plan].activeOffers;
  if (limit === null) return null;
  const now = activeCount(after);
  if (now <= limit || now <= activeCount(before)) return null;
  return `The ${PLANS[plan].name} plan allows ${limit} offers on at once. Pause another offer, or upgrade on the Plans page.`;
}
