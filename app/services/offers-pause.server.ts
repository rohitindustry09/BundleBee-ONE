import db from "../db.server";
import { periodKeyFor } from "../lib/billing-period";
import { shouldPauseOffers } from "../lib/free-plan";
import type { AdminGraphql } from "./admin.server";
import { setOffersPaused } from "./offers.server";

/**
 * Makes the store's offers match its plan: paused once a store without an approved plan has used its
 * free orders, running again when it approves or the next month starts. Only talks to Shopify when
 * something changes, and records the change only after Shopify accepted it, so a failure is retried.
 * Returns whether the offers are paused.
 */
export async function reconcilePause(admin: AdminGraphql, shop: string, now: Date = new Date()): Promise<boolean> {
  const billing = await db.billingShop.findUnique({ where: { shop } });
  const usage = await db.billingUsage.findUnique({ where: { shop_periodKey: { shop, periodKey: periodKeyFor(null, now) } } });
  const pause = shouldPauseOffers(billing?.status ?? "pending", usage?.orders ?? 0);
  if (pause === (billing?.offersPaused ?? false)) return pause;
  await setOffersPaused(admin, pause);
  await db.billingShop.upsert({ where: { shop }, create: { shop, offersPaused: pause }, update: { offersPaused: pause } });
  return pause;
}
