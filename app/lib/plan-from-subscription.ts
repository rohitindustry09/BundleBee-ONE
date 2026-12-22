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

/** The names Shopify gives a subscription's items: the plan's handle from the Partner Dashboard, and the usage meter. */
const PERFORMANCE_HANDLES = new Set(["performance", "bundle_fee"]);
const UNLIMITED_HANDLES = new Set(["unlimited"]);

const isActive = (item: PartnerItem) => item.price?.active !== false;

/**
 * Which items to read. A price that was replaced is flagged inactive next to the one that replaced it, so active items win.
 * But a store that is testing a paid plan gets every item flagged inactive (and Unlimited at a price of 0.0), and the
 * subscription is still that plan: with no active item at all, every item is read.
 */
function itemsToRead(items: PartnerItem[]): PartnerItem[] {
  const active = items.filter(isActive);
  return active.length > 0 ? active : items;
}

function planOf(items: PartnerItem[]): PlanKind {
  const read = itemsToRead(items);
  // A usage meter means the pay-as-you-go plan, even when the plan also has a flat charge.
  if (read.some((item) => item.price?.__typename === "TieredPrice" || PERFORMANCE_HANDLES.has(item.handle ?? ""))) return "performance";
  const charged = read.some((item) => item.price?.__typename === "FlatRatePrice" && Number.parseFloat(item.price.amount ?? "") > 0);
  return charged || read.some((item) => UNLIMITED_HANDLES.has(item.handle ?? "")) ? "unlimited" : "free";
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
