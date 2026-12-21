import { useState } from "react";
import type { ReactNode } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { useCurrencySign } from "../currency-context";
import { SCheckbox, SSelect } from "../ui/controls";
import { ProductCard } from "../wizard/ProductCard";
import { asText, pickedFromPicker } from "../../lib/offer-form";
import type {
  OfferInput,
  PickedProduct,
  PickerProduct,
} from "../../lib/offer-form";

/** What every step of the form can read and change. */
export interface FormApi {
  input: OfferInput;
  products: Record<string, PickedProduct>;
  /** Merges values into the offer. */
  set: (patch: OfferInput) => void;
  /** Remembers products' names and pictures so cards and previews can show them. */
  remember: (picked: PickedProduct[]) => void;
}

const titleOf = (api: FormApi, id: string) =>
  api.products[id]?.title ?? "A product";

interface ProductsFieldProps {
  api: FormApi;
  heading: string;
  help?: string;
  ids: string[];
  onIds: (ids: string[]) => void;
  /** One product only, or several (up to `max`). */
  multiple?: boolean;
  max?: number;
  /** Controls beside each product, such as a quantity field. */
  extra?: (id: string) => ReactNode;
  note?: (id: string) => string | undefined;
  /** Products that cannot be chosen here (they are chosen elsewhere in the form). */
  disabled?: boolean;
  disabledText?: string;
}

/** Shows up to three cards; with more, the list scrolls and the next one fades in at the foot. */
function ScrollList({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const [atEnd, setAtEnd] = useState(false);
  if (count <= 3) return <>{children}</>;
  return (
    <div
      className="bx-plist"
      data-end={atEnd || undefined}
      onScroll={(event) => {
        const list = event.currentTarget;
        setAtEnd(list.scrollTop + list.clientHeight >= list.scrollHeight - 2);
      }}
    >
      <div className="bx-plist-inner">{children}</div>
    </div>
  );
}

/** A chosen set of products as cards with pictures, and the button that opens Shopify's product picker. */
export function ProductsField({
  api,
  heading,
  help,
  ids,
  onIds,
  multiple = true,
  max = 100,
  extra,
  note,
  disabled,
  disabledText,
}: ProductsFieldProps) {
  const shopify = useAppBridge();

  const choose = async () => {
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: multiple ? max : false,
      action: "select",
      filter: { variants: false },
      selectionIds: ids.map((id) => ({ id })),
    })) as PickerProduct[] | undefined;
    if (!selection) return;
    const picked = selection.slice(0, max).map(pickedFromPicker);
    api.remember(picked);
    onIds(picked.map((item) => item.id));
  };

  return (
    <s-stack gap="small-200">
      <s-text type="strong">
        {heading}
        {multiple ? ` (${ids.length})` : ""}
      </s-text>
      {help && <s-text color="subdued">{help}</s-text>}
      <ScrollList count={ids.length}>
        {ids.map((id) => (
          <ProductCard
            key={id}
            title={titleOf(api, id)}
            image={api.products[id]?.image}
            note={note?.(id)}
          >
            {extra?.(id)}
            {multiple && (
              <s-button
                variant="tertiary"
                accessibilityLabel={`Remove ${titleOf(api, id)}`}
                onClick={() => onIds(ids.filter((item) => item !== id))}
              >
                Remove
              </s-button>
            )}
          </ProductCard>
        ))}
      </ScrollList>
      <s-stack direction="inline" gap="base" alignItems="center">
        <s-button disabled={disabled} onClick={choose}>
          {ids.length > 0
            ? multiple
              ? "Change products"
              : "Change product"
            : multiple
              ? "Add products"
              : "Choose product"}
        </s-button>
        {disabled && disabledText && (
          <s-text color="subdued">{disabledText}</s-text>
        )}
      </s-stack>
    </s-stack>
  );
}

interface CollectionsFieldProps {
  api: FormApi;
  ids: string[];
  onIds: (ids: string[]) => void;
  /** The most collections that can be chosen. */
  max?: number;
  heading?: string;
  help?: string;
}

