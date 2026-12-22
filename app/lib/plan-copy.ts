import { formatUsd, UNLIMITED_PRICE_CENTS } from "./billing-fee";
import type { PlanKind } from "./plan-from-subscription";

export interface PlanCopy {
  tone: "ok" | "info" | "warn" | "plain";
  badge: string;
  title: string;
  text: string;
}

export type PlanStatus = "dev_free" | "pending" | "active" | "inactive";

/** The plan a store was on when the app was uninstalled, and when that happened (an ISO date). */
export interface EndedPlan {
  plan: PlanKind;
  at: string;
}

const PLAN_NAMES: Record<PlanKind, string> = { free: "Free", performance: "Performance", unlimited: "Unlimited" };
const NOTHING_CHARGED = "Nothing is charged. You're on the free plan; choose a plan again whenever you like.";

/** The day in UTC, so it reads the same for everyone, e.g. "21 Dec 2026". Empty when the date is missing or not a date. */
function dayOf(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/** Which plan ended and when, in a sentence, or nothing when the day is not known. */
function endedSentence(ended: EndedPlan | null | undefined): string {
  const day = ended ? dayOf(ended.at) : "";
  if (!ended || !day) return "";
  if (ended.plan === "free") return `The app was uninstalled on ${day}. `;
  return `Your ${PLAN_NAMES[ended.plan]} plan ended on ${day}, when the app was uninstalled. `;
}

/** What the Plans page says about where the store stands. `ended` only matters for a store whose plan has ended. */
export function statusCopy(status: PlanStatus, plan: PlanKind, ended?: EndedPlan | null): PlanCopy {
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
    return { tone: "plain", badge: "Ended", title: "Plan ended", text: `${endedSentence(ended)}${NOTHING_CHARGED}` };
  }
  return {
    tone: "info",
    badge: "Free plan",
    title: "Free plan",
    text: `Your first 10 bundle orders each month are free. Choose a plan any time so offers never pause: Performance, where you pay only when bundles sell, or Unlimited at ${formatUsd(UNLIMITED_PRICE_CENTS)} a month, flat.`,
  };
}
