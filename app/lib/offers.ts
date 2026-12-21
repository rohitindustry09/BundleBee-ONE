import { cleanIcon } from "./offer-icons";
/**
 * What a merchant sets up. Seven offer types share one set of common settings (priority, schedule,
 * conditions, combining) and keep their own settings per type. This file has no imports so the
 * discount Function, the admin pages and the storefront can all use the same rules.
 *
 * Saved offers from version 1 (only quantity breaks and bundles, without the common settings) load
 * unchanged: anything missing gets its default here, so nothing needs a one-off migration.
 */

/** How a quantity tier, bundle, mix and match or frequently-bought-together set is priced. */
export type DiscountKind = "percent" | "amount" | "fixed_price" | "none";

/** How the reward in a BOGO, free gift or checkbox upsell is priced. */
export type RewardKind = "free" | "percent" | "amount" | "fixed_price";

export interface Tier {
  /** The quantity a shopper must buy to get this tier. At least 2. */
  quantity: number;
  kind: DiscountKind;
  /**
   * percent: 1 to 100. amount: taken off each item. fixed_price: the price for one group of
   * `quantity` items. none: 0 (the tier is shown but nothing is taken off).
   */
  value: number;
  /** An optional name for the row on the product page, such as "Duo". */
  label: string;
  /** An optional badge on this pack alone, such as "Best value". Empty for none. */
  badge: string;
  /** The colour of that badge's pill as #rrggbb, or empty for the default (dark). */
  badgeColor: string;
}

export interface Reward {
  kind: RewardKind;
  /** percent: 1 to 100. amount: off each reward item. fixed_price: the price of each reward item. free: 0. */
  value: number;
}

/** Dates are YYYY-MM-DD in the store's own timezone (the only clock a discount Function can read). */
export interface Schedule {
  start: string | null;
  end: string | null;
}

export interface Conditions {
  /** The cart's subtotal must be at least this. 0 for no minimum. */
  minSubtotal: number;
  /** The cart must hold at least this many items. 0 for no minimum. */
  minQuantity: number;
  /** Only for a customer with no earlier orders. A shopper who is not signed in is allowed. */
  firstOrderOnly: boolean;
  /** Two-letter country codes the offer is limited to. Empty for everywhere. */
  countries: string[];
}

/** Whether the offer may combine with other discounts and with shipping discounts at checkout. */
export interface Combine {
  discounts: boolean;
  shipping: boolean;
}

interface OfferBase {
  id: string;
  title: string;
  enabled: boolean;
  /** The icon the merchant gave this offer in the app (one of OFFER_ICONS), or empty for its type's own. */
  icon?: string;
  /** Lower runs first when several offers want the same items. */
  priority: number;
  schedule: Schedule;
  conditions: Conditions;
  combine: Combine;
  /** How this offer looks in the store: its design and, optionally, its own colours and corners. */
  appearance?: Appearance;
  /** Set when the merchant hides the offer's name on the product page. Left out when the name shows. */
  hideTitle?: true;
}

export const DESIGNS = ["cards", "soft", "minimal"] as const;
export type Design = (typeof DESIGNS)[number];
/** How the options of a row-style offer are arranged: one under another, or side by side. */
export const ARRANGEMENTS = ["list", "grid"] as const;
export type Arrangement = (typeof ARRANGEMENTS)[number];

/** Where the "Save 15%" tag sits on an option: beside the title, in the corner, on the top edge, or under the title. */
export const BADGE_STYLES = ["inline", "corner", "edge", "below"] as const;
export type BadgeStyle = (typeof BADGE_STYLES)[number];

/** How the tag is drawn: solid, soft tint, outlined, or a pointed flag. */
export const TAG_LOOKS = ["solid", "soft", "outline", "flag"] as const;
export type TagLook = (typeof TAG_LOOKS)[number];