/** Chosen collections as cards, and the button that opens Shopify's collection picker. */
export function CollectionsField({
  api,
  ids,
  onIds,
  max = 100,
  heading = "Collections",
  help,
}: CollectionsFieldProps) {
  const shopify = useAppBridge();

  const choose = async () => {
    const selection = (await shopify.resourcePicker({
      type: "collection",
      multiple: max,
      action: "select",
      selectionIds: ids.map((id) => ({ id })),
    })) as
      | { id: string; title: string; image?: { originalSrc?: string } | null }[]
      | undefined;
    if (!selection) return;
    api.remember(
      selection.map((item) => ({
        id: item.id,
        title: item.title,
        image: item.image?.originalSrc ?? "",
      })),
    );
    onIds(selection.map((item) => item.id));
  };

  return (
    <s-stack gap="small-200">
      <s-text type="strong">
        {heading} ({ids.length})
      </s-text>
      {help && <s-text color="subdued">{help}</s-text>}
      <ScrollList count={ids.length}>
        {ids.map((id) => (
          <ProductCard
            key={id}
            title={api.products[id]?.title ?? "A collection"}
            image={api.products[id]?.image}
          >
            <s-button
              variant="tertiary"
              accessibilityLabel={`Remove ${api.products[id]?.title ?? "collection"}`}
              onClick={() => onIds(ids.filter((item) => item !== id))}
            >
              Remove
            </s-button>
          </ProductCard>
        ))}
      </ScrollList>
      <s-stack direction="inline">
        <s-button onClick={choose}>
          {ids.length > 0 ? "Change collections" : "Choose collections"}
        </s-button>
      </s-stack>
    </s-stack>
  );
}

const KIND_LABEL: Record<string, string> = {
  percent: "Percentage off",
  fixed_price: "Fixed price",
  none: "No discount (shown only)",
  free: "Free",
};

interface DiscountFieldsProps {
  kind: string;
  value: unknown;
  /** The kinds to offer, in order. */
  kinds: string[];
  /** What a group is called in the labels: "bundle", "group", "set", "item". */
  unit: string;
  onKind: (kind: string) => void;
  onValue: (value: string) => void;
}

/** Hands the store's currency sign to a label built in a plain function, where a hook cannot be called. */
export function WithSign({ children }: { children: (sign: string) => ReactNode }) {
  return <>{children(useCurrencySign())}</>;
}

/** A discount type and its number, with the number's label following the type. */
export function DiscountFields({
  kind,
  value,
  kinds,
  unit,
  onKind,
  onValue,
}: DiscountFieldsProps) {
  const label = (item: string) =>
    item === "amount"
      ? `Amount off each ${unit}`
      : item === "fixed_price"
        ? `Fixed price for each ${unit}`
        : (KIND_LABEL[item] ?? item);
  // Amounts are typed in the store's currency, so the label carries its sign.
  const sign = useCurrencySign();
  const valueLabel =
    kind === "percent" ? "Percent" : kind === "amount" ? `Amount off (${sign})` : `Price (${sign})`;
  const hasValue = kind !== "none" && kind !== "free";
  return (
    <s-grid gridTemplateColumns={hasValue ? "1fr 1fr" : "1fr"} gap="base">
      <SSelect
        block
        title="Discount type"
        label="Discount type"
        value={kind}
        onChange={onKind}
        options={kinds.map((item) => ({ value: item, label: label(item) }))}
      />
      {hasValue && (
        <s-number-field
          label={valueLabel}
          min={0}
          value={asText(value)}
          onInput={(event) => onValue(event.currentTarget.value)}
        />
      )}
    </s-grid>
  );
}

/** The offer's name, shown to shoppers above the offer. */
export function NameField({ api }: { api: FormApi }) {
  return (
    <s-text-field
      label="Offer name"
      details="Shown to shoppers above the offer on the product page."
      value={asText(api.input.title)}
      maxLength={60}
      onInput={(event) => api.set({ title: event.currentTarget.value })}
    />
  );
}

/** "Offer is on" plus where to find the block to add. */
export function OnSwitch({ api, block }: { api: FormApi; block: string }) {
  return (
    <s-stack gap="small-200">
      <SCheckbox
        checked={api.input.enabled !== false}
        onChange={(next) => api.set({ enabled: next })}
      >
        Offer is on
      </SCheckbox>
      <s-text color="subdued">{block}</s-text>
      <SCheckbox checked={api.input.hideTitle !== true} onChange={(next) => api.set({ hideTitle: !next })}>
        Show the offer name on the product page
      </SCheckbox>
      <s-text color="subdued">Untick to hide the name, such as &quot;Buy more, save more&quot;, above the options. It stays in your list here.</s-text>
    </s-stack>
  );
}
