import { SCheckbox, SSelect } from "../ui/controls";
import { designStep } from "./design-step";
import { useCurrencySign } from "../currency-context";
import { CollectionsField, DiscountFields, NameField, OnSwitch, ProductsField, WithSign } from "./fields";
import type { FormApi } from "./fields";
import type { WizardStep } from "../wizard/OfferWizard";
import { asList, asRecord, asText } from "../../lib/offer-form";
import { LIMITS } from "../../lib/offers";
import type { OfferType } from "../../lib/offers";

/** Merges values into one nested part of the offer, such as its reward or its schedule. */
const nested = (api: FormApi, key: string, patch: Record<string, unknown>) => api.set({ [key]: { ...asRecord(api.input[key]), ...patch } });

/** What a badge pill looks like with no colour chosen: the dark default of the storefront. */
const BADGE_DEFAULT_COLOUR = "#111827";
const SET_KINDS = ["percent", "amount", "fixed_price", "none"];
const REWARD_KINDS = ["free", "percent", "amount", "fixed_price"];

// ---- the common "Conditions" step: schedule, who and what qualifies, priority, combining ------

export function ConditionsStep({ api }: { api: FormApi }) {
  const sign = useCurrencySign();
  const schedule = asRecord(api.input.schedule);
  const conditions = asRecord(api.input.conditions);
  const combine = asRecord(api.input.combine);
  const countries = asList(conditions.countries).join(", ");

  return (
    <s-stack gap="base">
      <s-stack gap="small-200">
        <s-text type="strong">Schedule</s-text>
        <s-text color="subdued">Leave both empty to run all the time. Dates use your store&apos;s timezone.</s-text>
      </s-stack>
      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        <s-date-field label="Start date" value={asText(schedule.start)} onChange={(event) => nested(api, "schedule", { start: event.currentTarget.value || null })} />
        <s-date-field label="End date" value={asText(schedule.end)} onChange={(event) => nested(api, "schedule", { end: event.currentTarget.value || null })} />
      </s-grid>

      <s-divider />
      <s-stack gap="small-200">
        <s-text type="strong">Cart conditions</s-text>
        <s-text color="subdued">The offer applies only when the cart meets these. Leave empty or 0 for none.</s-text>
      </s-stack>
      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        <s-number-field label={`Minimum cart total (${sign})`} min={0} value={asText(conditions.minSubtotal)} onInput={(event) => nested(api, "conditions", { minSubtotal: event.currentTarget.value })} />
        <s-number-field label="Minimum items in cart" min={0} step={1} value={asText(conditions.minQuantity)} onInput={(event) => nested(api, "conditions", { minQuantity: event.currentTarget.value })} />
      </s-grid>
      <s-checkbox
        label="First order only"
        details="Customers who have ordered before are excluded. Shoppers who are not signed in are allowed."
        checked={conditions.firstOrderOnly === true}
        onChange={(event) => nested(api, "conditions", { firstOrderOnly: event.currentTarget.checked })}
      />
      <s-text-field
        label="Countries"
        details="Two-letter codes separated by commas, such as US, CA. Leave empty for everywhere."
        value={countries}
        onInput={(event) =>
          nested(api, "conditions", {
            countries: event.currentTarget.value
              .split(/[\s,]+/)
              .map((code) => code.trim().toUpperCase())
              .filter(Boolean),
          })
        }
      />

      <s-divider />
      <s-stack gap="small-200">
        <s-text type="strong">Priority and combining</s-text>
        <s-text color="subdued">When several offers want the same items, the lower number goes first.</s-text>
      </s-stack>
      <s-number-field label="Priority" min={1} max={LIMITS.priority} step={1} value={asText(api.input.priority)} onInput={(event) => api.set({ priority: event.currentTarget.value || undefined })} />
      <s-checkbox label="Can combine with other discounts and discount codes" checked={combine.discounts !== false} onChange={(event) => nested(api, "combine", { discounts: event.currentTarget.checked })} />
      <s-checkbox label="Can combine with shipping discounts" checked={combine.shipping !== false} onChange={(event) => nested(api, "combine", { shipping: event.currentTarget.checked })} />
    </s-stack>
  );
}