export interface Appearance {
  design: Design;
  tag: TagLook;
  arrangement: Arrangement;
  badge: BadgeStyle;
  /** Accent colour as #RRGGBB, or empty to use the theme embed's colour. */
  accent: string;
  /** Selected-row background as #RRGGBB, or empty for the embed's. */
  soft: string;
  /** Corner roundness in pixels, or null for the embed's. */
  radius: number | null;
}

const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

/** A colour as lower-case #rrggbb, or empty when the value is anything else. */
function hexColour(raw: unknown): string {
  return typeof raw === "string" && HEX_COLOUR.test(raw.trim()) ? raw.trim().toLowerCase() : "";
}

/** A design and optional colours; anything unreadable falls back to the defaults (the theme's settings). */
export function cleanAppearance(value: unknown): Appearance {
  const input = isRecord(value) ? value : {};
  const colour = hexColour;
  const radius = input.radius === null || input.radius === "" || input.radius === undefined ? null : whole(input.radius, 0, 28);
  return {
    design: DESIGNS.find((item) => item === input.design) ?? "cards",
    arrangement: ARRANGEMENTS.find((item) => item === input.arrangement) ?? "list",
    badge: BADGE_STYLES.find((item) => item === input.badge) ?? "inline",
    tag: TAG_LOOKS.find((item) => item === input.tag) ?? "solid",
    accent: colour(input.accent),
    soft: colour(input.soft),
    radius,
  };
}

export interface QuantityOffer extends OfferBase {
  type: "quantity";
  /** Shopify product ids (gid://shopify/Product/...). The quantity counts across all of them together. */
  productIds: string[];
  /** Collections (gid://shopify/Collection/...): every product in them is covered too, today and as the collection changes. */
  collectionIds: string[];
  tiers: Tier[];
  /** A short label on one pack on the product page, such as "Most popular". Empty for none. */
  badge: string;
  /** The pack (its quantity) that carries the badge. 0 means the best, last pack. */
  badgeQuantity: number;
  /** The colour of the main badge's pill as #rrggbb, or empty for the default (dark). */
  badgeColor: string;
  /** Set when the offer's own size pickers replace the theme's size and quantity pickers, which are then hidden. Left out when they show. */
  hideThemePickers?: true;
}

export interface BogoOffer extends OfferBase {
  type: "bogo";
  buyProductIds: string[];
  /** Collections whose products can be bought for the deal, besides buyProductIds. */
  buyCollectionIds: string[];
  buyQuantity: number;
  /** Empty means the reward comes from the same products the shopper buys. */
  getProductIds: string[];
  getQuantity: number;
  reward: Reward;
  /** The most times the deal can apply in one order. 0 for no limit. */
  limit: number;
  /** More options after the first (same-product rewards only): "buy 2, get 3 free" next to "buy 1, get 1 free". */
  deals: BogoDeal[];
}

export interface BogoDeal {
  buyQuantity: number;
  getQuantity: number;
  reward: Reward;
}

/** Every option of a buy-X-get-Y offer: the first one, then the extra ones. */
export function dealsOf(offer: BogoOffer): BogoDeal[] {
  return [{ buyQuantity: offer.buyQuantity, getQuantity: offer.getQuantity, reward: offer.reward }, ...(offer.deals ?? [])];
}

/** The extra options a merchant added, the unreadable ones dropped, with no more than the limit and no repeats. */
export function cleanDeals(value: unknown, first: { buyQuantity: number; getQuantity: number }): BogoDeal[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set([`${first.buyQuantity}/${first.getQuantity}`]);
  const out: BogoDeal[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const buyQuantity = whole(raw.buyQuantity, 1, LIMITS.itemQuantity);
    const getQuantity = whole(raw.getQuantity, 1, LIMITS.itemQuantity);
    const reward = cleanReward(raw.reward);
    const key = `${buyQuantity}/${getQuantity}`;
    if (buyQuantity === null || getQuantity === null || reward === null || seen.has(key)) continue;
    seen.add(key);
    out.push({ buyQuantity, getQuantity, reward });
  }
  return out.slice(0, LIMITS.bogoDeals);
}

export interface BundleItem {
  productId: string;
  /** How many of this product make one bundle. */
  quantity: number;
}

