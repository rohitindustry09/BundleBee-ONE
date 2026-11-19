import { cleanOffer, cleanOffers, DEFAULT_PRIORITY } from "./offers";
import type { Offer, OffersConfig, OfferType } from "./offers";

/**
 * The offers as the discount Function reads them. Shopify returns a metafield to a Function only if
 * it is 10,000 bytes or less, so the full offers (which have names, labels, badges and so on that
 * pricing does not need) are squeezed into short keys and split into shards of at most SHARD_BYTES.
 * A set that cannot fit is refused when the merchant saves, never silently dropped at checkout.
 *
 * Only switched-on offers are written. Everything is checked again through `cleanOffer` on the way
 * back, so a damaged shard can only lose offers, never produce a wrong price.
 */
export const SHARD_BYTES = 9000;
export const MAX_SHARDS = 4;

const PRODUCT_PREFIX = "gid://shopify/Product/";
const COLLECTION_PREFIX = "gid://shopify/Collection/";

const TYPE_CODE: Record<OfferType, string> = {
  quantity: "q",
  bundle: "b",
  bogo: "g",
  mix_match: "m",
  fbt: "f",
  gift: "x",
  checkbox_upsell: "u",
};
const CODE_TYPE = Object.fromEntries(Object.entries(TYPE_CODE).map(([type, code]) => [code, type])) as Record<string, OfferType>;

const KIND_CODE: Record<string, string> = { percent: "p", amount: "a", fixed_price: "f", none: "n", free: "x" };
const CODE_KIND = Object.fromEntries(Object.entries(KIND_CODE).map(([kind, code]) => [code, kind])) as Record<string, string>;

type Packed = Record<string, unknown>;

const short = (gid: string): string => (gid.startsWith(PRODUCT_PREFIX) ? gid.slice(PRODUCT_PREFIX.length) : gid);
const long = (id: unknown): string => `${PRODUCT_PREFIX}${String(id)}`;
const shorts = (ids: readonly string[]): string[] => ids.map(short);
const shortCollections = (ids: readonly string[]): string[] => ids.map((gid) => (gid.startsWith(COLLECTION_PREFIX) ? gid.slice(COLLECTION_PREFIX.length) : gid));
const longCollections = (ids: unknown): string[] => (Array.isArray(ids) ? ids.map((id) => `${COLLECTION_PREFIX}${String(id)}`) : []);
const longs = (ids: unknown): string[] => (Array.isArray(ids) ? ids.map(long) : []);
const reward = (r: { kind: string; value: number }): unknown[] => [KIND_CODE[r.kind], r.value];
const unreward = (r: unknown): { kind: string | undefined; value: unknown } => {
  const [kind, value] = Array.isArray(r) ? r : [];
  return { kind: CODE_KIND[String(kind)], value };
};

/** One switched-on offer as short-key data. */
export function packOffer(offer: Offer): Packed {
  const out: Packed = { i: offer.id, n: offer.title, t: TYPE_CODE[offer.type] };
  if (offer.priority !== DEFAULT_PRIORITY[offer.type]) out.p = offer.priority;
  if (offer.schedule.start) out.s = offer.schedule.start;
  if (offer.schedule.end) out.e = offer.schedule.end;
  const { minSubtotal, minQuantity, firstOrderOnly, countries } = offer.conditions;
  if (minSubtotal || minQuantity || firstOrderOnly || countries.length) {
    out.c = {
      ...(minSubtotal ? { m: minSubtotal } : {}),
      ...(minQuantity ? { q: minQuantity } : {}),
      ...(firstOrderOnly ? { f: 1 } : {}),
      ...(countries.length ? { k: countries } : {}),
    };
  }

  switch (offer.type) {
    case "quantity":
      out.r = shorts(offer.productIds);
      if (offer.collectionIds.length) out.rc = shortCollections(offer.collectionIds);
      out.a = offer.tiers.map((tier) => [tier.quantity, KIND_CODE[tier.kind], tier.value]);
      break;
    case "bundle":
      out.it = offer.items.map((item) => [short(item.productId), item.quantity]);
      out.an = short(offer.anchorProductId);
      out.k = KIND_CODE[offer.kind];
      out.v = offer.value;
      break;
    case "bogo":
      out.bp = shorts(offer.buyProductIds);
      if (offer.buyCollectionIds.length) out.bc = shortCollections(offer.buyCollectionIds);
      out.bq = offer.buyQuantity;
      if (offer.getProductIds.length) out.gp = shorts(offer.getProductIds);
      out.gq = offer.getQuantity;
      out.rw = reward(offer.reward);
      if (offer.limit) out.l = offer.limit;
      if (offer.deals?.length) out.dl = offer.deals.map((deal) => [deal.buyQuantity, deal.getQuantity, reward(deal.reward)]);
      break;
    case "mix_match":
      out.r = shorts(offer.productIds);
      out.ch = offer.choose;
      out.k = KIND_CODE[offer.kind];
      out.v = offer.value;
      break;
    case "fbt":
      out.mp = short(offer.mainProductId);
      out.r = shorts(offer.productIds);
      out.k = KIND_CODE[offer.kind];
      out.v = offer.value;
      break;
    case "gift":
      out.gp = short(offer.giftProductId);
      out.q = offer.quantity;
      out.tk = offer.trigger.kind === "subtotal" ? "s" : "q";
      out.tv = offer.trigger.value;
      if (offer.tiers?.length) out.gt = offer.tiers.map((tier) => [short(tier.giftProductId), tier.quantity, tier.trigger.kind === "subtotal" ? "s" : "q", tier.trigger.value]);
      break;
    case "checkbox_upsell":
      out.h = shorts(offer.hostProductIds);
      out.pr = short(offer.productId);
      out.rw = reward(offer.reward);
      break;
  }
  return out;
}

