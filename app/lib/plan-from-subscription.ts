/** The three plans a store can be on. Free is also what a store with no subscription gets. */
export type PlanKind = "free" | "performance" | "unlimited";

export interface PartnerPrice {
  __typename?: string;
  active?: boolean;
  amount?: string;
}

export interface PartnerItem {
  handle?: string;
  price?: PartnerPrice | null;
}

/** The parts of Shopify's Partner API `activeSubscription` that BundleBee reads. */
export interface PartnerSubscription {
  billingPeriod?: string;
  cancelAtEndOfCycle?: boolean;
  currentBillingCycle?: { startTime: string; endTime: string } | null;
  items?: PartnerItem[];
}

export interface PlanState {
  plan: PlanKind;
  /** When Shopify's current billing cycle began; null during a trial or when it cannot be read. */
  cycleStart: Date | null;
  /** True when the merchant has scheduled the plan to end with this cycle. */
  cancelsAtEnd: boolean;
}

const isActive = (item: PartnerItem) => item.price?.active !== false;

function planOf(items: PartnerItem[]): PlanKind {
  const active = items.filter(isActive);
  // A usage meter means the pay-as-you-go plan, even when the plan also has a flat charge.
  if (active.some((item) => item.price?.__typename === "TieredPrice")) return "performance";
  const charged = active.some((item) => item.price?.__typename === "FlatRatePrice" && Number.parseFloat(item.price.amount ?? "") > 0);
  return charged ? "unlimited" : "free";
}

function cycleStartOf(subscription: PartnerSubscription): Date | null {
  const start = subscription.currentBillingCycle?.startTime;
  if (!start) return null;
  const date = new Date(start);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Turns Shopify's answer into the plan the store is on. Anything that cannot be read counts as the free
 * plan, so an odd answer can never grant a paid plan; a failed request is not an answer and is handled by the caller.
 */
export function planFromSubscription(subscription: PartnerSubscription | null): PlanState {
  if (!subscription) return { plan: "free", cycleStart: null, cancelsAtEnd: false };
  return {
    plan: planOf(subscription.items ?? []),
    cycleStart: cycleStartOf(subscription),
    cancelsAtEnd: subscription.cancelAtEndOfCycle === true,
  };
}
