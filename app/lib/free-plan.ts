import { FREE_ORDERS } from "./billing-fee";

/** From this many used free orders the banner turns into a warning. */
export const FREE_WARN_AT = 8;

export type FreePlanStage = "fresh" | "using" | "low" | "used-up";

export interface FreePlan {
  used: number;
  limit: number;
  left: number;
  /** 0 to 100, for the progress bar. */
  percent: number;
  stage: FreePlanStage;
}

/** Where a store on the free plan stands: its first FREE_ORDERS bundle orders each month cost nothing. */
export function freePlan(usedOrders: number): FreePlan {
  const used = Math.max(0, Math.min(FREE_ORDERS, Math.floor(Number.isFinite(usedOrders) ? usedOrders : 0)));
  const stage: FreePlanStage = used >= FREE_ORDERS ? "used-up" : used >= FREE_WARN_AT ? "low" : used > 0 ? "using" : "fresh";
  return { used, limit: FREE_ORDERS, left: FREE_ORDERS - used, percent: Math.round((used / FREE_ORDERS) * 100), stage };
}

/** A store not on an approved plan has its offers paused once its free orders are used up. */
export function shouldPauseOffers(status: string, usedOrders: number): boolean {
  return (status === "pending" || status === "inactive") && usedOrders >= FREE_ORDERS;
}
