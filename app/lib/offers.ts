/**
 * What a merchant sets up: offers that give a better price for buying more (quantity breaks) or
 * for buying products together (bundles). This file has no imports so the discount Function, the
 * admin pages and the storefront can all use the same rules.
 */

export type DiscountKind = "percent" | "amount";

export interface Tier {
  /** The quantity a shopper must buy to get this tier. At least 2. */
  quantity: number;
  kind: DiscountKind;
  /** A percentage (1 to 100), or an amount off each item in the store's currency. */
  value: number;
}

export interface QuantityOffer {
  id: string;
  type: "quantity";
  title: string;
  enabled: boolean;
  /** Shopify product ids (gid://shopify/Product/...). The quantity counts across all of them together. */
  productIds: string[];
  tiers: Tier[];
  /** A short label on the best tier on the product page, such as "Most popular". Empty for none. */
  badge: string;
  /** Minutes on the product page's "offer expires" countdown. 0 for no countdown. Display only. */
  timerMinutes: number;
}

export interface BundleItem {
  productId: string;
  /** How many of this product make one bundle. */
  quantity: number;
}

export interface BundleOffer {
  id: string;
  type: "bundle";
  title: string;
  enabled: boolean;
  items: BundleItem[];
  /** One of items[].productId: whose product page shows this bundle. */
  anchorProductId: string;
  kind: DiscountKind;
  /** A percentage off the bundle's products, or an amount off each whole bundle. */
  value: number;
}

export type Offer = QuantityOffer | BundleOffer;

export interface OffersConfig {
  v: 1;
  offers: Offer[];
}

export const LIMITS = {
  offers: 50,
  productsPerOffer: 100,
  tiers: 5,
  bundleItems: 6,
  itemQuantity: 10,
  title: 60,
  badge: 30,
  timerMinutes: 1440,
  maxQuantity: 1000,
  maxAmount: 100000,
} as const;

export const EMPTY_CONFIG: OffersConfig = { v: 1, offers: [] };

const PRODUCT_ID = /^gid:\/\/shopify\/Product\/\d+$/;
const OFFER_ID = /^[a-zA-Z0-9_-]{1,40}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const whole = (value: unknown, min: number, max: number): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/** The discount value as the kind allows: a whole-ish percentage, or an amount with cents. */
function cleanValue(kind: DiscountKind, value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  if (kind === "percent") return n >= 1 && n <= 100 ? Math.round(n * 100) / 100 : null;
  return n > 0 && n <= LIMITS.maxAmount ? Math.round(n * 100) / 100 : null;
}

const kindOf = (value: unknown): DiscountKind | null =>
  value === "percent" || value === "amount" ? value : null;

function cleanProductIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string" && PRODUCT_ID.test(item)) seen.add(item);
    if (seen.size >= LIMITS.productsPerOffer) break;
  }
  return [...seen];
}

/** The tiers a shopper can reach, lowest quantity first, one for each quantity, bad ones dropped. */
export function cleanTiers(value: unknown): Tier[] {
  if (!Array.isArray(value)) return [];
  const byQuantity = new Map<number, Tier>();
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const quantity = whole(raw.quantity, 2, LIMITS.maxQuantity);
    const kind = kindOf(raw.kind);
    if (quantity === null || kind === null) continue;
    const amount = cleanValue(kind, raw.value);
    if (amount === null) continue;
    byQuantity.set(quantity, { quantity, kind, value: amount });
  }
  return [...byQuantity.values()].sort((a, b) => a.quantity - b.quantity).slice(0, LIMITS.tiers);
}

function cleanItems(value: unknown): BundleItem[] {
  if (!Array.isArray(value)) return [];
  const byProduct = new Map<string, number>();
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const productId = raw.productId;
    const quantity = whole(raw.quantity, 1, LIMITS.itemQuantity);
    if (typeof productId !== "string" || !PRODUCT_ID.test(productId) || quantity === null) continue;
    byProduct.set(productId, quantity);
    if (byProduct.size >= LIMITS.bundleItems) break;
  }
  return [...byProduct].map(([productId, quantity]) => ({ productId, quantity }));
}

/**
 * One offer from anything: what is saved, or what arrives from the page. Returns null when the
 * offer is not usable (no products, no valid tier, a bundle with fewer than two products), so one
 * damaged offer never breaks the others or the store front.
 */
