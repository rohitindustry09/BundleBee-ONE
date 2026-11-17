import type { OfferType } from "./offers";

/** The icons a merchant can give an offer (drawn in app/components/ui/icons.tsx). The first is the default for the type. */
export const OFFER_ICONS = ["percent", "trending-up", "package", "plus-circle", "grid", "link", "gift", "check-square", "layers", "tag", "zap", "star", "heart", "truck", "sparkles", "bag", "clock"] as const;
export type OfferIcon = (typeof OFFER_ICONS)[number];

/** What each type of offer shows unless the merchant chose another icon. */
export const DEFAULT_ICON: Record<OfferType, OfferIcon> = {
  quantity: "trending-up",
  bundle: "package",
  bogo: "plus-circle",
  mix_match: "grid",
  fbt: "link",
  gift: "gift",
  checkbox_upsell: "check-square",
};

/** A usable icon name, or "" for "use the default". */
export function cleanIcon(value: unknown): OfferIcon | "" {
  return OFFER_ICONS.find((icon) => icon === value) ?? "";
}

export const iconOf = (offer: { type: OfferType; icon?: string }): OfferIcon => cleanIcon(offer.icon) || DEFAULT_ICON[offer.type];