export interface BundleOffer extends OfferBase {
  type: "bundle";
  items: BundleItem[];
  /** One of items[].productId: whose product page shows this bundle. */
  anchorProductId: string;
  kind: DiscountKind;
  /** percent: off the bundle. amount: off each whole bundle. fixed_price: the price of each whole bundle. */
  value: number;
}

export interface MixMatchOffer extends OfferBase {
  type: "mix_match";
  /** The products a shopper can mix from. */
  productIds: string[];
  /** How many items make one group. */
  choose: number;
  kind: DiscountKind;
  /** percent: off the group. amount: off each group. fixed_price: the price of each group. */
  value: number;
}

/** How the frequently-bought-together suggestions are laid out on the product page. */
export type FbtLayout = "classic" | "stacked" | "compact" | "grid" | "carousel";
export const FBT_LAYOUTS: readonly FbtLayout[] = ["classic", "stacked", "compact", "grid", "carousel"];

export interface FbtOffer extends OfferBase {
  type: "fbt";
  layout: FbtLayout;
  /** The product whose page shows the suggestions. */
  mainProductId: string;
  /** The products suggested with it. */
  productIds: string[];
  kind: DiscountKind;
  /** The discount when the main product and all suggestions are bought together. */
  value: number;
  /** Columns in the classic and grid layouts. 0 is automatic: one row for the classic layout. */
  columns: number;
  /** Whether the suggested products' own pages show the same set. */
  showOnSuggested: boolean;
}

export interface GiftOffer extends OfferBase {
  type: "gift";
  giftProductId: string;
  /** How many of the gift are free. */
  quantity: number;
  trigger: { kind: "subtotal" | "quantity"; value: number };
  /** Where the gift card shows on product pages (the unlock rule is the trigger, whatever is bought). */
  showOn: GiftShowOn;
  /** More gifts after the first, each with its own unlock: "spend 50 get A, spend 100 get B too". */
  tiers: GiftTier[];
}

export interface GiftTier {
  giftProductId: string;
  quantity: number;
  trigger: { kind: "subtotal" | "quantity"; value: number };
}

/** Every gift of an offer: the first one, then the extra ones. */
export function giftsOf(offer: GiftOffer): GiftTier[] {
  return [{ giftProductId: offer.giftProductId, quantity: offer.quantity, trigger: offer.trigger }, ...(offer.tiers ?? [])];
}

/** The extra gifts a merchant added: the unreadable ones dropped, no more than the limit. */
export function cleanGiftTiers(value: unknown): GiftTier[] {
  if (!Array.isArray(value)) return [];
  const out: GiftTier[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const giftProductId = productIdOf(raw.giftProductId);
    const quantity = whole(raw.quantity, 1, LIMITS.giftQuantity) ?? 1;
    const trigger = isRecord(raw.trigger) ? raw.trigger : {};
    const kind = trigger.kind === "quantity" ? "quantity" : trigger.kind === "subtotal" ? "subtotal" : null;
    const amount = numberOf(trigger.value);
    if (!giftProductId || kind === null || !Number.isFinite(amount) || amount <= 0 || amount > LIMITS.maxAmount) continue;
    out.push({ giftProductId, quantity, trigger: { kind, value: Math.round(amount * 100) / 100 } });
  }
  return out.slice(0, LIMITS.giftTiers);
}

export interface GiftShowOn {
  kind: "all" | "collections" | "products";
  collectionIds: string[];
  productIds: string[];
}

export const SHOW_ON_KINDS = ["all", "collections", "products"] as const;
const COLLECTION_ID = /^gid:\/\/shopify\/Collection\/\d+$/;

/** Where a gift shows; anything unreadable (an older offer) means every product page. */
export function cleanShowOn(value: unknown): GiftShowOn {
  const input = isRecord(value) ? value : {};
  const kind = SHOW_ON_KINDS.find((item) => item === input.kind) ?? "all";
  const collectionIds = Array.isArray(input.collectionIds)
    ? [...new Set(input.collectionIds.filter((id): id is string => typeof id === "string" && COLLECTION_ID.test(id)))].slice(0, 100)
    : [];
  return { kind, collectionIds, productIds: cleanProductIds(input.productIds, 100) };
}