const conditions = (api: FormApi): WizardStep => ({ key: "conditions", label: "Advanced (optional)", content: <ConditionsStep api={api} /> });

// ---- quantity breaks --------------------------------------------------------------------------

function quantitySteps(api: FormApi): WizardStep[] {
  const tiers = (Array.isArray(api.input.tiers) ? api.input.tiers : []) as Record<string, unknown>[];
  const setTier = (index: number, patch: Record<string, unknown>) => api.set({ tiers: tiers.map((tier, at) => (at === index ? { ...tier, ...patch } : tier)) });

  return [
    {
      key: "products",
      label: "Products",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Products" help="The quantity counts across all of these products together." ids={asList(api.input.productIds)} onIds={(ids) => api.set({ productIds: ids })} />
          <CollectionsField
            api={api}
            heading="Collections"
            help="Every product in a chosen collection gets this offer, including products added to it later. Use products, collections, or both."
            max={LIMITS.collectionsPerOffer}
            ids={asList(api.input.collectionIds)}
            onIds={(ids) => api.set({ collectionIds: ids })}
          />
        </s-stack>
      ),
    },
    {
      key: "discount",
      label: "Discount",
      content: (
        <s-stack gap="base">
          <s-text color="subdued">The bigger the quantity, the better the price. A shopper gets the highest tier they reach.</s-text>
          {tiers.map((tier, index) => (
            <s-box key={index} padding="base" borderWidth="base" borderRadius="base">
              <s-stack gap="base">
                <s-grid gridTemplateColumns="1fr 2fr" gap="base">
                  <s-number-field label="Buy at least" min={2} step={1} value={asText(tier.quantity)} onInput={(event) => setTier(index, { quantity: event.currentTarget.value })} />
                  <s-text-field label="Row label (optional)" details="For example: Duo" value={asText(tier.label)} maxLength={LIMITS.label} onInput={(event) => setTier(index, { label: event.currentTarget.value })} />
                </s-grid>
                <s-grid gridTemplateColumns="2fr 1fr" gap="base">
                  <s-text-field label="Badge on this pack (optional)" details="For example: Best value. Shown on this pack only, next to the main badge." value={asText(tier.badge)} maxLength={LIMITS.badge} onInput={(event) => setTier(index, { badge: event.currentTarget.value })} />
                  <s-color-field label="Badge colour" value={asText(tier.badgeColor) || BADGE_DEFAULT_COLOUR} onChange={(event) => setTier(index, { badgeColor: event.currentTarget.value })} />
                </s-grid>
                {asText(tier.badgeColor) !== "" && (
                  <s-stack direction="inline">
                    <s-button variant="tertiary" onClick={() => setTier(index, { badgeColor: "" })}>
                      Use the default badge colour
                    </s-button>
                  </s-stack>
                )}
                <DiscountFields kind={asText(tier.kind)} value={tier.value} kinds={SET_KINDS} unit="group of this size" onKind={(kind) => setTier(index, { kind, value: kind === "none" ? 0 : tier.value })} onValue={(value) => setTier(index, { value })} />
                <s-stack direction="inline">
                  <s-button variant="tertiary" tone="critical" disabled={tiers.length <= 1} onClick={() => api.set({ tiers: tiers.filter((_, at) => at !== index) })}>
                    Remove tier
                  </s-button>
                </s-stack>
              </s-stack>
            </s-box>
          ))}
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-button disabled={tiers.length >= LIMITS.tiers} onClick={() => api.set({ tiers: [...tiers, { quantity: 2 + tiers.length * 2, kind: "percent", value: 10, label: "", badge: "", badgeColor: "" }] })}>
              Add a tier
            </s-button>
            {tiers.length >= LIMITS.tiers && <s-text color="subdued">The most is {LIMITS.tiers} tiers.</s-text>}
          </s-stack>
        </s-stack>
      ),
    },
    {
      key: "conditions",
      label: "Advanced (optional)",
      content: (
        <s-stack gap="base">
          <s-stack gap="small-200">
            <s-text type="strong">Product page look</s-text>
            <s-text color="subdued">Optional. The defaults work well.</s-text>
          </s-stack>
          <s-text-field label="Badge text" details="For example: Most popular. Leave empty for none. Each pack can also have its own badge under Discount." value={asText(api.input.badge)} maxLength={LIMITS.badge} onInput={(event) => api.set({ badge: event.currentTarget.value })} />
          {asText(api.input.badge) !== "" && (
            <>
              <s-color-field label="Badge colour" value={asText(api.input.badgeColor) || BADGE_DEFAULT_COLOUR} onChange={(event) => api.set({ badgeColor: event.currentTarget.value })} />
              {asText(api.input.badgeColor) !== "" && (
                <s-stack direction="inline">
                  <s-button variant="tertiary" onClick={() => api.set({ badgeColor: "" })}>
                    Use the default badge colour
                  </s-button>
                </s-stack>
              )}
            <SSelect
              block
              title="Pack with the badge"
              label="Pack with the badge"
              details="The badge sits under that pack's name, and that pack is the one chosen when the page opens."
              value={String(Number(api.input.badgeQuantity) || 0)}
              onChange={(value) => api.set({ badgeQuantity: Number(value) })}
              options={[
                { value: "0", label: "The best pack (the last one)" },
                ...tiers.map((tier) => ({
                  value: String(Number(tier.quantity) || 0),
                  label: asText(tier.label) || `${Number(tier.quantity) || 0} pack`,
                })),
              ]}
            />
            </>
          )}
          <s-stack gap="small-200">
            <SCheckbox checked={api.input.hideThemePickers === true} onChange={(next) => api.set({ hideThemePickers: next })}>
              Hide the theme&apos;s own size and quantity pickers
            </SCheckbox>
            <s-text color="subdued">The packs above already let shoppers choose sizes and how many, so the theme&apos;s own pickers just repeat them. Ticking this hides those two on the product page. Most themes are covered; if a picker stays, tell us which theme.</s-text>
          </s-stack>
          <OnSwitch api={api} block="Shown on the product page automatically once BundleBee is turned on in your theme (see Help)." />
          <s-divider />
          <ConditionsStep api={api} />
        </s-stack>
      ),
    },
  ];
}

