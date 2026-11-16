import { useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { QuantityOfferPreview } from "./OfferPreview";
import { OfferWizard } from "./wizard/OfferWizard";
import { ProductCard } from "./wizard/ProductCard";
import { pickedFromPicker } from "../lib/bundle-group-draft";
import type { PickerProduct } from "../lib/bundle-group-draft";
import { checkDraft } from "../lib/offer-draft";
import type { OfferDraft, TierDraft } from "../lib/offer-draft";
import { LIMITS } from "../lib/offers";

interface QuantityWizardProps {
  initial: OfferDraft;
  isNew: boolean;
  saving: boolean;
  /** Problems the server found when saving, shown with the ones found here. */
  serverProblems: string[];
  onSave: (draft: OfferDraft) => void;
}

/** A quantity break, step by step: which products, the tiers, then how it looks on the product page. */
export function QuantityWizard({ initial, isNew, saving, serverProblems, onSave }: QuantityWizardProps) {
  const shopify = useAppBridge();
  const [draft, setDraft] = useState<OfferDraft>(initial);
  const [shownProblems, setShownProblems] = useState<string[]>([]);

  const change = (next: Partial<OfferDraft>) => setDraft((current) => ({ ...current, ...next }));

  const chooseProducts = async () => {
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: true,
      action: "select",
      filter: { variants: false },
      selectionIds: draft.products.map((product) => ({ id: product.id })),
    })) as PickerProduct[] | undefined;
    if (selection) change({ products: selection.slice(0, LIMITS.productsPerOffer).map(pickedFromPicker) });
  };

  const setTier = (index: number, next: Partial<TierDraft>) =>
    change({ tiers: draft.tiers.map((tier, at) => (at === index ? { ...tier, ...next } : tier)) });

  const submit = (next: OfferDraft) => {
    const result = checkDraft(next);
    setShownProblems(result.problems);
    if (result.problems.length === 0) onSave(next);
  };

  const problems = [...shownProblems, ...serverProblems.filter((text) => !shownProblems.includes(text))];

  const productsStep = (
    <s-stack gap="base">
      <s-text-field
        label="Offer name"
        details="Shown to shoppers above the offer on the product page."
        value={draft.title}
        maxLength={LIMITS.title}
        onInput={(event) => change({ title: event.currentTarget.value })}
      />
      <s-stack gap="small-200">
        <s-text type="strong">Products ({draft.products.length})</s-text>
        <s-text color="subdued">The quantity counts across all of these products together.</s-text>
      </s-stack>
      {draft.products.map((product) => (
        <ProductCard key={product.id} title={product.title} image={product.image}>
          <s-button
            variant="tertiary"
            accessibilityLabel={`Remove ${product.title}`}
            onClick={() => change({ products: draft.products.filter((item) => item.id !== product.id) })}
          >
            Remove
          </s-button>
        </ProductCard>
      ))}
      <s-stack direction="inline">
        <s-button onClick={chooseProducts}>{draft.products.length > 0 ? "Change products" : "Add products"}</s-button>
      </s-stack>
    </s-stack>
  );

  const discountStep = (
    <s-stack gap="base">
      <s-text color="subdued">The bigger the quantity, the better the price. A shopper gets the highest tier they reach.</s-text>
      {draft.tiers.map((tier, index) => (
        <s-box key={index} padding="base" borderWidth="base" borderRadius="base">
          <s-grid gridTemplateColumns="1fr 1fr 1fr auto" gap="base" alignItems="end">
            <s-number-field
              label="Buy at least"
              min={2}
              step={1}
              value={tier.quantity}
              onInput={(event) => setTier(index, { quantity: event.currentTarget.value })}
            />
            <s-select
              label="Discount"
              value={tier.kind}
              onChange={(event) => setTier(index, { kind: event.currentTarget.value === "amount" ? "amount" : "percent" })}
            >
              <s-option value="percent">Percentage off</s-option>
              <s-option value="amount">Amount off each</s-option>
            </s-select>
            <s-number-field
              label={tier.kind === "percent" ? "Percent" : "Amount"}
              min={0}
              value={tier.value}
              onInput={(event) => setTier(index, { value: event.currentTarget.value })}
            />
            <s-button
              variant="tertiary"
              tone="critical"
              disabled={draft.tiers.length <= 1}
              accessibilityLabel={`Remove tier ${index + 1}`}
              onClick={() => change({ tiers: draft.tiers.filter((_, at) => at !== index) })}
            >
              Remove
            </s-button>
          </s-grid>
        </s-box>
      ))}
      <s-stack direction="inline" gap="base" alignItems="center">
        <s-button
          disabled={draft.tiers.length >= LIMITS.tiers}
          onClick={() => change({ tiers: [...draft.tiers, { quantity: String(2 + draft.tiers.length * 2), kind: "percent", value: "10" }] })}
        >
          Add a tier
        </s-button>
        {draft.tiers.length >= LIMITS.tiers && <s-text color="subdued">The most is {LIMITS.tiers} tiers.</s-text>}
      </s-stack>
    </s-stack>
  );

  const designStep = (
    <s-stack gap="base">
      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        <s-text-field
          label="Badge on the best tier"
          details="For example: Most popular. Leave empty for none."
          value={draft.badge}
          maxLength={LIMITS.badge}
          onInput={(event) => change({ badge: event.currentTarget.value })}
        />
        <s-number-field
          label="Countdown (minutes)"
          details="0 for none. Display only: the discount does not actually end."
          min={0}
          max={LIMITS.timerMinutes}
          step={1}
          value={draft.timerMinutes}
          onInput={(event) => change({ timerMinutes: event.currentTarget.value })}
        />
      </s-grid>
      <s-checkbox label="Offer is on" checked={draft.enabled} onChange={(event) => change({ enabled: event.currentTarget.checked })} />
      <s-text color="subdued">
        Add the Quantity offer block once in your theme to show this on the product page (see Help).
      </s-text>
    </s-stack>
  );

  return (
    <OfferWizard
      key={draft.id}
      heading={isNew ? "Create offer: Quantity breaks" : draft.title || "Edit offer"}
      subtitle="Encourage customers to buy more with tiered discounts."
      backHref="/app/offers"
      steps={[
        { key: "products", label: "Products", content: productsStep },
        { key: "discount", label: "Discount", content: discountStep },
        { key: "design", label: "Design", content: designStep },
      ]}
      preview={(device) => <QuantityOfferPreview tiers={draft.tiers} badge={draft.badge} title={draft.title} device={device} />}
      saving={saving}
      problems={problems}
      onSaveDraft={() => submit({ ...draft, enabled: false })}
      onSave={() => submit(draft)}
    />
  );
}