/** Collection ids an offer targets: valid ones only, no repeats, and no more than the limit. */
export function cleanCollectionIds(value: unknown, max: number = LIMITS.collectionsPerOffer): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string" && COLLECTION_ID.test(item)) seen.add(item);
    if (seen.size >= max) break;
  }
  return [...seen];
}

/** Every collection the active offers target, for the checkout Function to look products up in. */
export function collectionIdsOf(offers: readonly Offer[]): string[] {
  const ids = offers.flatMap((offer) => (offer.type === "quantity" ? offer.collectionIds : offer.type === "bogo" ? offer.buyCollectionIds : []));
  return [...new Set(ids)].slice(0, LIMITS.collectionsTotal);
}

export interface UpsellOffer extends OfferBase {
  type: "checkbox_upsell";
  /** The products whose pages offer the checkbox. */
  hostProductIds: string[];
  productId: string;
  reward: Reward;
  /** The checkbox text, such as "Add a gift box". */
  label: string;
}

export type Offer = QuantityOffer | BogoOffer | BundleOffer | MixMatchOffer | FbtOffer | GiftOffer | UpsellOffer;
export type OfferType = Offer["type"];

export interface OffersConfig {
  v: 2;
  offers: Offer[];
}

export const LIMITS = {
  bogoDeals: 4,
  giftTiers: 3,
  offers: 50,
  productsPerOffer: 100,
  collectionsPerOffer: 10,
  collectionsTotal: 50,
  tiers: 5,
  bundleItems: 6,
  fbtItems: 5,
  itemQuantity: 10,
  mixChoose: 10,
  giftQuantity: 5,
  title: 60,
  label: 30,
  badge: 30,
  maxQuantity: 1000,
  maxAmount: 100000,
  priority: 1000,
} as const;

export const EMPTY_CONFIG: OffersConfig = { v: 2, offers: [] };

/** When two offers want the same items and no priority is set: sets first, then deals, then plain tiers. */
export const DEFAULT_PRIORITY: Record<OfferType, number> = {
  bundle: 10,
  mix_match: 20,
  fbt: 30,
  bogo: 40,
  gift: 60,
  checkbox_upsell: 70,
  quantity: 100,
};

const PRODUCT_ID = /^gid:\/\/shopify\/Product\/\d+$/;
const OFFER_ID = /^[a-zA-Z0-9_-]{1,40}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const COUNTRY = /^[A-Z]{2}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const numberOf = (value: unknown): number =>
  typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;

const whole = (value: unknown, min: number, max: number): number | null => {
  const n = numberOf(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const text = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * The discount value for a kind: a percentage, an amount with cents, or 0 for "none".
 * null when it is not usable.
 */
function cleanValue(kind: DiscountKind | RewardKind, value: unknown): number | null {
  if (kind === "none" || kind === "free") return 0;
  const n = numberOf(value);
  if (!Number.isFinite(n)) return null;
  if (kind === "percent") return n >= 1 && n <= 100 ? Math.round(n * 100) / 100 : null;
  return n > 0 && n <= LIMITS.maxAmount ? Math.round(n * 100) / 100 : null;
}

const KINDS: readonly DiscountKind[] = ["percent", "amount", "fixed_price", "none"];
const REWARDS: readonly RewardKind[] = ["free", "percent", "amount", "fixed_price"];

const kindOf = (value: unknown): DiscountKind | null => KINDS.find((kind) => kind === value) ?? null;
const rewardKindOf = (value: unknown): RewardKind | null => REWARDS.find((kind) => kind === value) ?? null;

function cleanProductIds(value: unknown, max: number = LIMITS.productsPerOffer): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string" && PRODUCT_ID.test(item)) seen.add(item);
    if (seen.size >= max) break;
  }
  return [...seen];
}