/** Short-key data back to a full, checked offer; null when it cannot be one. */
export function unpackOffer(packed: unknown): Offer | null {
  if (typeof packed !== "object" || packed === null || Array.isArray(packed)) return null;
  const p = packed as Packed;
  const type = CODE_TYPE[String(p.t)];
  if (!type) return null;
  const cond = (typeof p.c === "object" && p.c !== null ? p.c : {}) as Record<string, unknown>;

  const input: Record<string, unknown> = {
    id: p.i,
    title: p.n,
    type,
    enabled: true,
    ...(p.p !== undefined ? { priority: p.p } : {}),
    schedule: { start: p.s ?? null, end: p.e ?? null },
    conditions: { minSubtotal: cond.m, minQuantity: cond.q, firstOrderOnly: cond.f === 1, countries: cond.k },
  };

  switch (type) {
    case "quantity":
      input.productIds = longs(p.r);
      input.collectionIds = longCollections(p.rc);
      input.tiers = (Array.isArray(p.a) ? p.a : []).map((tier: unknown) => {
        const [quantity, kind, value] = Array.isArray(tier) ? tier : [];
        return { quantity, kind: CODE_KIND[String(kind)], value };
      });
      break;
    case "bundle":
      input.items = (Array.isArray(p.it) ? p.it : []).map((item: unknown) => {
        const [productId, quantity] = Array.isArray(item) ? item : [];
        return { productId: long(productId), quantity };
      });
      input.anchorProductId = long(p.an);
      input.kind = CODE_KIND[String(p.k)];
      input.value = p.v;
      break;
    case "bogo":
      input.buyProductIds = longs(p.bp);
      input.buyCollectionIds = longCollections(p.bc);
      input.buyQuantity = p.bq;
      input.getProductIds = longs(p.gp);
      input.getQuantity = p.gq;
      input.reward = unreward(p.rw);
      input.limit = p.l ?? 0;
      input.deals = (Array.isArray(p.dl) ? p.dl : []).map((deal: unknown[]) => ({
        buyQuantity: deal[0],
        getQuantity: deal[1],
        reward: unreward(deal[2]),
      }));
      break;
    case "mix_match":
      input.productIds = longs(p.r);
      input.choose = p.ch;
      input.kind = CODE_KIND[String(p.k)];
      input.value = p.v;
      break;
    case "fbt":
      input.mainProductId = long(p.mp);
      input.productIds = longs(p.r);
      input.kind = CODE_KIND[String(p.k)];
      input.value = p.v;
      break;
    case "gift":
      input.giftProductId = long(p.gp);
      input.quantity = p.q;
      input.trigger = { kind: p.tk === "s" ? "subtotal" : "quantity", value: p.tv };
      input.tiers = (Array.isArray(p.gt) ? p.gt : []).map((tier: unknown[]) => ({
        giftProductId: long(tier[0]),
        quantity: tier[1],
        trigger: { kind: tier[2] === "s" ? "subtotal" : "quantity", value: tier[3] },
      }));
      break;
    case "checkbox_upsell":
      input.hostProductIds = longs(p.h);
      input.productId = long(p.pr);
      input.reward = unreward(p.rw);
      break;
  }
  return cleanOffer(input);
}

/** The number of bytes a string takes as UTF-8 (what Shopify's size limit counts). */
export function byteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export class CapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CapacityError";
  }
}

const shardOf = (packed: readonly Packed[]): string => JSON.stringify({ v: 2, o: packed });

/**
 * The shards to write: JSON strings, each within SHARD_BYTES, always MAX_SHARDS long (unused ones are
 * empty) so an old shard never lingers after offers are removed. Throws CapacityError when the
 * switched-on offers need more room than there is.
 */
export function compileOffers(config: OffersConfig): string[] {
  const shards: Packed[][] = [[]];
  for (const offer of config.offers.filter((item) => item.enabled)) {
    const packed = packOffer(offer);
    if (byteLength(shardOf([packed])) > SHARD_BYTES) {
      throw new CapacityError(`"${offer.title}" is too large to apply at checkout. Remove some of its products.`);
    }
    const current = shards[shards.length - 1]!;
    if (byteLength(shardOf([...current, packed])) <= SHARD_BYTES) {
      current.push(packed);
    } else {
      shards.push([packed]);
    }
  }
  if (shards.length > MAX_SHARDS) {
    throw new CapacityError(
      "There are too many active offers to apply at checkout. Pause or delete some offers, or simplify the biggest ones.",
    );
  }
  return Array.from({ length: MAX_SHARDS }, (_, index) => shardOf(shards[index] ?? []));
}

/**
 * The offers from the shards (parsed JSON or JSON text, in any order); anything unreadable is
 * skipped. Shards are read in order, so offers keep the order they were saved in.
 */
export function parseShards(values: readonly unknown[]): OffersConfig {
  const offers: Offer[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    let shard: unknown = value;
    if (typeof value === "string") {
      try {
        shard = JSON.parse(value);
      } catch {
        continue;
      }
    }
    const list = typeof shard === "object" && shard !== null && Array.isArray((shard as Packed).o) ? ((shard as Packed).o as unknown[]) : [];
    for (const packed of list) {
      const offer = unpackOffer(packed);
      if (offer && !seen.has(offer.id)) {
        seen.add(offer.id);
        offers.push(offer);
      }
    }
  }
  return { v: 2, offers };
}

/** The offers a Function should use: the shards when there are any, else the older single metafield. */
export function offersForFunction(shards: readonly unknown[], legacy: unknown): OffersConfig {
  const fromShards = parseShards(shards);
  const hasShards = shards.some((value) => value !== null && value !== undefined && value !== "");
  return hasShards ? fromShards : cleanOffers(legacy ?? null);
}
