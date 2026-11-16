import { useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { BundleOfferPreview } from "./OfferPreview";
import { checkBundleGroup, pickedFromPicker } from "../lib/bundle-group-draft";
import type { BundleGroupDraft, PickedProduct, PickerProduct } from "../lib/bundle-group-draft";
import { LIMITS } from "../lib/offers";
import type { DiscountKind } from "../lib/offers";

interface BundleGroupEditorProps {
  initial: BundleGroupDraft;
  isNew: boolean;
  saving: boolean;
  /** Problems the server found when saving, shown with the ones found here. */
  serverProblems: string[];
  onSave: (draft: BundleGroupDraft) => void;
}

/** A product's picture in the editor, round like on the storefront; a plain grey disc when it has none. */
function ProductImage({ src }: { src?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        flex: "none",
        width: 48,
        height: 48,
        borderRadius: "50%",
        overflow: "hidden",
        background: "#e3e5e7",
        display: "block",
      }}
    >
      {src && <img src={src} alt="" width={48} height={48} style={{ width: 48, height: 48, objectFit: "cover" }} />}
    </span>
  );
}

/**
 * The form for one bundle group: pick the product whose page shows the bundle, then the products
 * it's sold with, then the discount. This is the "complete the bundle" picture on the product page.
 */
export function BundleGroupEditor({ initial, isNew, saving, serverProblems, onSave }: BundleGroupEditorProps) {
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
    const main: PickedProduct = pickedFromPicker(picked);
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

  const save = () => {
    const result = checkBundleGroup(draft);
    setShownProblems(result.problems);
    if (result.problems.length === 0) onSave(draft);
  };

  const problems = [...shownProblems, ...serverProblems.filter((text) => !shownProblems.includes(text))];

  return (
    <s-page heading={isNew ? "New bundle group" : draft.title || "Edit bundle group"}>
      <s-button slot="primary-action" variant="primary" loading={saving} onClick={save}>
        Save
      </s-button>
      <s-button slot="secondary-actions" href="/app/bundles">
        Back to bundle groups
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

      <s-section heading="1. The product page this shows on">
        <s-stack gap="base">
          <s-paragraph>
            Choose the product. The bundle picker shows on that product&apos;s page, in the theme app block.
          </s-paragraph>
          {draft.main && (
            <s-box padding="small-200" borderWidth="base" borderRadius="base">
              <s-stack direction="inline" gap="base" alignItems="center">
                <ProductImage src={draft.main.image} />
                <s-text type="strong">{draft.main.title}</s-text>
              </s-stack>
            </s-box>
          )}
          <s-stack direction="inline">
            <s-button onClick={chooseMain}>{draft.main ? "Change product" : "Choose product"}</s-button>
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading="2. Bundle it with">
        <s-stack gap="base">
          <s-paragraph>
            The products shoppers get the discount on when they add this bundle. Shown on the main product&apos;s page.
          </s-paragraph>
          {draft.partners.length > 0 && (
            <s-stack gap="base">
              {draft.partners.map((partner, index) => (
                <s-box key={partner.id} padding="small-200" borderWidth="base" borderRadius="base">
                  <s-grid gridTemplateColumns="auto 2fr 1fr" gap="base" alignItems="center">
                    <ProductImage src={partner.image} />
                    <s-text type="strong">{partner.title}</s-text>
                    <s-number-field
                      label="Quantity"
                      min={1}
                      max={LIMITS.itemQuantity}
                      step={1}
                      value={partner.quantity}
                      onInput={(event) => setPartnerQuantity(index, event.currentTarget.value)}
                    />
                  </s-grid>
                </s-box>
              ))}
            </s-stack>
          )}
          <s-stack direction="inline">
            <s-button disabled={!draft.main} onClick={choosePartners}>
              {draft.partners.length > 0 ? "Change products" : "Choose products"}
            </s-button>
          </s-stack>
          {!draft.main && <s-text color="subdued">Choose the main product first.</s-text>}
        </s-stack>
      </s-section>

      <s-section heading="3. The bundle, and its discount">
        <s-stack gap="base">
          <s-text-field
            label="Name"
            details="For your own reference in the offers list."
            value={draft.title}
            maxLength={LIMITS.title}
            onInput={(event) => change({ title: event.currentTarget.value })}
          />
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
          <s-checkbox label="Bundle is on" checked={draft.enabled} onChange={(event) => change({ enabled: event.currentTarget.checked })} />
        </s-stack>
      </s-section>

      <s-section heading="Preview">
        <BundleOfferPreview title={draft.title} main={draft.main} partners={draft.partners} kind={draft.kind} value={draft.value} />
      </s-section>
    </s-page>
  );
}