const productIdOf = (value: unknown): string | null => (typeof value === "string" && PRODUCT_ID.test(value) ? value : null);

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
    byQuantity.set(quantity, { quantity, kind, value: amount, label: text(raw.label, LIMITS.label), badge: text(raw.badge, LIMITS.badge), badgeColor: hexColour(raw.badgeColor) });
  }
  return [...byQuantity.values()].sort((a, b) => a.quantity - b.quantity).slice(0, LIMITS.tiers);
}

/** The index of the pack that carries the badge: the one the merchant chose, else the last (best) one. -1 with no packs. */
export function badgedTier(tiers: readonly { quantity: number }[], badgeQuantity: number | undefined): number {
  if (tiers.length === 0) return -1;
  const chosen = tiers.findIndex((tier) => tier.quantity === badgeQuantity);
  return chosen >= 0 ? chosen : tiers.length - 1;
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

function cleanDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = DATE.exec(value.slice(0, 10));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const real = new Date(Date.UTC(year, month - 1, day));
  const valid = real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day;
  return valid ? value.slice(0, 10) : null;
}

export function cleanSchedule(value: unknown): Schedule {
  const raw = isRecord(value) ? value : {};
  const start = cleanDate(raw.start);
  const end = cleanDate(raw.end);
  // An end before the start would never be active: keep neither rather than silently never apply.
  return start && end && end < start ? { start: null, end: null } : { start, end };
}

export function cleanConditions(value: unknown): Conditions {
  const raw = isRecord(value) ? value : {};
  const minSubtotal = numberOf(raw.minSubtotal);
  const countries = Array.isArray(raw.countries)
    ? [...new Set(raw.countries.filter((item): item is string => typeof item === "string" && COUNTRY.test(item)))].slice(0, 50)
    : [];
  return {
    minSubtotal: Number.isFinite(minSubtotal) && minSubtotal > 0 && minSubtotal <= LIMITS.maxAmount ? Math.round(minSubtotal * 100) / 100 : 0,
    minQuantity: whole(raw.minQuantity, 1, LIMITS.maxQuantity) ?? 0,
    firstOrderOnly: raw.firstOrderOnly === true,
    countries,
  };
}

export function cleanCombine(value: unknown): Combine {
  const raw = isRecord(value) ? value : {};
  return { discounts: raw.discounts !== false, shipping: raw.shipping !== false };
}

function cleanReward(value: unknown): Reward | null {
  const raw = isRecord(value) ? value : {};
  const kind = rewardKindOf(raw.kind);
  if (!kind) return null;
  const amount = cleanValue(kind, raw.value);
  return amount === null ? null : { kind, value: amount };
}

/**
 * One offer from anything: what is saved, or what arrives from the page. Returns null when the
 * offer is not usable (no products, no valid tier, a bundle with fewer than two products...), so
 * one damaged offer never breaks the others or the store front.
 */