export function cleanOffer(input: unknown): Offer | null {
  if (!isRecord(input)) return null;
  const id = typeof input.id === "string" && OFFER_ID.test(input.id) ? input.id : null;
  const title = typeof input.title === "string" ? input.title.trim().slice(0, LIMITS.title) : "";
  if (!id || !title) return null;
  const enabled = input.enabled !== false;

  if (input.type === "quantity") {
    const productIds = cleanProductIds(input.productIds);
    const tiers = cleanTiers(input.tiers);
    if (productIds.length === 0 || tiers.length === 0) return null;
    const badge = typeof input.badge === "string" ? input.badge.trim().slice(0, LIMITS.badge) : "";
    const timerMinutes = whole(input.timerMinutes, 0, LIMITS.timerMinutes) ?? 0;
    return { id, type: "quantity", title, enabled, productIds, tiers, badge, timerMinutes };
  }

  if (input.type === "bundle") {
    const items = cleanItems(input.items);
    const kind = kindOf(input.kind);
    const value = kind ? cleanValue(kind, input.value) : null;
    if (items.length < 2 || kind === null || value === null) return null;
    // The anchor must be one of the bundle's own products; otherwise the first product is used,
    // so a bad or missing anchor never breaks the offer.
    const given = typeof input.anchorProductId === "string" ? input.anchorProductId : null;
    const anchorProductId = items.some((item) => item.productId === given) ? (given as string) : items[0]!.productId;
    return { id, type: "bundle", title, enabled, items, anchorProductId, kind, value };
  }
  return null;
}

/** The whole set from anything. Unusable offers and repeated ids are dropped. */
export function cleanOffers(input: unknown): OffersConfig {
  let source: unknown = input;
  if (typeof input === "string") {
    try {
      source = JSON.parse(input);
    } catch {
      return { ...EMPTY_CONFIG };
    }
  }
  const list = isRecord(source) && Array.isArray(source.offers) ? source.offers : [];
  const seen = new Set<string>();
  const offers: Offer[] = [];
  for (const raw of list) {
    const offer = cleanOffer(raw);
    if (!offer || seen.has(offer.id)) continue;
    seen.add(offer.id);
    offers.push(offer);
    if (offers.length >= LIMITS.offers) break;
  }
  return { v: 1, offers };
}

/** What is wrong with an offer a merchant is editing, in words they can act on. Empty when fine. */
export function offerProblems(input: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(input)) return ["The offer is missing."];
  if (typeof input.title !== "string" || !input.title.trim()) problems.push("Give the offer a name.");
  if (input.type === "quantity") {
    if (cleanProductIds(input.productIds).length === 0) problems.push("Choose at least one product.");
    if (cleanTiers(input.tiers).length === 0) {
      problems.push("Add at least one tier: a quantity of 2 or more, and a discount.");
    }
  } else if (input.type === "bundle") {
    if (cleanItems(input.items).length < 2) problems.push("A bundle needs at least two different products.");
    const kind = kindOf(input.kind);
    if (!kind || cleanValue(kind, input.value) === null) problems.push("Enter a discount for the bundle.");
  } else {
    problems.push("Choose the type of offer.");
  }
  return problems;
}

/** The best tier for a quantity: the highest one the quantity reaches, or null below the first. */
export function bestTier(tiers: readonly Tier[], quantity: number): Tier | null {
  let best: Tier | null = null;
  for (const tier of tiers) {
    if (quantity >= tier.quantity && (best === null || tier.quantity > best.quantity)) best = tier;
  }
  return best;
}

/** The words for a tier, for the storefront and the admin: "Buy 3, save 15%" or "Buy 2, save 5.00 each". */
export function tierLabel(tier: Tier, money: (amount: number) => string = (n) => n.toFixed(2)): string {
  return tier.kind === "percent"
    ? `Buy ${tier.quantity}, save ${tier.value}%`
    : `Buy ${tier.quantity}, save ${money(tier.value)} each`;
}

/** The numeric id at the end of a product's id. */
export function productNumber(gid: string): string | null {
  const last = gid.split("/").pop() ?? "";
  return /^\d+$/.test(last) ? last : null;
}