// ---- fixed bundle -----------------------------------------------------------------------------

function bundleSteps(api: FormApi): WizardStep[] {
  const items = (Array.isArray(api.input.items) ? api.input.items : []) as { productId: string; quantity: unknown }[];
  const main = asText(api.input.anchorProductId);
  const partners = items.filter((item) => item.productId !== main);
  const quantityOf = (id: string) => items.find((item) => item.productId === id)?.quantity ?? 1;
  const write = (mainId: string, partnerIds: string[], quantities: Record<string, unknown> = {}) =>
    api.set({
      anchorProductId: mainId,
      items: [
        ...(mainId ? [{ productId: mainId, quantity: 1 }] : []),
        ...partnerIds.filter((id) => id !== mainId).map((id) => ({ productId: id, quantity: quantities[id] ?? quantityOf(id) })),
      ],
    });
  const ids = partners.map((item) => item.productId);

  return [
    {
      key: "products",
      label: "Products",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Main product" help="The bundle shows on this product's page." multiple={false} ids={main ? [main] : []} onIds={(picked) => write(picked[0] ?? "", ids)} note={() => "Main product"} />
          <s-divider />
          <ProductsField
            api={api}
            heading="Bundled with"
            help="Shoppers get the discount when they add these with the main product."
            max={LIMITS.bundleItems - 1}
            ids={ids}
            onIds={(picked) => write(main, picked)}
            disabled={!main}
            disabledText="Choose the main product first."
            extra={(id) => (
              <div style={{ width: 96 }}>
                <s-number-field label="Quantity" labelAccessibilityVisibility="exclusive" min={1} max={LIMITS.itemQuantity} step={1} value={asText(quantityOf(id))} onInput={(event) => write(main, ids, { [id]: event.currentTarget.value })} />
              </div>
            )}
          />
        </s-stack>
      ),
    },
    {
      key: "discount",
      label: "Discount",
      content: (
        <s-stack gap="base">
          <DiscountFields kind={asText(api.input.kind)} value={api.input.value} kinds={SET_KINDS} unit="bundle" onKind={(kind) => api.set({ kind, value: kind === "none" ? 0 : api.input.value })} onValue={(value) => api.set({ value })} />
          <OnSwitch api={api} block="Shown on the product page automatically once BundleBee is turned on in your theme (see Help)." />
        </s-stack>
      ),
    },
    conditions(api),
  ];
}

