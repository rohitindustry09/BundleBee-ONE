import { bundlePartners } from "./offer-products";
import { cleanOffer, offerProblems } from "./offers";
import type { BundleOffer, DiscountKind } from "./offers";

/** A product picked for the bundle, with a name to show. */
export interface PickedProduct {
  id: string;
  title: string;
}

export interface PartnerDraft extends PickedProduct {
  /** Typed by the merchant, so text until it is saved. */
  quantity: string;
}

/**
 * A bundle group as it is while the merchant is still setting it up: one main product (whose page
 * shows the bundle) plus the partner products shoppers get it with.
 */
export interface BundleGroupDraft {
  id: string;
  title: string;
  enabled: boolean;
  main: PickedProduct | null;
  partners: PartnerDraft[];
  kind: DiscountKind;
  value: string;
}

export const emptyBundleGroup = (id: string): BundleGroupDraft => ({
  id,
  title: "",
  enabled: true,
  main: null,
  partners: [],
  kind: "percent",
  value: "15",
});

/** The saved bundle as a draft, with the names of its products where they are known. */
export function bundleGroupFromOffer(offer: BundleOffer, titles: Record<string, string>): BundleGroupDraft {
  const named = (id: string): PickedProduct => ({ id, title: titles[id] ?? "A product" });
  return {
    id: offer.id,
    title: offer.title,
    enabled: offer.enabled,
    main: named(offer.anchorProductId),
    partners: bundlePartners(offer).map((item) => ({ ...named(item.productId), quantity: String(item.quantity) })),
    kind: offer.kind,
    value: String(offer.value),
  };
}

/** What the draft would save, as the plain offer data the shared checks and store understand. */
export function bundleGroupToInput(draft: BundleGroupDraft): Record<string, unknown> {
  const items = draft.main
    ? [{ productId: draft.main.id, quantity: 1 }, ...draft.partners.map((partner) => ({ productId: partner.id, quantity: partner.quantity }))]
    : [];
  return {
    id: draft.id,
    type: "bundle",
    title: draft.title,
    enabled: draft.enabled,
    items,
    anchorProductId: draft.main?.id ?? "",
    kind: draft.kind,
    value: draft.value,
  };
}

/** The usable bundle, or what to fix, in words a merchant can act on. */
export function checkBundleGroup(
  draft: BundleGroupDraft,
): { offer: BundleOffer; problems: [] } | { offer: null; problems: string[] } {
  const input = bundleGroupToInput(draft);
  const problems: string[] = [];
  if (!draft.main) problems.push("Choose the product whose page shows this bundle.");
  problems.push(...offerProblems(input).filter((text) => text !== "A bundle needs at least two different products."));
  if (draft.main && draft.partners.length === 0) problems.push("Add at least one product to the bundle.");
  const offer = cleanOffer(input) as BundleOffer | null;
  if (problems.length === 0 && offer) return { offer, problems: [] };
  return { offer: null, problems: problems.length > 0 ? problems : ["Check the bundle's products and discount."] };
}
