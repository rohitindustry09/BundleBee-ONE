import db from "../db.server";
import { RETENTION_MONTHS } from "./billing-ledger.server";
import { dayKey, MAX_OFFERS_PER_DAY, tally } from "../lib/track";
import type { TrackEvent } from "../lib/track";

/** At most this many tracking requests per store per minute; more are quietly ignored. */
const REQUESTS_PER_MINUTE = 300;

const windows = new Map<string, { start: number; count: number }>();

/** True while a store is within its request allowance. Kept in memory: a restart simply resets it. */
export function withinAllowance(shop: string, now: number = Date.now()): boolean {
  const current = windows.get(shop);
  if (!current || now - current.start >= 60_000) {
    windows.set(shop, { start: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= REQUESTS_PER_MINUTE;
}

const purged = new Map<string, string>();

/** Counters older than the retention period go; checked once a day per store. */
async function purgeOld(shop: string, today: string, now: Date): Promise<void> {
  if (purged.get(shop) === today) return;
  purged.set(shop, today);
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
  await db.offerStat.deleteMany({ where: { shop, day: { lt: dayKey(cutoff) } } });
}

async function bump(shop: string, day: string, row: ReturnType<typeof tally>[number]): Promise<void> {
  const increments = { views: { increment: row.views }, interacts: { increment: row.interacts }, adds: { increment: row.adds } };
  const where = { shop_offerId_day: { shop, offerId: row.offerId, day } };
  try {
    await db.offerStat.upsert({ where, create: { shop, offerId: row.offerId, day, views: row.views, interacts: row.interacts, adds: row.adds }, update: increments });
  } catch {
    // Two first events for the same offer can race to create the row; the loser just adds to it.
    await db.offerStat.update({ where, data: increments });
  }
}

/** Adds a request's events to the store's counters for today. */
export async function recordEvents(shop: string, events: readonly TrackEvent[], now: Date = new Date()): Promise<void> {
  if (events.length === 0) return;
  const day = dayKey(now);
  const known = new Set((await db.offerStat.findMany({ where: { shop, day }, select: { offerId: true } })).map((row) => row.offerId));
  const rows = tally(events).filter((row) => {
    if (known.has(row.offerId)) return true;
    if (known.size >= MAX_OFFERS_PER_DAY) return false;
    known.add(row.offerId);
    return true;
  });
  await Promise.all(rows.map((row) => bump(shop, day, row)));
  await purgeOld(shop, day, now);
}
