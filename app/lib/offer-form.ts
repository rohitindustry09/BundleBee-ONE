import { cleanOffer, offerProblems } from "./offers";
import type { Offer, OfferType } from "./offers";
import { productIdsOfOffer } from "./offer-products";
import type { ProductInfo } from "./offer-products";

/**
 * An offer as it is while a merchant is still typing it: the same shape the saved offer has, but
 * numbers may still be text. `cleanOffer` reads text and numbers alike, so there is one place that
 * decides what a valid offer is, and the form only ever holds plain data.
 */
export type OfferInput = Record<string, unknown>;

/** A product a merchant picked, with a name and picture to show in the form. */
export interface PickedProduct {
  id: string;
  title: string;
  image?: string;
  /** The product's page name on the store, which is what its address is made from. */
  handle?: string;
  /** True when Shopify says it cannot be bought right now (no stock). */
  soldOut?: boolean;
}

/** What the Shopify product picker hands back for one product (only the parts used here). */
export interface PickerProduct {
  id: string;
  title: string;
  handle?: string;
  images?: { originalSrc?: string; src?: string }[];
  tracksInventory?: boolean;
  totalInventory?: number;
  variants?: { inventoryPolicy?: string }[];
}

/** Stock is tracked, none is left, and no variant keeps selling when out of stock. */
function pickerSoldOut(product: PickerProduct): boolean {
  if (!product.tracksInventory || typeof product.totalInventory !== "number" || product.totalInventory > 0) return false;
  return !(product.variants ?? []).some((variant) => String(variant.inventoryPolicy).toUpperCase() === "CONTINUE");
}

export function pickedFromPicker(product: PickerProduct): PickedProduct {
  const first = product.images?.[0];
  return {
    id: product.id,
    title: product.title,
    image: first?.originalSrc ?? first?.src ?? "",
    ...(product.handle ? { handle: product.handle } : {}),
    ...(pickerSoldOut(product) ? { soldOut: true } : {}),
  };
}

/** A product read from the store, as the form keeps it: its name, picture and page handle, and whether it is sold out. */
export function pickedFromInfo(product: ProductInfo): PickedProduct {
  return { id: product.id, title: product.title, image: product.image, handle: product.handle, ...(product.available ? {} : { soldOut: true }) };
}

/** The form's state: the offer, and what is known about each product it names. */
export interface FormState {
  input: OfferInput;
  products: Record<string, PickedProduct>;
}

/** A new id for an offer: letters and digits only, short, and unlikely to repeat. */
export function newOfferId(now: number = Date.now(), random: number = Math.random()): string {
  return `o${now.toString(36)}${Math.floor(random * 1296).toString(36)}`;
}

const COMMON = {
  enabled: true,
  schedule: { start: null, end: null },
  conditions: { minSubtotal: 0, minQuantity: 0, firstOrderOnly: false, countries: [] },
  combine: { discounts: true, shipping: true },
};

/** The starting values for a new offer of a type; `overrides` is what a template sets. */
export function blankInput(type: OfferType, overrides: OfferInput = {}): OfferInput {
  const base: OfferInput = { id: newOfferId(), type, title: "", ...COMMON };
  switch (type) {
    case "quantity":
      return {
        ...base,
        productIds: [],
        collectionIds: [],
        tiers: [{ quantity: 2, kind: "percent", value: 10, label: "", badge: "", badgeColor: "" }],
        badge: "Most popular",
        badgeQuantity: 0,
        badgeColor: "",
        ...overrides,
      };
    case "bundle":
      return { ...base, items: [], anchorProductId: "", kind: "percent", value: 15, ...overrides };
    case "bogo":
      return {
        ...base,
        buyProductIds: [],
        buyCollectionIds: [],
        buyQuantity: 1,
        getProductIds: [],
        getQuantity: 1,
        reward: { kind: "free", value: 0 },
        limit: 0,
        deals: [],
        ...overrides,
      };
    case "mix_match":
      return { ...base, productIds: [], choose: 3, kind: "percent", value: 15, ...overrides };
    case "fbt":
      return { ...base, mainProductId: "", productIds: [], layout: "classic", columns: 0, showOnSuggested: true, kind: "percent", value: 10, ...overrides };
    case "gift":
      return { ...base, giftProductId: "", quantity: 1, trigger: { kind: "quantity", value: 1 }, showOn: { kind: "all", collectionIds: [], productIds: [] }, tiers: [], ...overrides };
    case "checkbox_upsell":
      return {
        ...base,
        hostProductIds: [],
        productId: "",
        reward: { kind: "percent", value: 20 },
        label: "Add this to your order",
        ...overrides,
      };
  }
}

/** A saved offer back as form input. */
export function inputFromOffer(offer: Offer): OfferInput {
  return JSON.parse(JSON.stringify(offer)) as OfferInput;
}

/** The usable offer, or what to fix in words a merchant can act on. */
export function checkInput(input: OfferInput): { offer: Offer } | { problems: string[] } {
  const offer = cleanOffer(input);
  const problems = offerProblems(input);
  if (problems.length === 0 && offer) return { offer };
  return { problems: problems.length > 0 ? problems : ["Check the offer's numbers."] };
}

/** Product ids a form's input names, so the page can look their names and pictures up. */
export function productIdsOfInput(input: OfferInput): string[] {
  const offer = cleanOffer({ ...input, title: input.title || "x" });
  return offer ? productIdsOfOffer(offer) : [];
}

/** The string at a path of an input, for fields that edit one value. */
export const asText = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value) : "");

export const asList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);

export const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