// ---- buy X get Y ------------------------------------------------------------------------------

interface DealInput {
  buyQuantity: unknown;
  getQuantity: unknown;
  reward: Record<string, unknown>;
}

/** The offer's options as rows: the first lives on the offer itself, the others in its deals list. */
function dealRows(api: FormApi): DealInput[] {
  const extra = Array.isArray(api.input.deals) ? (api.input.deals as Record<string, unknown>[]) : [];
  return [
    { buyQuantity: api.input.buyQuantity, getQuantity: api.input.getQuantity, reward: asRecord(api.input.reward) },
    ...extra.map((deal) => ({ buyQuantity: deal.buyQuantity, getQuantity: deal.getQuantity, reward: asRecord(deal.reward) })),
  ];
}

/** Writes the rows back: the first becomes the offer's own deal, the rest the list. */
function setDealRows(api: FormApi, rows: DealInput[]) {
  const [first, ...rest] = rows;
  if (!first) return;
  api.set({ buyQuantity: first.buyQuantity, getQuantity: first.getQuantity, reward: first.reward, deals: rest });
}

function DealRow({ index, row, count, canRemove, onChange, onRemove }: { index: number; row: DealInput; count: number; canRemove: boolean; onChange: (patch: Partial<DealInput>) => void; onRemove: () => void }) {
  const kind = asText(row.reward.kind) || "free";
  return (
    <div style={{ padding: 12, border: "1px solid #e5e7eb", borderRadius: 12, display: "grid", gap: 10 }}>
      <s-stack direction="inline" justifyContent="space-between" alignItems="center">
        <s-text type="strong">{count > 1 ? `Option ${index + 1}` : "Deal"}</s-text>
        {canRemove && (
          <s-button variant="tertiary" tone="critical" accessibilityLabel={`Remove option ${index + 1}`} onClick={onRemove}>
            Remove
          </s-button>
        )}
      </s-stack>
      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        <s-number-field label="Buy (X)" min={1} max={LIMITS.itemQuantity} step={1} value={asText(row.buyQuantity)} onInput={(event) => onChange({ buyQuantity: event.currentTarget.value })} />
        <s-number-field label="Get (Y)" min={1} max={LIMITS.itemQuantity} step={1} value={asText(row.getQuantity)} onInput={(event) => onChange({ getQuantity: event.currentTarget.value })} />
      </s-grid>
      <DiscountFields kind={kind} value={row.reward.value} kinds={REWARD_KINDS} unit="reward item" onKind={(next) => onChange({ reward: { ...row.reward, kind: next, value: next === "free" ? 0 : row.reward.value } })} onValue={(value) => onChange({ reward: { ...row.reward, value } })} />
    </div>
  );
}

