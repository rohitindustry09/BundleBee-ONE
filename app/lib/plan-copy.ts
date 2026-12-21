import { formatUsd, UNLIMITED_PRICE_CENTS } from "./billing-fee";
import type { PlanKind } from "./plan-from-subscription";

export interface PlanCopy {
  tone: "ok" | "info" | "warn" | "plain";
  badge: string;
  title: string;
  text: string;
}

export type PlanStatus = "dev_free" | "pending" | "active" | "inactive";

/** What the Plans page says about where the store stands. */
export function statusCopy(status: PlanStatus, plan: PlanKind): PlanCopy {
  if (status === "dev_free") {
    return { tone: "info", badge: "Free", title: "Development store", text: "Free while this store is in development. When it launches, choose the plan to keep using the app." };
  }
  if (status === "active" && plan === "unlimited") {
    return {
      tone: "ok",
      badge: "Active",
      title: "Unlimited plan",
      text: `${formatUsd(UNLIMITED_PRICE_CENTS)} a month, flat. Every bundle order is included, with no fee per order. The charge appears on your Shopify invoice.`,
    };
  }
  if (status === "active") {
    return { tone: "ok", badge: "Active", title: "Performance plan", text: "You pay only when bundles sell. Fees and credits appear on your Shopify invoice." };
  }
  if (status === "inactive") {
    return { tone: "plain", badge: "Ended", title: "Plan ended", text: "Nothing is charged. You're on the free plan; choose a plan again whenever you like." };
  }
  return {
    tone: "info",
    badge: "Free plan",
    title: "Free plan",
    text: `Your first 10 bundle orders each month are free. Choose a plan any time so offers never pause: Performance, where you pay only when bundles sell, or Unlimited at ${formatUsd(UNLIMITED_PRICE_CENTS)} a month, flat.`,
  };
}
