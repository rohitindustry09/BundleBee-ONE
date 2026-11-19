import { bestTier, dealsOf, giftsOf, tierLabel } from "./offers";
import type {
  BogoDeal,
  BogoOffer,
  BundleOffer,
  DiscountKind,
  FbtOffer,
  GiftOffer,
  MixMatchOffer,
  Offer,
  OffersConfig,
  QuantityOffer,
  Reward,
  UpsellOffer,
} from "./offers";

/** One line of a cart, as the discount Function sees it. */
export interface CartLine {
  id: string;
  /** The line's product (gid://shopify/Product/...). */
  productId: string;
  /** Which of the offers' target collections the product is in (from the Function's input). */
  collections?: readonly string[];
  quantity: number;
  /** The price of one item in the cart's currency. */
  unit: number;
  /**
   * The offer this line was added for (the `_bb` line property): a gift or an upsell product only
   * gets its price when it carries its own offer's id, so adding the product by hand never does.
   */
  ref?: string;
}

/** What the cart as a whole looks like, for the conditions on an offer. */
export interface CartInfo {
  subtotal: number;
  totalQuantity: number;
  /** Today in the store's timezone, YYYY-MM-DD; null when unknown (then dated offers do not run). */
  date: string | null;
  /** The shopper's country code, when known. */
  country: string | null;
  /** How many orders the signed-in customer has made; null when not signed in. */
  ordersCount: number | null;
}

/** A discount on some of a line's items. */
export interface Candidate {
  lineId: string;
  /** How many of the line's items get the discount. */
  quantity: number;
  /** "percent": a percentage of those items. "amount": an amount off each item, or off all of them (see `each`). */
  kind: "percent" | "amount";
  value: number;
  /** True when `value` is taken off each item, false when it is the total taken off the `quantity` items. */
  each: boolean;
  message: string;
  offerId: string;
}

interface Part {
  line: CartLine;
  units: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** The cart's totals, leaving out lines that are gifts or upsells (they must not unlock themselves). */
export function cartInfoOf(lines: readonly CartLine[], extra: Partial<CartInfo> = {}): CartInfo {
  const paid = lines.filter((line) => !line.ref);
  return {
    subtotal: cents(paid.reduce((sum, line) => sum + line.unit * line.quantity, 0)),
    totalQuantity: paid.reduce((sum, line) => sum + line.quantity, 0),
    date: null,
    country: null,
    ordersCount: null,
    ...extra,
  };
}

/** Whether an offer is switched on, inside its dates, and its conditions hold for this cart. */
export function isActive(offer: Offer, cart: CartInfo): boolean {
  if (!offer.enabled) return false;
  const { start, end } = offer.schedule;
  if (start || end) {
    if (cart.date === null) return false;
    if (start && cart.date < start) return false;
    if (end && cart.date > end) return false;
  }
  const { minSubtotal, minQuantity, firstOrderOnly, countries } = offer.conditions;
  if (minSubtotal > 0 && cart.subtotal < minSubtotal) return false;
  if (minQuantity > 0 && cart.totalQuantity < minQuantity) return false;
  if (firstOrderOnly && cart.ordersCount !== null && cart.ordersCount > 0) return false;
  if (countries.length > 0 && (cart.country === null || !countries.includes(cart.country))) return false;
  return true;
}

/** The discount a set of items gets: the price the merchant set, or nothing. */
interface SetPricing {
  kind: DiscountKind;
  value: number;
}

/** The engine for one cart: what is left of each line, and the discounts given so far. */
class Cart {
  readonly remaining: Map<string, number>;
  readonly candidates: Candidate[] = [];

  constructor(readonly lines: readonly CartLine[]) {
    this.remaining = new Map(lines.map((line) => [line.id, line.quantity]));
  }

  /** Lines of these products, in cart order, that have items left (gift and upsell lines excluded). */
  of(productIds: readonly string[], collectionIds: readonly string[] = []): CartLine[] {
    const wanted = new Set(productIds);
    const inCollection = (line: CartLine) => collectionIds.length > 0 && (line.collections ?? []).some((id) => collectionIds.includes(id));
    return this.lines.filter((line) => (wanted.has(line.productId) || inCollection(line)) && !line.ref && (this.remaining.get(line.id) ?? 0) > 0);
  }