function bogoSteps(api: FormApi): WizardStep[] {
  const getIds = asList(api.input.getProductIds);
  const different = getIds.length > 0;
  const rows = different ? dealRows(api).slice(0, 1) : dealRows(api);
  const update = (index: number, patch: Partial<DealInput>) => setDealRows(api, dealRows(api).map((row, at) => (at === index ? { ...row, ...patch } : row)));
  return [
    {
      key: "products",
      label: "Products",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Products shoppers buy" ids={asList(api.input.buyProductIds)} onIds={(ids) => api.set({ buyProductIds: ids })} />
          <CollectionsField
            api={api}
            heading="Collections shoppers buy from"
            help="Products in these collections count too, today and as the collection changes."
            max={LIMITS.collectionsPerOffer}
            ids={asList(api.input.buyCollectionIds)}
            onIds={(ids) => api.set({ buyCollectionIds: ids })}
          />
          <SSelect
            block
            title="The reward comes from"
            label="The reward comes from"
            value={different ? "different" : "same"}
            onChange={(value) => api.set({ getProductIds: value === "same" ? [] : getIds })}
            options={[
              { value: "same", label: "The same products (the cheapest are the reward)" },
              { value: "different", label: "A different product" },
            ]}
          />
          {different && <ProductsField api={api} heading="Reward products" ids={getIds} onIds={(ids) => api.set({ getProductIds: ids })} />}
        </s-stack>
      ),
    },
    {
      key: "options",
      label: "Options",
      content: (
        <s-stack gap="base">
          <s-text color="subdued">
            {different ? "Shoppers get the reward products when they buy this many." : "Each option is a choice on the product page, such as buy 1 get 1 free next to buy 2 get 3 free. Add as many as you like."}
          </s-text>
          {rows.map((row, index) => (
            <DealRow
              key={index}
              index={index}
              row={row}
              count={rows.length}
              canRemove={!different && rows.length > 1}
              onChange={(patch) => update(index, patch)}
              onRemove={() => setDealRows(api, dealRows(api).filter((_, at) => at !== index))}
            />
          ))}
          {!different && rows.length <= LIMITS.bogoDeals && (
            <s-stack direction="inline">
              <s-button onClick={() => setDealRows(api, [...dealRows(api), { buyQuantity: String(Math.max(1, Number(rows.at(-1)?.buyQuantity) || 1) + 1), getQuantity: String(Math.max(1, Number(rows.at(-1)?.getQuantity) || 1)), reward: { kind: "free", value: 0 } }])}>Add another option</s-button>
            </s-stack>
          )}
          <s-number-field label="Limit per order" details="The most times each option applies in one order. 0 for no limit." min={0} step={1} value={asText(api.input.limit)} onInput={(event) => api.set({ limit: event.currentTarget.value })} />
          <OnSwitch api={api} block="Shown on the product page automatically once BundleBee is turned on in your theme (see Help)." />
        </s-stack>
      ),
    },
    conditions(api),
  ];
}

// ---- mix and match ----------------------------------------------------------------------------

function mixSteps(api: FormApi): WizardStep[] {
  return [
    {
      key: "products",
      label: "Products",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Products to mix from" help="Shoppers can mix any of these." ids={asList(api.input.productIds)} onIds={(ids) => api.set({ productIds: ids })} />
          <s-number-field label="Items in one group" min={2} max={LIMITS.mixChoose} step={1} value={asText(api.input.choose)} onInput={(event) => api.set({ choose: event.currentTarget.value })} />
        </s-stack>
      ),
    },
    {
      key: "discount",
      label: "Discount",
      content: (
        <s-stack gap="base">
          <DiscountFields kind={asText(api.input.kind)} value={api.input.value} kinds={SET_KINDS} unit="group" onKind={(kind) => api.set({ kind, value: kind === "none" ? 0 : api.input.value })} onValue={(value) => api.set({ value })} />
          <OnSwitch api={api} block="Shown on the product page automatically once BundleBee is turned on in your theme (see Help)." />
        </s-stack>
      ),
    },
    conditions(api),
  ];
}

// ---- frequently bought together ---------------------------------------------------------------

