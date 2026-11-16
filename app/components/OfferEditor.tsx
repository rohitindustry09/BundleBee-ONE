import { useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { QuantityOfferPreview } from "./OfferPreview";
import { checkDraft } from "../lib/offer-draft";
import type { ItemDraft, OfferDraft, PickedProduct, TierDraft } from "../lib/offer-draft";
import { LIMITS } from "../lib/offers";
import type { DiscountKind } from "../lib/offers";

interface OfferEditorProps {
  initial: OfferDraft;
  isNew: boolean;
  saving: boolean;
  /** Problems the server found when saving, shown with the ones found here. */
  serverProblems: string[];
  onSave: (draft: OfferDraft) => void;
}

interface Picked {
  id: string;
  title: string;
}

/** The form for one offer: a quantity break (tiers on a set of products) or a bundle (products bought together). */
export function OfferEditor({ initial, isNew, saving, serverProblems, onSave }: OfferEditorProps) {
  const shopify = useAppBridge();
  const [draft, setDraft] = useState<OfferDraft>(initial);
  const [shownProblems, setShownProblems] = useState<string[]>([]);

  const change = (next: Partial<OfferDraft>) => setDraft((current) => ({ ...current, ...next }));

  const pick = async (selectionIds: string[] = []): Promise<PickedProduct[] | null> => {
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: true,
      action: "select",
      filter: { variants: false },
      selectionIds: selectionIds.map((id) => ({ id })),
    })) as Picked[] | undefined;
    if (!selection) return null;
    return selection.map((product) => ({ id: product.id, title: product.title }));
  };

  const chooseProducts = async () => {
    const chosen = await pick(draft.products.map((product) => product.id));
    if (chosen) change({ products: chosen.slice(0, LIMITS.productsPerOffer) });
  };

  const chooseBundleItems = async () => {
    const chosen = await pick(draft.items.map((item) => item.id));
    if (!chosen) return;
    // Products that stay keep their quantity.
    const kept = new Map(draft.items.map((item) => [item.id, item.quantity]));
    change({
      items: chosen.slice(0, LIMITS.bundleItems).map((product) => ({ ...product, quantity: kept.get(product.id) ?? "1" })),
    });
  };

  const setTier = (index: number, next: Partial<TierDraft>) =>
    change({ tiers: draft.tiers.map((tier, at) => (at === index ? { ...tier, ...next } : tier)) });
  const setItem = (index: number, next: Partial<ItemDraft>) =>
    change({ items: draft.items.map((item, at) => (at === index ? { ...item, ...next } : item)) });

  const save = () => {
    const result = checkDraft(draft);
    setShownProblems(result.problems);
    if (result.problems.length === 0) onSave(draft);
  };

  const problems = [...shownProblems, ...serverProblems.filter((text) => !shownProblems.includes(text))];
  const unit = draft.kind === "percent" ? "%" : "amount";

  return (
    <s-page heading={isNew ? "New offer" : draft.title || "Edit offer"}>
      <s-button slot="primary-action" variant="primary" loading={saving} onClick={save}>
        Save
      </s-button>
      <s-button slot="secondary-actions" href="/app/offers">
        Back to offers
      </s-button>

      {problems.length > 0 && (
        <s-banner tone="critical" heading="Fix these before saving">
          <s-unordered-list>
            {problems.map((problem) => (
              <s-list-item key={problem}>{problem}</s-list-item>
            ))}
          </s-unordered-list>
        </s-banner>
      )}

      <s-section heading="The offer">
        <s-stack gap="base">
          <s-text-field
            label="Name"
            details="Shoppers see this above the offer on the product page."
            value={draft.title}
            maxLength={LIMITS.title}
            onInput={(event) => change({ title: event.currentTarget.value })}
          />
          <s-select
            label="Type"
            value={draft.type}
            disabled={!isNew}
            details={isNew ? undefined : "The type can't change once the offer is saved."}
            onChange={(event) => change({ type: event.currentTarget.value === "bundle" ? "bundle" : "quantity" })}
          >
            <s-option value="quantity">Quantity break: buy more, pay less each</s-option>
            <s-option value="bundle">Bundle: products bought together</s-option>
          </s-select>
          <s-checkbox
            label="Offer is on"
            checked={draft.enabled}
            onChange={(event) => change({ enabled: event.currentTarget.checked })}
          />
        </s-stack>
      </s-section>

      {draft.type === "quantity" ? (
        <>
          <s-section heading="Products">
            <s-stack gap="base">
              <s-paragraph>
                The quantity counts across all of these products together. Choose the products this offer is for.
              </s-paragraph>
              {draft.products.length > 0 && (
                <s-stack gap="small-200">
                  {draft.products.map((product) => (
                    <s-text key={product.id}>{product.title}</s-text>
                  ))}
                </s-stack>
              )}
              <s-stack direction="inline">
                <s-button onClick={chooseProducts}>{draft.products.length > 0 ? "Change products" : "Choose products"}</s-button>
              </s-stack>
            </s-stack>
          </s-section>

          <s-section heading="Tiers">
            <s-stack gap="base">
              <s-paragraph>The bigger the quantity, the better the price. A shopper gets the highest tier they reach.</s-paragraph>
              {draft.tiers.map((tier, index) => (
                <s-grid key={index} gridTemplateColumns="1fr 1fr 1fr auto" gap="base" alignItems="end">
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
                    tone="critical"
                    disabled={draft.tiers.length <= 1}
                    onClick={() => change({ tiers: draft.tiers.filter((_, at) => at !== index) })}
                  >
                    Remove
                  </s-button>
                </s-grid>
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
          </s-section>

          <s-section heading="Product page options">
            <s-stack gap="base">
              <s-paragraph>
                Shown by the Quantity offer block on these products&apos; pages. Add the block once in the theme
                editor (see the setup guide).
              </s-paragraph>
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
            </s-stack>
          </s-section>

          <s-section heading="Preview">
            <QuantityOfferPreview tiers={draft.tiers} badge={draft.badge} />
          </s-section>
        </>
      ) : (
        <>
          <s-section heading="Products in the bundle">
            <s-stack gap="base">
              <s-paragraph>Choose two or more products. The offer applies when a shopper has all of them in the cart.</s-paragraph>
              {draft.items.map((item, index) => (
                <s-grid key={item.id} gridTemplateColumns="2fr 1fr auto" gap="base" alignItems="end">
                  <s-text>{item.title}</s-text>
                  <s-number-field
                    label="How many"
                    min={1}
                    max={LIMITS.itemQuantity}
                    step={1}
                    value={item.quantity}
                    onInput={(event) => setItem(index, { quantity: event.currentTarget.value })}
                  />
                  <s-button tone="critical" onClick={() => change({ items: draft.items.filter((_, at) => at !== index) })}>
                    Remove
                  </s-button>
                </s-grid>
              ))}
              <s-stack direction="inline">
                <s-button onClick={chooseBundleItems}>{draft.items.length > 0 ? "Change products" : "Choose products"}</s-button>
              </s-stack>
            </s-stack>
          </s-section>

          <s-section heading="Discount">
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-select
                label="Type"
                value={draft.kind}
                onChange={(event) => change({ kind: (event.currentTarget.value === "amount" ? "amount" : "percent") as DiscountKind })}
              >
                <s-option value="percent">Percentage off the bundle</s-option>
                <s-option value="amount">Amount off each bundle</s-option>
              </s-select>
              <s-number-field
                label={unit === "%" ? "Percent" : "Amount"}
                min={0}
                value={draft.value}
                onInput={(event) => change({ value: event.currentTarget.value })}
              />
            </s-grid>
          </s-section>
        </>
      )}
    </s-page>
  );
}