  left(productIds: readonly string[], collectionIds: readonly string[] = []): number {
    return this.of(productIds, collectionIds).reduce((sum, line) => sum + (this.remaining.get(line.id) ?? 0), 0);
  }

  /** Takes `need` items from the lines, in the order given, and says what was taken. */
  take(lines: readonly CartLine[], need: number): Part[] {
    const parts: Part[] = [];
    let still = need;
    for (const line of lines) {
      const have = this.remaining.get(line.id) ?? 0;
      const units = Math.min(have, still);
      if (units <= 0) continue;
      parts.push({ line, units });
      this.remaining.set(line.id, have - units);
      still -= units;
      if (still === 0) break;
    }
    return parts;
  }

  /** Gives the items back (used when a deal turns out not to fit). */
  give(parts: readonly Part[]): void {
    for (const { line, units } of parts) this.remaining.set(line.id, (this.remaining.get(line.id) ?? 0) + units);
  }

  add(candidate: Candidate): void {
    if (candidate.value > 0 && candidate.quantity > 0) this.candidates.push(candidate);
  }

  /**
   * Prices a group of taken items: a percentage off each part, or a total amount shared out in
   * proportion to what each part is worth (so the lines add up to exactly the amount).
   */
  priceSet(parts: readonly Part[], sets: number, pricing: SetPricing, message: string, offerId: string): void {
    const worth = cents(parts.reduce((sum, part) => sum + part.line.unit * part.units, 0));
    if (worth <= 0) return;
    if (pricing.kind === "percent") {
      for (const { line, units } of parts) {
        this.add({ lineId: line.id, quantity: units, kind: "percent", value: pricing.value, each: false, message, offerId });
      }
      return;
    }
    const total =
      pricing.kind === "amount"
        ? Math.min(cents(pricing.value * sets), worth)
        : Math.max(0, cents(worth - pricing.value * sets));
    let given = 0;
    parts.forEach((part, index) => {
      const share =
        index === parts.length - 1 ? cents(total - given) : cents((total * part.line.unit * part.units) / worth);
      given = cents(given + share);
      this.add({ lineId: part.line.id, quantity: part.units, kind: "amount", value: share, each: false, message, offerId });
    });
  }

