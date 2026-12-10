/** What a storefront can tell us about an offer: it was seen, it was used, or it was added to the cart. */
export type TrackKind = "views" | "interacts" | "adds";

export interface TrackEvent {
  offerId: string;
  kind: TrackKind;
}

/** The most events one request may carry, and the most bytes its body may have. */
export const MAX_EVENTS = 30;
export const MAX_BODY_BYTES = 4096;
/** The most different offers one store can have counters for on one day: a guard against junk ids. */
export const MAX_OFFERS_PER_DAY = 100;

const KINDS: Record<string, TrackKind> = { v: "views", i: "interacts", a: "adds" };
const OFFER_ID = /^[a-z0-9]{1,40}$/;

/**
 * Reads a request body of the form {"e":[["<offer id>","v"],["<offer id>","a"]]}. Anything that does
 * not fit (too big, not JSON, an odd id or kind) is dropped, never trusted.
 */
export function parseEvents(body: string): TrackEvent[] {
  if (body.length === 0 || body.length > MAX_BODY_BYTES) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return [];
  }
  const list = (parsed as { e?: unknown } | null)?.e;
  if (!Array.isArray(list)) return [];
  const events: TrackEvent[] = [];
  for (const item of list.slice(0, MAX_EVENTS)) {
    if (!Array.isArray(item)) continue;
    const [offerId, code] = item as unknown[];
    const kind = typeof code === "string" ? KINDS[code] : undefined;
    if (typeof offerId !== "string" || !OFFER_ID.test(offerId) || !kind) continue;
    events.push({ offerId, kind });
  }
  return events;
}

export interface Tally {
  offerId: string;
  views: number;
  interacts: number;
  adds: number;
}

/** Adds the events up per offer, so each offer needs one database write for a request. */
export function tally(events: readonly TrackEvent[]): Tally[] {
  const byOffer = new Map<string, Tally>();
  for (const event of events) {
    const row = byOffer.get(event.offerId) ?? { offerId: event.offerId, views: 0, interacts: 0, adds: 0 };
    row[event.kind] += 1;
    byOffer.set(event.offerId, row);
  }
  return [...byOffer.values()];
}

/** The UTC day as "YYYY-MM-DD". */
export const dayKey = (date: Date): string => date.toISOString().slice(0, 10);