export function cleanOffer(input: unknown): Offer | null {
  if (!isRecord(input)) return null;
  const id = typeof input.id === "string" && OFFER_ID.test(input.id) ? input.id : null;
  const title = text(input.title, LIMITS.title);
  const type = input.type;
  if (!id || !title || typeof type !== "string" || !(type in DEFAULT_PRIORITY)) return null;

  const base = {
    id,
    title,
    enabled: input.enabled !== false,
    priority: whole(input.priority, 1, LIMITS.priority) ?? DEFAULT_PRIORITY[type as OfferType],
    schedule: cleanSchedule(input.schedule),
    conditions: cleanConditions(input.conditions),
    combine: cleanCombine(input.combine),
    appearance: cleanAppearance(input.appearance),
    icon: cleanIcon(input.icon),
    ...(input.hideTitle === true ? { hideTitle: true as const } : {}),
  };

  switch (type) {
    case "quantity": {
      const productIds = cleanProductIds(input.productIds);
      const collectionIds = cleanCollectionIds(input.collectionIds);
      const tiers = cleanTiers(input.tiers);
      if ((productIds.length === 0 && collectionIds.length === 0) || tiers.length === 0) return null;
      return {
        ...base,
        type,
        productIds,
        collectionIds,
        tiers,
        badge: text(input.badge, LIMITS.badge),
        badgeColor: hexColour(input.badgeColor),
        badgeQuantity: tiers.some((tier) => tier.quantity === whole(input.badgeQuantity, 2, LIMITS.maxQuantity)) ? (whole(input.badgeQuantity, 2, LIMITS.maxQuantity) as number) : 0,
        ...(input.hideThemePickers === true ? { hideThemePickers: true as const } : {}),
      };
    }
    case "bundle": {
      const items = cleanItems(input.items);
      const kind = kindOf(input.kind);
      const value = kind ? cleanValue(kind, input.value) : null;
      if (items.length < 2 || kind === null || value === null) return null;
      // The anchor must be one of the bundle's own products; otherwise the first product is used,
      // so a bad or missing anchor never breaks the offer.
      const given = typeof input.anchorProductId === "string" ? input.anchorProductId : null;
      const anchorProductId = items.some((item) => item.productId === given) ? (given as string) : items[0]!.productId;
      return { ...base, type, items, anchorProductId, kind, value };
    }
    case "bogo": {
      const buyProductIds = cleanProductIds(input.buyProductIds);
      const buyCollectionIds = cleanCollectionIds(input.buyCollectionIds);
      const getProductIds = cleanProductIds(input.getProductIds);
      const buyQuantity = whole(input.buyQuantity, 1, LIMITS.itemQuantity);
      const getQuantity = whole(input.getQuantity, 1, LIMITS.itemQuantity);
      const reward = cleanReward(input.reward);
      if ((buyProductIds.length === 0 && buyCollectionIds.length === 0) || buyQuantity === null || getQuantity === null || reward === null) return null;
      return {
        ...base,
        type,
        buyProductIds,
        buyCollectionIds,
        buyQuantity,
        getProductIds,
        getQuantity,
        reward,
        limit: whole(input.limit, 0, LIMITS.maxQuantity) ?? 0,
        // Extra options only make sense when the reward is the same product: the page shows quantities of it.
        deals: getProductIds.length === 0 ? cleanDeals(input.deals, { buyQuantity, getQuantity }) : [],
      };
    }
    case "mix_match": {
      const productIds = cleanProductIds(input.productIds);
      const choose = whole(input.choose, 2, LIMITS.mixChoose);
      const kind = kindOf(input.kind);
      const value = kind ? cleanValue(kind, input.value) : null;
      if (productIds.length < 2 || choose === null || kind === null || value === null) return null;
      return { ...base, type, productIds, choose, kind, value };
    }
    case "fbt": {
      const mainProductId = productIdOf(input.mainProductId);
      const productIds = cleanProductIds(input.productIds, LIMITS.fbtItems).filter((productId) => productId !== mainProductId);
      const kind = kindOf(input.kind);
      const value = kind ? cleanValue(kind, input.value) : null;
      if (!mainProductId || productIds.length === 0 || kind === null || value === null) return null;
      const layout = FBT_LAYOUTS.find((item) => item === input.layout) ?? "classic";
      const columns = whole(input.columns, 0, 6) ?? 0;
      return { ...base, type, layout, mainProductId, productIds, kind, value, columns, showOnSuggested: input.showOnSuggested === true };
    }
    case "gift": {
      const giftProductId = productIdOf(input.giftProductId);
      const quantity = whole(input.quantity, 1, LIMITS.giftQuantity) ?? 1;
      const trigger = isRecord(input.trigger) ? input.trigger : {};
      const kind = trigger.kind === "quantity" ? "quantity" : trigger.kind === "subtotal" ? "subtotal" : null;
      const amount = numberOf(trigger.value);
      if (!giftProductId || kind === null || !Number.isFinite(amount) || amount <= 0 || amount > LIMITS.maxAmount) return null;
      const showOn = cleanShowOn(input.showOn);
      // A "show on" with nothing chosen would show nowhere: fall back to every product page.
      const usable = showOn.kind === "all" || (showOn.kind === "collections" ? showOn.collectionIds.length > 0 : showOn.productIds.length > 0);
      return { ...base, type, giftProductId, quantity, trigger: { kind, value: Math.round(amount * 100) / 100 }, showOn: usable ? showOn : { ...showOn, kind: "all" }, tiers: cleanGiftTiers(input.tiers) };
    }
    case "checkbox_upsell": {
      const hostProductIds = cleanProductIds(input.hostProductIds);
      const productId = productIdOf(input.productId);
      const reward = cleanReward(input.reward);
      if (hostProductIds.length === 0 || !productId || reward === null) return null;
      return { ...base, type, hostProductIds, productId, reward, label: text(input.label, 80) || title };
    }
    default:
      return null;
  }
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
  return { v: 2, offers };
}

