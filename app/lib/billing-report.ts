import { FREE_ORDERS, PERIOD_CAP_CENTS } from "./billing-fee";

export interface UsageRow {
  salesCents: number;
  feeCents: number;
  orders: number;
  capHit: boolean;
}

export interface PeriodSummary {
  salesCents: number;
  feeCents: number;
  /** Orders that count toward the free allowance and fees (not development-store orders). */
  orders: number;
  freeLeft: number;
  capLeftCents: number;
  capHit: boolean;
}

/** Where the current period stands, for the Plans page. */
export function periodSummary(usage: UsageRow | null): PeriodSummary {
  const row = usage ?? { salesCents: 0, feeCents: 0, orders: 0, capHit: false };
  return {
    salesCents: row.salesCents,
    feeCents: row.feeCents,
    orders: row.orders,
    freeLeft: Math.max(0, FREE_ORDERS - row.orders),
    capLeftCents: Math.max(0, PERIOD_CAP_CENTS - row.feeCents),
    capHit: row.capHit,
  };
}

export interface OfferSales {
  id: string;
  title: string;
  cents: number;
  /** Share of all bundle sales, 0 to 1. */
  share: number;
}

/**
 * Bundle sales per offer, biggest first. `titles` names the offers; an offer that was deleted, and
 * items BundleBee's discount reduced without an offer's own line, are grouped honestly.
 */
export function offerSales(events: readonly { byOffer: string }[], titles: Record<string, string>): OfferSales[] {
  const totals = new Map<string, number>();
  for (const event of events) {
    let parsed: Record<string, number> = {};
    try {
      parsed = JSON.parse(event.byOffer) as Record<string, number>;
    } catch {
      continue;
    }
    for (const [id, cents] of Object.entries(parsed)) {
      if (Number.isFinite(cents)) totals.set(id, (totals.get(id) ?? 0) + cents);
    }
  }
  const all = [...totals.values()].reduce((sum, cents) => sum + cents, 0);
  return [...totals.entries()]
    .map(([id, cents]) => ({
      id,
      title: id === "other" ? "Discounted bundle items" : (titles[id] ?? "A deleted offer"),
      cents,
      share: all > 0 ? cents / all : 0,
    }))
    .sort((a, b) => b.cents - a.cents);
}
