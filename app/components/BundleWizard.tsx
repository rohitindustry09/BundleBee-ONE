import { useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { BundleOfferPreview } from "./OfferPreview";
import { OfferWizard } from "./wizard/OfferWizard";
import { ProductCard } from "./wizard/ProductCard";
import { checkBundleGroup, pickedFromPicker } from "../lib/bundle-group-draft";
import type { BundleGroupDraft, PickerProduct } from "../lib/bundle-group-draft";
import { LIMITS } from "../lib/offers";
import type { DiscountKind } from "../lib/offers";

interface BundleWizardProps {
  initial: BundleGroupDraft;
  isNew: boolean;
  saving: boolean;
  /** Problems the server found when saving, shown with the ones found here. */
  serverProblems: string[];
  onSave: (draft: BundleGroupDraft) => void;
}

/** A bundle, step by step: the product page it shows on and what it's sold with, then the discount. */
export function BundleWizard({ initial, isNew, saving, serverProblems, onSave }: BundleWizardProps) {
  const shopify = useAppBridge();
  const [draft, setDraft] = useState<BundleGroupDraft>(initial);
  const [shownProblems, setShownProblems] = useState<string[]>([]);

  const change = (next: Partial<BundleGroupDraft>) => setDraft((current) => ({ ...current, ...next }));

  const chooseMain = async () => {
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: false,
      action: "select",
      filter: { variants: false },
      selectionIds: draft.main ? [{ id: draft.main.id }] : [],
    })) as PickerProduct[] | undefined;
    const picked = selection?.[0];
    if (!picked) return;
    const main = pickedFromPicker(picked);
    // The main product can't also be a partner.
    change({ main, partners: draft.partners.filter((partner) => partner.id !== main.id) });
  };

  const choosePartners = async () => {
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: true,
      action: "select",
      filter: { variants: false },
      selectionIds: draft.partners.map((partner) => ({ id: partner.id })),
    })) as PickerProduct[] | undefined;
    if (!selection) return;
    const kept = new Map(draft.partners.map((partner) => [partner.id, partner.quantity]));
    change({
      partners: selection
        .filter((product) => product.id !== draft.main?.id)
        .slice(0, LIMITS.bundleItems - 1)
        .map((product) => ({ ...pickedFromPicker(product), quantity: kept.get(product.id) ?? "1" })),
    });
  };

  const setPartnerQuantity = (index: number, quantity: string) =>
    change({ partners: draft.partners.map((partner, at) => (at === index ? { ...partner, quantity } : partner)) });

  const submit = (next: BundleGroupDraft) => {
    const result = checkBundleGroup(next);
    setShownProblems(result.problems);
    if (result.problems.length === 0) onSave(next);
  };

  const problems = [...shownProblems, ...serverProblems.filter((text) => !shownProblems.includes(text))];

  const productsStep = (
    <s-stack gap="base">
      <s-text-field
        label="Offer name"
        details="Shown to shoppers as the bundle's title on the product page."
        value={draft.title}
        maxLength={LIMITS.title}
        onInput={(event) => change({ title: event.currentTarget.value })}
      />

      <s-stack gap="small-200">
        <s-text type="strong">Main product</s-text>
        <s-text color="subdued">The bundle shows on this product&apos;s page.</s-text>
      </s-stack>
      {draft.main && <ProductCard title={draft.main.title} image={draft.main.image} note="Main product" />}
      <s-stack direction="inline">
        <s-button onClick={chooseMain}>{draft.main ? "Change product" : "Choose product"}</s-button>
      </s-stack>

      <s-divider />

      <s-stack gap="small-200">
        <s-text type="strong">Bundled with ({draft.partners.length})</s-text>
        <s-text color="subdued">Shoppers get the discount when they add these with the main product.</s-text>
      </s-stack>
      {draft.partners.map((partner, index) => (
        <ProductCard key={partner.id} title={partner.title} image={partner.image}>
          <div style={{ width: 96 }}>
            <s-number-field
              label="Quantity"
              labelAccessibilityVisibility="exclusive"
              min={1}
              max={LIMITS.itemQuantity}
              step={1}
              value={partner.quantity}
              onInput={(event) => setPartnerQuantity(index, event.currentTarget.value)}
            />
          </div>
          <s-button
            variant="tertiary"
            accessibilityLabel={`Remove ${partner.title}`}
            onClick={() => change({ partners: draft.partners.filter((item) => item.id !== partner.id) })}
          >
            Remove
          </s-button>
        </ProductCard>
      ))}
      <s-stack direction="inline" gap="base" alignItems="center">
        <s-button disabled={!draft.main} onClick={choosePartners}>
          {draft.partners.length > 0 ? "Change products" : "Add products"}
        </s-button>
        {!draft.main && <s-text color="subdued">Choose the main product first.</s-text>}
      </s-stack>
    </s-stack>
  );

  const discountStep = (
    <s-stack gap="base">
      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        <s-select
          label="Discount type"
          value={draft.kind}
          onChange={(event) => change({ kind: (event.currentTarget.value === "amount" ? "amount" : "percent") as DiscountKind })}
        >
          <s-option value="percent">Percentage off the bundle</s-option>
          <s-option value="amount">Amount off each bundle</s-option>
        </s-select>
        <s-number-field
          label={draft.kind === "percent" ? "Percent" : "Amount"}
          min={0}
          value={draft.value}
          onInput={(event) => change({ value: event.currentTarget.value })}
        />
      </s-grid>
      <s-checkbox label="Offer is on" checked={draft.enabled} onChange={(event) => change({ enabled: event.currentTarget.checked })} />
      <s-text color="subdued">
        Add the Bundle offer block once in your theme to show this on the main product&apos;s page (see Help).
      </s-text>
    </s-stack>
  );

  return (
    <OfferWizard
      key={draft.id}
      heading={isNew ? "Create offer: Bundle" : draft.title || "Edit offer"}
      subtitle="Sell a group of products together at a special price."
      backHref="/app/offers"
      steps={[
        { key: "products", label: "Products", content: productsStep },
        { key: "discount", label: "Discount", content: discountStep },
      ]}
      preview={(device) => (
        <BundleOfferPreview title={draft.title} main={draft.main} partners={draft.partners} kind={draft.kind} value={draft.value} device={device} />
      )}
      saving={saving}
      problems={problems}
      onSaveDraft={() => submit({ ...draft, enabled: false })}
      onSave={() => submit(draft)}
    />
  );
}