/** What is wrong with an offer a merchant is editing, in words they can act on. Empty when fine. */
export function offerProblems(input: unknown): string[] {
  const problems: string[] = [];
  if (!isRecord(input)) return ["The offer is missing."];
  if (typeof input.title !== "string" || !input.title.trim()) problems.push("Give the offer a name.");

  const discount = (kindValue: unknown, amount: unknown, what: string) => {
    const kind = kindOf(kindValue);
    if (!kind || cleanValue(kind, amount) === null) problems.push(`Enter a valid discount for ${what}.`);
  };

  switch (input.type) {
    case "quantity":
      if (cleanProductIds(input.productIds).length === 0 && cleanCollectionIds(input.collectionIds).length === 0) problems.push("Choose at least one product or collection.");
      if (cleanTiers(input.tiers).length === 0) problems.push("Add at least one tier: a quantity of 2 or more, and a discount.");
      break;
    case "bundle":
      if (cleanItems(input.items).length < 2) problems.push("A bundle needs at least two different products.");
      discount(input.kind, input.value, "the bundle");
      break;
    case "bogo": {
      if (cleanProductIds(input.buyProductIds).length === 0 && cleanCollectionIds(input.buyCollectionIds).length === 0) problems.push("Choose the products or collections shoppers buy.");
      if (whole(input.buyQuantity, 1, LIMITS.itemQuantity) === null) problems.push("Enter how many shoppers buy (1 to 10).");
      if (whole(input.getQuantity, 1, LIMITS.itemQuantity) === null) problems.push("Enter how many shoppers get (1 to 10).");
      if (cleanReward(input.reward) === null) problems.push("Enter a valid reward for the items shoppers get.");
      if (Array.isArray(input.deals)) {
        const first = `${numberOf(input.buyQuantity)}/${numberOf(input.getQuantity)}`;
        const seen = new Set([first]);
        input.deals.forEach((raw: unknown, index: number) => {
          const deal = isRecord(raw) ? raw : {};
          const label = `Option ${index + 2}`;
          const buy = whole(deal.buyQuantity, 1, LIMITS.itemQuantity);
          const get = whole(deal.getQuantity, 1, LIMITS.itemQuantity);
          if (buy === null || get === null || cleanReward(deal.reward) === null) problems.push(`${label}: enter the quantities (1 to 10) and a valid reward.`);
          else if (seen.has(`${buy}/${get}`)) problems.push(`${label}: another option already buys ${buy} and gets ${get}.`);
          else seen.add(`${buy}/${get}`);
        });
        if (input.deals.length > LIMITS.bogoDeals) problems.push(`Use at most ${LIMITS.bogoDeals + 1} options.`);
      }
      break;
    }
    case "mix_match":
      if (cleanProductIds(input.productIds).length < 2) problems.push("Choose at least two products to mix from.");
      if (whole(input.choose, 2, LIMITS.mixChoose) === null) problems.push("Enter how many items make one group (2 to 10).");
      discount(input.kind, input.value, "the group");
      break;
    case "fbt":
      if (!productIdOf(input.mainProductId)) problems.push("Choose the product whose page shows the suggestions.");
      if (cleanProductIds(input.productIds, LIMITS.fbtItems).length === 0) problems.push("Add at least one suggested product.");
      discount(input.kind, input.value, "the set");
      break;
    case "gift": {
      if (!productIdOf(input.giftProductId)) problems.push("Choose the gift product.");
      const trigger = isRecord(input.trigger) ? input.trigger : {};
      const amount = numberOf(trigger.value);
      if (!(trigger.kind === "subtotal" || trigger.kind === "quantity") || !(amount > 0)) {
        problems.push("Enter what the shopper must reach to get the gift.");
      }
      const showOn = cleanShowOn(input.showOn);
      if (showOn.kind === "collections" && showOn.collectionIds.length === 0) problems.push("Choose the collections that show the gift, or show it on every product.");
      if (showOn.kind === "products" && showOn.productIds.length === 0) problems.push("Choose the products that show the gift, or show it on every product.");
      if (Array.isArray(input.tiers)) {
        input.tiers.forEach((raw: unknown, index: number) => {
          const tier = isRecord(raw) ? raw : {};
          const when = isRecord(tier.trigger) ? tier.trigger : {};
          if (!productIdOf(tier.giftProductId)) problems.push(`Gift ${index + 2}: choose the gift product.`);
          else if (!(when.kind === "subtotal" || when.kind === "quantity") || !(numberOf(when.value) > 0)) problems.push(`Gift ${index + 2}: enter what the shopper must reach to get it.`);
        });
        if (input.tiers.length > LIMITS.giftTiers) problems.push(`Use at most ${LIMITS.giftTiers + 1} gifts in one offer.`);
      }
      break;
    }
    case "checkbox_upsell":
      if (cleanProductIds(input.hostProductIds).length === 0) problems.push("Choose the products that offer the checkbox.");
      if (!productIdOf(input.productId)) problems.push("Choose the product to offer.");
      if (cleanReward(input.reward) === null) problems.push("Enter a valid price for the offered product.");
      break;
    default:
      problems.push("Choose the type of offer.");
  }

  const schedule = isRecord(input.schedule) ? input.schedule : {};
  const start = cleanDate(schedule.start);
  const end = cleanDate(schedule.end);
  if (start && end && end < start) problems.push("The end date can't be before the start date.");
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

/** The words for a tier, for the storefront and the admin: "Buy 3, save 15%" or "Buy 2 for 20.00". */
export function tierLabel(tier: Tier, money: (amount: number) => string = (n) => n.toFixed(2)): string {
  switch (tier.kind) {
    case "percent":
      return `Buy ${tier.quantity}, save ${tier.value}%`;
    case "amount":
      return `Buy ${tier.quantity}, save ${money(tier.value)} each`;
    case "fixed_price":
      return `Buy ${tier.quantity} for ${money(tier.value)}`;
    default:
      return `Buy ${tier.quantity}`;
  }
}

/**
 * The texts BundleBee's discount can carry for an offer: they become the title of the discount on the
 * order, which is how a paid order is matched back to the offer that priced it. A quantity offer uses
 * the label of each tier it has; every other offer uses its own title.
 */
export function offerMessages(offer: Offer): string[] {
  const texts = offer.type === "quantity" ? offer.tiers.map((tier) => tierLabel(tier)) : [offer.title];
  return texts.map((text) => text.trim()).filter((text) => text !== "");
}

/** Every offer's discount texts in lower case, each pointing at its offer; the first offer wins a shared text. */
export function messageIndex(offers: readonly Offer[]): Record<string, string> {
  const index: Record<string, string> = {};
  for (const offer of offers) {
    for (const text of offerMessages(offer)) {
      const key = text.toLowerCase();
      if (!(key in index)) index[key] = offer.id;
    }
  }
  return index;
}

/** The numeric id at the end of a product's id. */
export function productNumber(gid: string): string | null {
  const last = gid.split("/").pop() ?? "";
  return /^\d+$/.test(last) ? last : null;
}
