import { useState } from "react";
import { Icon, IconTile } from "./ui/icons";
import { Badge, Button, Card as UiCard, Tabs } from "./ui/ui";
import { DEFAULT_ICON } from "../lib/offer-icons";
import { renderPreview } from "./OfferForm";
import type { FormApi } from "./offer-form/fields";
import { blankInput } from "../lib/offer-form";
import type { OfferInput, PickedProduct } from "../lib/offer-form";
import { TEMPLATES, TYPE_LABEL } from "../lib/offer-templates";
import type { OfferTemplate } from "../lib/offer-templates";
import type { OfferType } from "../lib/offers";

const P = (n: number) => `gid://shopify/Product/${n}`;

/** Stand-in products so a template can be drawn the way a shopper would see it. */
const SAMPLE_PRODUCTS: Record<string, PickedProduct> = {
  [P(1)]: { id: P(1), title: "Your product" },
  [P(2)]: { id: P(2), title: "Partner product" },
  [P(3)]: { id: P(3), title: "Another partner" },
  [P(9)]: { id: P(9), title: "Free gift" },
  [P(8)]: { id: P(8), title: "Bigger gift" },
};

const SAMPLE_FILL: Record<OfferType, OfferInput> = {
  quantity: { productIds: [P(1)] },
  bundle: { items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }], anchorProductId: P(1) },
  bogo: { buyProductIds: [P(1)] },
  mix_match: { productIds: [P(1), P(2), P(3)] },
  fbt: { mainProductId: P(1), productIds: [P(2), P(3)] },
  gift: { giftProductId: P(9) },
  checkbox_upsell: { hostProductIds: [P(1)], productId: P(2) },
};

/** The template's own starting values with stand-in products, so every card can be drawn. */
function sampleInput(template: OfferTemplate): OfferInput {
  const input: OfferInput = { ...blankInput(template.type, template.input), ...SAMPLE_FILL[template.type] };
  if (Array.isArray(input.tiers)) input.tiers = (input.tiers as Record<string, unknown>[]).map((tier) => ({ ...tier, giftProductId: tier.giftProductId || P(8) }));
  return input;
}

/** What a template that is not ready yet will look like. */
function SubscriptionMock() {
  const row = (selected: boolean, title: string, note: string, price: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 13px", border: selected ? "2px solid var(--bb-primary, #7a3dff)" : "1px solid #e5e7eb", borderRadius: "var(--bb-radius, 12px)", background: selected ? "var(--bb-soft, #f3eeff)" : "#fff" }}>
      <span style={{ width: 18, height: 18, borderRadius: "50%", border: `2px solid ${selected ? "var(--bb-primary, #7a3dff)" : "#9ca3af"}`, display: "grid", placeItems: "center" }}>
        {selected && <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--bb-primary, #7a3dff)" }} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 13 }}>{title}</strong>
        <span style={{ fontSize: 12, color: "#6b7280" }}>{note}</span>
      </span>
      <strong style={{ fontSize: 13 }}>{price}</strong>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 8, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 14 }}>
      <strong style={{ fontSize: 15 }}>Subscribe and save</strong>
      {row(false, "One-time purchase", "Pay once", "$40.00")}
      {row(true, "Subscribe and save 15%", "Delivered every 30 days. Cancel anytime.", "$34.00")}
    </div>
  );
}

function TemplateCard({ template, index }: { template: OfferTemplate; index: number }) {
  const api: FormApi = {
    input: sampleInput(template),
    products: SAMPLE_PRODUCTS,
    set: () => undefined,
    remember: () => undefined,
  };
  return (
    <UiCard index={Math.min(index, 8)} lift className="bx-tpl">
      <div className="bx-tpl-top">
        <IconTile name={DEFAULT_ICON[template.type]} />
        <div style={{ minWidth: 0 }}>
        <div className="bx-row" style={{ marginBottom: 6 }}>
          <Badge tone={template.available ? "info" : "plain"} dot={false}>
            {TYPE_LABEL[template.type]}
          </Badge>
          {!template.available && <Badge dot={false}>Coming soon</Badge>}
        </div>
        <h2 style={{ fontSize: 18 }}>{template.name}</h2>
        <p className="bx-muted" style={{ margin: "4px 0 0" }}>
          {template.description}
        </p>
        </div>
      </div>
      <div className="bx-tpl-stage">{template.available ? renderPreview(template.type, api, "mobile") : <SubscriptionMock />}</div>
      <div className="bx-tpl-foot">
        {template.available ? (
          <Button full variant="primary" to={`/app/offers/new?template=${template.id}`}>
            Use this template <Icon name="arrow-right" size={14} />
          </Button>
        ) : (
          <Button full disabled>Not available yet</Button>
        )}
      </div>
    </UiCard>
  );
}

type Filter = "popular" | "all";

/** The common starting points first; everything else is one click away. */
export function TemplateGallery() {
  const [filter, setFilter] = useState<Filter>("popular");
  const shown = TEMPLATES.filter((template) => filter === "all" || template.featured);

  return (
    <div className="bx-stack">
      <div>
        <Tabs
          label="Templates to show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "popular", label: "Popular" },
            { value: "all", label: `All ${TEMPLATES.length}` },
          ]}
        />
      </div>
      <div className="bx-grid" style={{ ["--min" as string]: "320px" }} key={filter}>
        {shown.map((template, index) => (
          <TemplateCard key={template.id} template={template} index={index} />
        ))}
      </div>
    </div>
  );
}
