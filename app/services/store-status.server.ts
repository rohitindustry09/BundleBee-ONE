import type { Offer } from "../lib/offers";
import { limitProblem, PLANS_ENABLED, planFromSubscriptions } from "../lib/plans";
import type { PlanKey, Subscription } from "../lib/plans";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

export type DiscountState = "ACTIVE" | "EXPIRED" | "SCHEDULED" | "MISSING";

export interface DiscountStatus {
  /** MISSING when no discount has been created yet, or it was deleted in the store's admin. */
  state: DiscountState;
  /** How many times the discount has been applied to an order (Shopify counts this itself). */
  timesUsed: number;
  /** True when Shopify has recorded the Function failing, so the merchant should look. */
  hasErrors: boolean;
}

const MISSING: DiscountStatus = { state: "MISSING", timesUsed: 0, hasErrors: false };

interface DiscountPayload {
  discountNode: {
    discount: {
      status?: string;
      asyncUsageCount?: number;
      errorHistory?: { firstOccurredAt?: string | null } | null;
    } | null;
  } | null;
}

/** Reads the one BundleBee discount live from Shopify; MISSING when there is none to read. */
export async function getDiscountStatus(admin: AdminGraphql, discountId: string | null): Promise<DiscountStatus> {
  if (!discountId) return MISSING;
  try {
    const data = await gql<DiscountPayload>(
      admin,
      `#graphql
      query BundleBeeDiscountStatus($id: ID!) {
        discountNode(id: $id) {
          discount {
            ... on DiscountAutomaticApp {
              status
              asyncUsageCount
              errorHistory { firstOccurredAt }
            }
          }
        }
      }`,
      { id: discountId },
    );
    const discount = data.discountNode?.discount;
    if (!discount?.status) return MISSING;
    const state: DiscountState =
      discount.status === "ACTIVE" || discount.status === "SCHEDULED" ? discount.status : "EXPIRED";
    return {
      state,
      timesUsed: discount.asyncUsageCount ?? 0,
      hasErrors: Boolean(discount.errorHistory?.firstOccurredAt),
    };
  } catch {
    return MISSING;
  }
}

const RANK: Record<DiscountState, number> = { ACTIVE: 3, SCHEDULED: 2, EXPIRED: 1, MISSING: 0 };

/**
 * The status of all of BundleBee's discounts together: the best state any of them is in, the total
 * times applied, and whether any of them has recorded an error.
 */
export async function getDiscountsStatus(admin: AdminGraphql, discountIds: readonly string[]): Promise<DiscountStatus> {
  if (discountIds.length === 0) return MISSING;
  const all = await Promise.all(discountIds.map((id) => getDiscountStatus(admin, id)));
  return all.reduce<DiscountStatus>(
    (total, item) => ({
      state: RANK[item.state] > RANK[total.state] ? item.state : total.state,
      timesUsed: total.timesUsed + item.timesUsed,
      hasErrors: total.hasErrors || item.hasErrors,
    }),
    MISSING,
  );
}

/** The store's plan, from its active subscription. Null when it cannot be told (then nothing is blocked). */
export async function getPlan(admin: AdminGraphql): Promise<PlanKey | null> {
  if (!PLANS_ENABLED) return null;
  try {
    const data = await gql<{ currentAppInstallation: { activeSubscriptions: Subscription[] } }>(
      admin,
      `#graphql
      query BundleBeePlan {
        currentAppInstallation {
          activeSubscriptions { name status }
        }
      }`,
    );
    return planFromSubscriptions(data.currentAppInstallation.activeSubscriptions);
  } catch {
    return null;
  }
}

/** What to tell the merchant when a change would put more offers on than their plan allows; null when fine. */
export async function planProblem(admin: AdminGraphql, before: readonly Offer[], after: readonly Offer[]): Promise<string | null> {
  const plan = await getPlan(admin);
  // If the plan cannot be told, nothing is blocked: a billing lookup failing must not stop a merchant working.
  return plan ? limitProblem(plan, before, after) : null;
}