function fbtSteps(api: FormApi): WizardStep[] {
  const main = asText(api.input.mainProductId);
  return [
    {
      key: "products",
      label: "Products",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Main product" help="The suggestions show on this product's page." multiple={false} ids={main ? [main] : []} onIds={(ids) => api.set({ mainProductId: ids[0] ?? "" })} />
          <s-divider />
          <ProductsField api={api} heading="Suggested products" help="Up to five. Out-of-stock products are hidden automatically." max={LIMITS.fbtItems} ids={asList(api.input.productIds)} onIds={(ids) => api.set({ productIds: ids.filter((id) => id !== main) })} disabled={!main} disabledText="Choose the main product first." />
          <s-stack gap="small-200">
            <SCheckbox checked={api.input.showOnSuggested === true} onChange={(next) => api.set({ showOnSuggested: next })}>
              Also show this on the suggested products&apos; pages
            </SCheckbox>
            <s-text color="subdued">When on, a shopper looking at a suggested product sees the same set, with that product as &quot;this item&quot; and the main product suggested.</s-text>
          </s-stack>
        </s-stack>
      ),
    },
    {
      key: "discount",
      label: "Discount",
      content: (
        <s-stack gap="base">
          <s-text color="subdued">The discount applies when the main product and every suggestion are bought together.</s-text>
          <DiscountFields kind={asText(api.input.kind)} value={api.input.value} kinds={SET_KINDS} unit="set" onKind={(kind) => api.set({ kind, value: kind === "none" ? 0 : api.input.value })} onValue={(value) => api.set({ value })} />
          <SSelect
            block
            title="Layout on the product page"
            label="Layout on the product page"
            value={asText(api.input.layout) || "classic"}
            onChange={(value) => api.set({ layout: value })}
            options={[
              { value: "classic", label: "Classic row: pictures joined by plus signs" },
              { value: "stacked", label: "Stacked list" },
              { value: "compact", label: "Compact: one line each" },
              { value: "grid", label: "Grid of cards" },
              { value: "carousel", label: "Carousel" },
            ]}
          />
          {["classic", "grid"].includes(asText(api.input.layout) || "classic") && (
            <SSelect
              block
              title="Columns"
              label="Columns"
              value={String(Number(api.input.columns) || 0)}
              onChange={(value) => api.set({ columns: Number(value) })}
              options={[
                { value: "0", label: (asText(api.input.layout) || "classic") === "classic" ? "Automatic: every product in one row" : "Automatic" },
                ...Array.from({ length: Math.min(5, Math.max(1, asList(api.input.productIds).length)) }, (_, index) => index + 1).map((count) => ({
                  value: String(count),
                  label: count === 1 ? "1 column" : `${count} columns`,
                })),
              ]}
            />
          )}
          <s-text color="subdued">The classic row needs a wide enough column for its products; in a narrower product column it shows the stacked list. Choose columns to put the products in a grid of that many columns instead.</s-text>
          <OnSwitch api={api} block="Shown on the product page automatically once BundleBee is turned on in your theme (see Help)." />
        </s-stack>
      ),
    },
    conditions(api),
  ];
}

/** "Any purchase" is one item in the cart: the same rule the checkout already understands. */
const unlockOf = (trigger: Record<string, unknown>) =>
  trigger.kind === "subtotal" ? "subtotal" : Number(trigger.value) > 1 ? "quantity" : "any";

function setUnlock(api: FormApi, mode: string) {
  if (mode === "any") nested(api, "trigger", { kind: "quantity", value: 1 });
  else if (mode === "quantity") nested(api, "trigger", { kind: "quantity", value: 2 });
  else nested(api, "trigger", { kind: "subtotal", value: 50 });
}

// ---- free gift --------------------------------------------------------------------------------

interface GiftTierInput {
  giftProductId: unknown;
  quantity: unknown;
  trigger: Record<string, unknown>;
}

const tierRows = (api: FormApi): GiftTierInput[] =>
  (Array.isArray(api.input.tiers) ? (api.input.tiers as Record<string, unknown>[]) : []).map((tier) => ({ giftProductId: tier.giftProductId, quantity: tier.quantity, trigger: asRecord(tier.trigger) }));

