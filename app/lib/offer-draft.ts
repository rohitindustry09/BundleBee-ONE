import { cleanOffer, offerProblems } from "./offers";
import type { DiscountKind, Offer } from "./offers";

/** A product a merchant picked, with a name to show. */
export interface PickedProduct {
  id: string;
  title: string;
  /** A small picture for the editor; empty when the product has none. */
  image?: string;
}

/** What is known about a product when a saved offer is reopened: just a name, or a name and picture. */
export type ProductLookup = Record<string, string | { title: string; image?: string }>;

export interface TierDraft {
  /** Typed by the merchant, so text until it is saved. */
  quantity: string;
  kind: DiscountKind;
  value: string;
}

export interface ItemDraft extends PickedProduct {
  quantity: string;
}

/** An offer as it is while the merchant is still typing it. */
export interface OfferDraft {
  id: string;
  type: "quantity" | "bundle";
  title: string;
  enabled: boolean;
  products: PickedProduct[];
  tiers: TierDraft[];
  items: ItemDraft[];
  kind: DiscountKind;
  value: string;
  /** Quantity offers only: the label on the best tier, and the countdown minutes (text while typing). */
  badge: string;
  timerMinutes: string;
}

export const emptyDraft = (id: string, type: OfferDraft["type"] = "quantity"): OfferDraft => ({
  id,
  type,
  title: "",
  enabled: true,
  products: [],
  tiers: [{ quantity: "2", kind: "percent", value: "10" }],
  items: [],
  kind: "percent",
  value: "15",
  badge: "Most popular",
  timerMinutes: "0",
});

/** The saved offer as a draft, with the names of its products where they are known. */
export function draftFromOffer(offer: Offer, known: ProductLookup): OfferDraft {
  const named = (id: string): PickedProduct => {
    const entry = known[id];
    if (typeof entry === "object") return { id, title: entry.title, image: entry.image ?? "" };
    return { id, title: entry ?? "A product" };
  };
  const base = emptyDraft(offer.id, offer.type);
  if (offer.type === "quantity") {
    return {
      ...base,
      title: offer.title,
      enabled: offer.enabled,
      products: offer.productIds.map(named),
      tiers: offer.tiers.map((tier) => ({ quantity: String(tier.quantity), kind: tier.kind, value: String(tier.value) })),
      badge: offer.badge,
      timerMinutes: String(offer.timerMinutes),
    };
  }
  return {
    ...base,
    title: offer.title,
    enabled: offer.enabled,
    items: offer.items.map((item) => ({ ...named(item.productId), quantity: String(item.quantity) })),
    kind: offer.kind,
    value: String(offer.value),
  };
}

/** What the draft would save, as plain data for the checks that decide whether it is usable. */
export function draftToInput(draft: OfferDraft): Record<string, unknown> {
  const common = { id: draft.id, type: draft.type, title: draft.title, enabled: draft.enabled };
  if (draft.type === "quantity") {
    return {
      ...common,
      productIds: draft.products.map((product) => product.id),
      tiers: draft.tiers.map((tier) => ({ quantity: tier.quantity, kind: tier.kind, value: tier.value })),
      badge: draft.badge,
      timerMinutes: draft.timerMinutes,
    };
  }
  return {
    ...common,
    items: draft.items.map((item) => ({ productId: item.id, quantity: item.quantity })),
    kind: draft.kind,
    value: draft.value,
  };
}

/** The usable offer, or what to fix. */
export function checkDraft(draft: OfferDraft): { offer: Offer; problems: [] } | { offer: null; problems: string[] } {
  const input = draftToInput(draft);
  const problems = offerProblems(input);
  const offer = cleanOffer(input);
  if (problems.length === 0 && offer) return { offer, problems: [] };
  return { offer: null, problems: problems.length > 0 ? problems : ["Check the offer's numbers."] };
}

/** A new id for an offer: letters and digits only, short, and unlikely to repeat. */
export function newOfferId(now: number = Date.now(), random: number = Math.random()): string {
  return `o${now.toString(36)}${Math.floor(random * 1296).toString(36)}`;
}
