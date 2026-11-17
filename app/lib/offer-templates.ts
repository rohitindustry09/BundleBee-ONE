import type { OfferInput } from "./offer-form";
import type { OfferType } from "./offers";

export interface OfferTemplate {
  id: string;
  type: OfferType;
  name: string;
  description: string;
  /** Values a new offer of this type starts with. */
  input: OfferInput;
  /** Templates that are shown but cannot be started yet. */
  available: boolean;
  /** Shown first; the rest are behind "Show more templates" so the page is not overwhelming. */
  featured: boolean;
}

export const TYPE_LABEL: Record<OfferType, string> = {
  quantity: "Quantity breaks",
  bundle: "Fixed bundle",
  bogo: "Buy X get Y",
  mix_match: "Mix and match",
  fbt: "Frequently bought together",
  gift: "Free gift",
  checkbox_upsell: "Checkbox upsell",
};

const tier = (quantity: number, kind: string, value: number) => ({ quantity, kind, value, label: "" });

/** Ready-made starting points. The input only sets what differs from a blank offer of the type. */
export const TEMPLATES: readonly OfferTemplate[] = [
  {
    id: "volume",
    type: "quantity",
    name: "Volume discount",
    description: "A better price the more a shopper buys: 2+ saves 10%, 4+ saves 20%.",
    input: { tiers: [tier(2, "percent", 10), tier(4, "percent", 20)] },
    available: true,
    featured: true,
  },
  {
    id: "bogo1",
    type: "bogo",
    name: "Buy 1, get 1 free",
    description: "Every second item is free.",
    input: { title: "Buy 1, get 1 free", buyQuantity: 1, getQuantity: 1, reward: { kind: "free", value: 0 } },
    available: true,
    featured: true,
  },
  {
    id: "bogo23",
    type: "bogo",
    name: "Buy 2, get 3 free",
    description: "Five for the price of two.",
    input: { title: "Buy 2, get 3 free", buyQuantity: 2, getQuantity: 3, reward: { kind: "free", value: 0 } },
    available: true,
    featured: false,
  },
  {
    id: "bogo-half",
    type: "bogo",
    name: "Buy 1, get 1 half off",
    description: "The second item is 50% off.",
    input: { title: "Buy 1, get 1 half off", buyQuantity: 1, getQuantity: 1, reward: { kind: "percent", value: 50 } },
    available: true,
    featured: false,
  },
  {
    id: "fixed-price-tiers",
    type: "quantity",
    name: "Multi-buy price",
    description: "A set price for a group: 3 for a fixed amount.",
    input: { tiers: [tier(3, "fixed_price", 50)] },
    available: true,
    featured: false,
  },
  {
    id: "complete",
    type: "bundle",
    name: "Complete the bundle",
    description: "One main product, plus the products it's sold with, at one bundle price.",
    input: { title: "Complete the bundle", kind: "percent", value: 15 },
    available: true,
    featured: true,
  },
  {
    id: "mix-3",
    type: "mix_match",
    name: "Mix any 3",
    description: "Shoppers choose any 3 from a set and save.",
    input: { title: "Mix any 3 and save", choose: 3, kind: "percent", value: 15 },
    available: true,
    featured: false,
  },
  {
    id: "fbt",
    type: "fbt",
    name: "Frequently bought together",
    description: "Suggest products with the one on the page, with a discount when all are bought.",
    input: { title: "Frequently bought together", kind: "percent", value: 10 },
    available: true,
    featured: true,
  },
  {
    id: "gift-any",
    type: "gift",
    name: "Free gift with any order",
    description: "A free product for every shopper who buys something. Nothing else to set up.",
    input: { title: "Free gift", trigger: { kind: "quantity", value: 1 } },
    available: true,
    featured: true,
  },
  {
    id: "free-gift",
    type: "gift",
    name: "Free gift over an amount",
    description: "A free product is added when the cart reaches an amount.",
    input: { title: "Free gift", trigger: { kind: "subtotal", value: 75 } },
    available: true,
    featured: false,
  },
  {
    id: "checkbox",
    type: "checkbox_upsell",
    name: "Checkbox upsell",
    description: "One tick adds a second product at a special price.",
    input: { title: "Add-on", label: "Add this to your order", reward: { kind: "percent", value: 20 } },
    available: true,
    featured: true,
  },
  {
    id: "build-a-box",
    type: "mix_match",
    name: "Build a box",
    description: "Shoppers fill a box of 6 from a set of products for one fixed price.",
    input: { title: "Build your box", choose: 6, kind: "fixed_price", value: 60 },
    available: true,
    featured: false,
  },
  {
    id: "progressive-gifts",
    type: "gift",
    name: "Progressive gifts",
    description: "Unlock more gifts the more a shopper spends: one over $50, another over $100.",
    input: {
      title: "Free gifts as you spend",
      trigger: { kind: "subtotal", value: 50 },
      tiers: [{ giftProductId: "", quantity: 1, trigger: { kind: "subtotal", value: 100 } }],
    },
    available: true,
    featured: false,
  },
  {
    id: "subscription",
    type: "bundle",
    name: "Subscription box",
    description: "A bundle that renews on a schedule. Needs Shopify's subscription plans, so it is not ready yet.",
    input: {},
    available: false,
    featured: false,
  },
];

export function findTemplate(id: string | null): OfferTemplate | null {
  return TEMPLATES.find((template) => template.id === id && template.available) ?? null;
}