  /** Prices reward items one by one: free, a percentage, an amount off each, or a price for each. */
  priceReward(parts: readonly Part[], reward: Reward, message: string, offerId: string): void {
    for (const { line, units } of parts) {
      if (reward.kind === "free") {
        this.add({ lineId: line.id, quantity: units, kind: "percent", value: 100, each: false, message, offerId });
      } else if (reward.kind === "percent") {
        this.add({ lineId: line.id, quantity: units, kind: "percent", value: reward.value, each: false, message, offerId });
      } else {
        const off = reward.kind === "amount" ? Math.min(reward.value, line.unit) : Math.max(0, line.unit - reward.value);
        this.add({ lineId: line.id, quantity: units, kind: "amount", value: cents(off), each: true, message, offerId });
      }
    }
  }
}

// ---- one handler per offer type ------------------------------------------------------------

/** A fixed set of products (a bundle, or a frequently-bought-together set): how many full sets are in the cart. */
function applySet(
  cart: Cart,
  items: readonly { productId: string; quantity: number }[],
  pricing: SetPricing,
  message: string,
  offerId: string,
): void {
  if (pricing.kind === "none") return;
  const sets = Math.min(...items.map((item) => Math.floor(cart.left([item.productId]) / item.quantity)));
  if (!Number.isFinite(sets) || sets < 1) return;
  const taken: Part[] = [];
  for (const item of items) taken.push(...cart.take(cart.of([item.productId]), sets * item.quantity));
  cart.priceSet(taken, sets, pricing, message, offerId);
}

function applyBundle(cart: Cart, offer: BundleOffer): void {
  applySet(cart, offer.items, offer, offer.title, offer.id);
}

function applyFbt(cart: Cart, offer: FbtOffer): void {
  const items = [offer.mainProductId, ...offer.productIds].map((productId) => ({ productId, quantity: 1 }));
  applySet(cart, items, offer, offer.title, offer.id);
}

function applyMixMatch(cart: Cart, offer: MixMatchOffer): void {
  if (offer.kind === "none") return;
  const sets = Math.floor(cart.left(offer.productIds) / offer.choose);
  if (sets < 1) return;
  const taken = cart.take(cart.of(offer.productIds), sets * offer.choose);
  cart.priceSet(taken, sets, offer, offer.title, offer.id);
}

function applyQuantity(cart: Cart, offer: QuantityOffer): void {
  const mine = cart.of(offer.productIds, offer.collectionIds);
  const count = mine.reduce((sum, line) => sum + (cart.remaining.get(line.id) ?? 0), 0);
  const tier = bestTier(offer.tiers, count);
  if (!tier || tier.kind === "none") return;
  const message = tierLabel(tier);

  if (tier.kind === "fixed_price") {
    // A price for each full group of `quantity` items; the few left over keep their normal price.
    const groups = Math.floor(count / tier.quantity);
    cart.priceSet(cart.take(mine, groups * tier.quantity), groups, tier, message, offer.id);
    return;
  }
  for (const line of mine) {
    const units = cart.remaining.get(line.id) ?? 0;
    cart.remaining.set(line.id, 0);
    cart.add({
      lineId: line.id,
      quantity: units,
      kind: tier.kind,
      value: tier.kind === "amount" ? cents(Math.min(tier.value, line.unit)) : tier.value,
      each: true,
      message,
      offerId: offer.id,
    });
  }
}

/**
 * Buy X, get Y: the cheapest items are the reward, the dearest are what was bought. With several options the
 * biggest one goes first and the smaller ones take what is left, so a cart that holds exactly one option's
 * quantity gets exactly that option.
 */
function applyBogo(cart: Cart, offer: BogoOffer): void {
  const same = offer.getProductIds.length === 0;
  const deals = dealsOf(offer).sort((a, b) => b.buyQuantity + b.getQuantity - (a.buyQuantity + a.getQuantity));
  for (const deal of deals) applyBogoDeal(cart, offer, deal, same);
}

function applyBogoDeal(cart: Cart, offer: BogoOffer, deal: BogoDeal, same: boolean): void {
  const cheapestFirst = (ids: readonly string[], collections: readonly string[] = []) => [...cart.of(ids, collections)].sort((a, b) => a.unit - b.unit);
  const dearestFirst = (ids: readonly string[], collections: readonly string[] = []) => [...cart.of(ids, collections)].sort((a, b) => b.unit - a.unit);

  const setSize = same ? deal.buyQuantity + deal.getQuantity : 0;
  let sets = same
    ? Math.floor(cart.left(offer.buyProductIds, offer.buyCollectionIds) / setSize)
    : Math.min(Math.floor(cart.left(offer.buyProductIds, offer.buyCollectionIds) / deal.buyQuantity), Math.floor(cart.left(offer.getProductIds) / deal.getQuantity));
  if (offer.limit > 0) sets = Math.min(sets, offer.limit);

  // The two pools can share a product, so try the deal and back off one set at a time if it does not fit.
  for (; sets >= 1; sets -= 1) {
    const rewards = cart.take(same ? cheapestFirst(offer.buyProductIds, offer.buyCollectionIds) : cheapestFirst(offer.getProductIds), sets * deal.getQuantity);
    const bought = cart.take(dearestFirst(offer.buyProductIds, offer.buyCollectionIds), sets * deal.buyQuantity);
    const rewardCount = rewards.reduce((sum, part) => sum + part.units, 0);
    const boughtCount = bought.reduce((sum, part) => sum + part.units, 0);
    if (rewardCount === sets * deal.getQuantity && boughtCount === sets * deal.buyQuantity) {
      cart.priceReward(rewards, deal.reward, offer.title, offer.id);
      return;
    }
    cart.give(rewards);
    cart.give(bought);
  }
}

/** The lines added for this offer (a gift or an upsell), as far as the offer allows. */
function offerLines(cart: Cart, productId: string, offerId: string): CartLine[] {
  return cart.lines.filter((line) => line.ref === offerId && line.productId === productId && (cart.remaining.get(line.id) ?? 0) > 0);
}

function applyGift(cart: Cart, offer: GiftOffer, info: CartInfo): void {
  // Each gift unlocks on its own: spend 50 and the first arrives, spend 100 and the second joins it.
  for (const gift of giftsOf(offer)) {
    const reached = gift.trigger.kind === "subtotal" ? info.subtotal >= gift.trigger.value : info.totalQuantity >= gift.trigger.value;
    if (!reached) continue;
    const parts = cart.take(offerLines(cart, gift.giftProductId, offer.id), gift.quantity);
    cart.priceReward(parts, { kind: "free", value: 0 }, offer.title, offer.id);
  }
}

function applyUpsell(cart: Cart, offer: UpsellOffer): void {
  const hosts = cart.left(offer.hostProductIds);
  if (hosts < 1) return;
  // One upsell item for each product it was offered on.
  const parts = cart.take(offerLines(cart, offer.productId, offer.id), hosts);
  cart.priceReward(parts, offer.reward, offer.title, offer.id);
}

/** How much one full set of a set-type offer saves; used to let the bigger saving go first on a tie. */
function perSetSaving(offer: Offer, lines: readonly CartLine[]): number {
  const priceOf = (productId: string) => lines.find((line) => line.productId === productId)?.unit ?? 0;
  let worth = 0;
  let kind: DiscountKind;
  let value: number;
  if (offer.type === "bundle") {
    worth = offer.items.reduce((sum, item) => sum + priceOf(item.productId) * item.quantity, 0);
    ({ kind, value } = offer);
  } else if (offer.type === "fbt") {
    worth = [offer.mainProductId, ...offer.productIds].reduce((sum, productId) => sum + priceOf(productId), 0);
    ({ kind, value } = offer);
  } else if (offer.type === "mix_match") {
    worth = offer.productIds.map(priceOf).sort((a, b) => b - a).slice(0, offer.choose).reduce((sum, price) => sum + price, 0);
    ({ kind, value } = offer);
  } else {
    return 0;
  }
  if (kind === "percent") return (worth * value) / 100;
  if (kind === "amount") return Math.min(value, worth);
  if (kind === "fixed_price") return Math.max(0, worth - value);
  return 0;
}

/**
 * The discounts for a cart. A line's item gets at most one discount: offers run by priority (lower
 * first; on a tie the set that saves more goes first), each taking the items it uses so no item is
 * discounted twice. The Function turns these into Shopify's cart operations.
 */
export function calcDiscounts(lines: readonly CartLine[], config: OffersConfig, extra: Partial<CartInfo> = {}): Candidate[] {
  const info = cartInfoOf(lines, extra);
  const cart = new Cart(lines);

  const active = config.offers
    .filter((offer) => isActive(offer, info))
    .map((offer, order) => ({ offer, order, saves: perSetSaving(offer, lines) }))
    .sort((a, b) => a.offer.priority - b.offer.priority || b.saves - a.saves || a.order - b.order);

  for (const { offer } of active) {
    switch (offer.type) {
      case "bundle":
        applyBundle(cart, offer);
        break;
      case "fbt":
        applyFbt(cart, offer);
        break;
      case "mix_match":
        applyMixMatch(cart, offer);
        break;
      case "bogo":
        applyBogo(cart, offer);
        break;
      case "quantity":
        applyQuantity(cart, offer);
        break;
      case "gift":
        applyGift(cart, offer, info);
        break;
      case "checkbox_upsell":
        applyUpsell(cart, offer);
        break;
    }
  }
  return cart.candidates;
}

/** For the storefront: the offers that show on a product's page, enabled ones only. */
export function offersForProduct(config: OffersConfig, productId: string, collectionIds: readonly string[] = []): Offer[] {
  const inAny = (ids: readonly string[]) => ids.some((id) => collectionIds.includes(id));
  return config.offers.filter((offer) => {
    if (!offer.enabled) return false;
    switch (offer.type) {
      case "quantity":
        return offer.productIds.includes(productId) || inAny(offer.collectionIds);
      case "mix_match":
        return offer.productIds.includes(productId);
      case "bundle":
        return offer.items.some((item) => item.productId === productId);
      case "bogo":
        return offer.buyProductIds.includes(productId) || inAny(offer.buyCollectionIds) || offer.getProductIds.includes(productId);
      case "fbt":
        return offer.mainProductId === productId;
      case "gift":
        return false;
      case "checkbox_upsell":
        return offer.hostProductIds.includes(productId);
    }
  });
}