/** One extra gift: its product, how many, and what the cart must reach for it to be added. */
function GiftTierRow({ api, index, tier, onChange, onRemove }: { api: FormApi; index: number; tier: GiftTierInput; onChange: (patch: Partial<GiftTierInput>) => void; onRemove: () => void }) {
  const sign = useCurrencySign();
  const id = asText(tier.giftProductId);
  const kind = tier.trigger.kind === "quantity" ? "quantity" : "subtotal";
  return (
    <div style={{ padding: 12, border: "1px solid #e4e7ec", borderRadius: 12, display: "grid", gap: 12 }}>
      <s-stack direction="inline" justifyContent="space-between" alignItems="center">
        <s-text type="strong">Gift {index + 2}</s-text>
        <s-button variant="tertiary" tone="critical" accessibilityLabel={`Remove gift ${index + 2}`} onClick={onRemove}>
          Remove
        </s-button>
      </s-stack>
      <ProductsField api={api} heading="Gift product" multiple={false} ids={id ? [id] : []} onIds={(ids) => onChange({ giftProductId: ids[0] ?? "" })} />
      <s-grid gridTemplateColumns="1fr 1fr" gap="base">
        <SSelect
          block
          title="Unlocked when the cart reaches"
          label="Unlocked when the cart reaches"
          value={kind}
          onChange={(value) => onChange({ trigger: { ...tier.trigger, kind: value } })}
          options={[
            { value: "subtotal", label: "An amount" },
            { value: "quantity", label: "A number of items" },
          ]}
        />
        <s-number-field label={kind === "quantity" ? "Items" : `Cart total (${sign})`} min={1} value={asText(tier.trigger.value)} onInput={(event) => onChange({ trigger: { ...tier.trigger, value: event.currentTarget.value } })} />
      </s-grid>
      <s-number-field label="How many are free" min={1} max={LIMITS.giftQuantity} step={1} value={asText(tier.quantity)} onInput={(event) => onChange({ quantity: event.currentTarget.value })} />
    </div>
  );
}

function giftSteps(api: FormApi): WizardStep[] {
  const gift = asText(api.input.giftProductId);
  const trigger = asRecord(api.input.trigger);
  const showOn = asRecord(api.input.showOn);
  const unlock = unlockOf(trigger);
  return [
    {
      key: "gift",
      label: "Gift",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Gift product" multiple={false} ids={gift ? [gift] : []} onIds={(ids) => api.set({ giftProductId: ids[0] ?? "" })} />
          {gift && api.products[gift]?.soldOut && (
            <s-banner tone="warning" heading="This product is out of stock">
              Shoppers will not get this gift until it is back in stock (or its stock tracking is turned off), because an out-of-stock product cannot be added to the cart.
            </s-banner>
          )}
          <s-number-field label="How many are free" min={1} max={LIMITS.giftQuantity} step={1} value={asText(api.input.quantity)} onInput={(event) => api.set({ quantity: event.currentTarget.value })} />
          <SSelect
            block
            title="Shopper gets the gift"
            label="Shopper gets the gift"
            value={unlock}
            onChange={(value) => setUnlock(api, value)}
            options={[
              { value: "any", label: "With any purchase" },
              { value: "subtotal", label: "When the cart reaches an amount" },
              { value: "quantity", label: "When the cart reaches a number of items" },
            ]}
          />
          {unlock !== "any" && (
            <WithSign>
              {(sign) => (
                <s-number-field label={unlock === "quantity" ? "Number of items" : `Cart total (${sign})`} min={unlock === "quantity" ? 2 : 1} value={asText(trigger.value)} onInput={(event) => nested(api, "trigger", { value: event.currentTarget.value })} />
              )}
            </WithSign>
          )}
          <s-stack gap="small-200">
            <s-text type="strong">More gifts</s-text>
            <s-text color="subdued">Give a bigger gift as the cart grows: for example one gift at a smaller cart total, and a second at a larger one. Each one is added when its own level is reached.</s-text>
          </s-stack>
          {tierRows(api).map((tier, index) => (
            <GiftTierRow
              key={index}
              api={api}
              index={index}
              tier={tier}
              onChange={(patch) => api.set({ tiers: tierRows(api).map((row, at) => (at === index ? { ...row, ...patch } : row)) })}
              onRemove={() => api.set({ tiers: tierRows(api).filter((_, at) => at !== index) })}
            />
          ))}
          {tierRows(api).length < LIMITS.giftTiers && (
            <s-stack direction="inline">
              <s-button
                onClick={() =>
                  api.set({
                    tiers: [...tierRows(api), { giftProductId: "", quantity: "1", trigger: { kind: "subtotal", value: String((Number(asRecord(api.input.trigger).value) || 50) * 2) } }],
                  })
                }
              >
                Add another gift
              </s-button>
            </s-stack>
          )}
          <SSelect
            block
            title="Show the gift on"
            label="Show the gift on"
            value={asText(showOn.kind) || "all"}
            onChange={(value) => nested(api, "showOn", { kind: value })}
            options={[
              { value: "all", label: "Every product page" },
              { value: "collections", label: "Products in chosen collections" },
              { value: "products", label: "Chosen products" },
            ]}
          />
          {asText(showOn.kind) === "collections" && <CollectionsField api={api} ids={asList(showOn.collectionIds)} onIds={(ids) => nested(api, "showOn", { collectionIds: ids })} />}
          {asText(showOn.kind) === "products" && <ProductsField api={api} heading="Products that show the gift" ids={asList(showOn.productIds)} onIds={(ids) => nested(api, "showOn", { productIds: ids })} />}
          <s-text color="subdued">
            The gift is added to the cart automatically and removed if the cart no longer qualifies. This works once BundleBee is
            turned on in your theme (see Help).
          </s-text>
          <OnSwitch api={api} block="Only the gift line in the cart is free; the product itself is not changed." />
        </s-stack>
      ),
    },
    conditions(api),
  ];
}

