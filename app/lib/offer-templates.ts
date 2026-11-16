import type { TierDraft } from "./offer-draft";
import type { DiscountKind } from "./offers";

export interface QuantityTemplate {
  id: string;
  name: string;
  description: string;
  tiers: TierDraft[];
}

/** Ready-made tier ladders for the most common quantity-break shapes. */
export const QUANTITY_TEMPLATES: readonly QuantityTemplate[] = [
  {
    id: "volume",
    name: "Quantity breaks",
    description: "A better price the more a shopper buys: 2+ saves 10%, 4+ saves 20%.",
    tiers: [
      { quantity: "2", kind: "percent", value: "10" },
      { quantity: "4", kind: "percent", value: "20" },
    ],
  },
  {
    id: "bogo1",
    name: "Buy 1, get 1 free",
    description: "Two for the price of one (50% off from quantity 2).",
    tiers: [{ quantity: "2", kind: "percent", value: "50" }],
  },
  {
    id: "bogo23",
    name: "Buy 2, get 3 free",
    description: "Five for the price of two (60% off from quantity 5).",
    tiers: [{ quantity: "5", kind: "percent", value: "60" }],
  },
  {
    id: "blank-quantity",
    name: "Start from scratch",
    description: "Choose your own quantities and discounts.",
    tiers: [{ quantity: "2", kind: "percent", value: "10" }],
  },
];

export interface BundleTemplate {
  id: string;
  name: string;
  description: string;
  kind: DiscountKind;
  value: string;
  available: boolean;
}

/** Bundle starting points. Some mirror Kaching's menu but aren't built yet — shown, not hidden. */
export const BUNDLE_TEMPLATES: readonly BundleTemplate[] = [
  {
    id: "complete",
    name: "Complete the bundle",
    description: "One main product, plus the products it's sold with, at one bundle price.",
    kind: "percent",
    value: "15",
    available: true,
  },
  {
    id: "build-a-box",
    name: "Build a box",
    description: "Let shoppers fill a box from a set of products themselves.",
    kind: "percent",
    value: "15",
    available: false,
  },
  {
    id: "subscription",
    name: "Subscription box",
    description: "A bundle that renews on a schedule.",
    kind: "percent",
    value: "15",
    available: false,
  },
  {
    id: "progressive-gifts",
    name: "Progressive gifts",
    description: "Unlock a free gift the more a shopper adds to their bundle.",
    kind: "percent",
    value: "15",
    available: false,
  },
];

export function findQuantityTemplate(id: string | null): QuantityTemplate | null {
  return QUANTITY_TEMPLATES.find((template) => template.id === id) ?? null;
}

export function findBundleTemplate(id: string | null): BundleTemplate | null {
  return BUNDLE_TEMPLATES.find((template) => template.id === id && template.available) ?? null;
}