// ---- checkbox upsell --------------------------------------------------------------------------

function upsellSteps(api: FormApi): WizardStep[] {
  const product = asText(api.input.productId);
  const reward = asRecord(api.input.reward);
  return [
    {
      key: "products",
      label: "Products",
      content: (
        <s-stack gap="base">
          <NameField api={api} />
          <ProductsField api={api} heading="Show the checkbox on these products" ids={asList(api.input.hostProductIds)} onIds={(ids) => api.set({ hostProductIds: ids })} />
          <s-divider />
          <ProductsField api={api} heading="Product offered" multiple={false} ids={product ? [product] : []} onIds={(ids) => api.set({ productId: ids[0] ?? "" })} />
          <s-text-field label="Checkbox text" details="For example: Add a gift box" value={asText(api.input.label)} maxLength={80} onInput={(event) => api.set({ label: event.currentTarget.value })} />
        </s-stack>
      ),
    },
    {
      key: "discount",
      label: "Price",
      content: (
        <s-stack gap="base">
          <DiscountFields kind={asText(reward.kind)} value={reward.value} kinds={REWARD_KINDS} unit="item" onKind={(kind) => nested(api, "reward", { kind, value: kind === "free" ? 0 : reward.value })} onValue={(value) => nested(api, "reward", { value })} />
          <OnSwitch api={api} block="Shown on the product page automatically once BundleBee is turned on in your theme (see Help)." />
        </s-stack>
      ),
    },
    conditions(api),
  ];
}

const BUILDERS: Record<OfferType, (api: FormApi) => WizardStep[]> = {
  quantity: quantitySteps,
  bundle: bundleSteps,
  bogo: bogoSteps,
  mix_match: mixSteps,
  fbt: fbtSteps,
  gift: giftSteps,
  checkbox_upsell: upsellSteps,
};

/** The steps of the form for an offer type. */
/** The steps of a type with the shared Design step placed before the closing "Advanced" part. */
export const stepsFor = (type: OfferType, api: FormApi): WizardStep[] => {
  const steps = BUILDERS[type](api);
  return [...steps.slice(0, -1), designStep(api, type), ...steps.slice(-1)];
};
