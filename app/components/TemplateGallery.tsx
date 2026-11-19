import { useState } from "react";
import { Icon } from "./ui/icons";
import { Badge, Button, Card as UiCard } from "./ui/ui";
import { STabs } from "./ui/controls";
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
  bundle: {
    items: [
      { productId: P(1), quantity: 1 },
      { productId: P(2), quantity: 1 },
    ],
    anchorProductId: P(1),
  },
  bogo: { buyProductIds: [P(1)] },
  mix_match: { productIds: [P(1), P(2), P(3)] },
  fbt: { mainProductId: P(1), productIds: [P(2), P(3)] },
  gift: { giftProductId: P(9) },
  checkbox_upsell: { hostProductIds: [P(1)], productId: P(2) },
};

/** The template's own starting values with stand-in products, so every card can be drawn. */
function sampleInput(template: OfferTemplate): OfferInput {
  const input: OfferInput = {
    ...blankInput(template.type, template.input),
    ...SAMPLE_FILL[template.type],
  };
  if (Array.isArray(input.tiers))
    input.tiers = (input.tiers as Record<string, unknown>[]).map((tier) => ({
      ...tier,
      giftProductId: tier.giftProductId || P(8),
    }));
  return input;
}

/** What a template that is not ready yet will look like. */
function SubscriptionMock() {
  const row = (
    selected: boolean,
    title: string,
    note: string,
    price: string,
  ) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "11px 13px",
        border: selected
          ? "2px solid var(--bb-primary, #b87400)"
          : "1px solid #e5e7eb",
        borderRadius: "var(--bb-radius, 12px)",
        background: selected ? "var(--bb-soft, #fff3d1)" : "#fff",
      }}
    >
      <span
        style={{
          width: 18,
          height: 18,
          borderRadius: "50%",
          border: `2px solid ${selected ? "var(--bb-primary, #b87400)" : "#9ca3af"}`,
          display: "grid",
          placeItems: "center",
        }}
      >
        {selected && (
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "var(--bb-primary, #b87400)",
            }}
          />
        )}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block", fontSize: 13 }}>{title}</strong>
        <span style={{ fontSize: 12, color: "#6b7280" }}>{note}</span>
      </span>
      <strong style={{ fontSize: 13 }}>{price}</strong>
    </div>
  );
  return (
    <div
      style={{
        display: "grid",
        gap: 8,
        background: "#fff",
        border: "1px solid #e5e7eb",
        borderRadius: 12,
        padding: 14,
      }}
    >
      <strong style={{ fontSize: 15 }}>Subscribe and save</strong>
      {row(false, "One-time purchase", "Pay once", "$40.00")}
      {row(
        true,
        "Subscribe and save 15%",
        "Delivered every 30 days. Cancel anytime.",
        "$34.00",
      )}
    </div>
  );
}

function TemplateCard({
  template,
  index,
}: {
  template: OfferTemplate;
  index: number;
}) {
  const api: FormApi = {
    input: sampleInput(template),
    products: SAMPLE_PRODUCTS,
    set: () => undefined,
    remember: () => undefined,
  };
  return (
    <UiCard
      index={Math.min(index, 8)}
      lift
      className={`bx-tpl bx-tpl--${template.type}`}
    >
      <div className="bx-tpl-tags">
        <span className="bx-type-pill" data-type={template.type}>
          <span className="bx-type-ico">
            <Icon name={DEFAULT_ICON[template.type]} size={11} />
          </span>
          {TYPE_LABEL[template.type]}
        </span>
        {!template.available && <Badge dot={false}>Coming soon</Badge>}
      </div>
      <div className="bx-tpl-stage">
        {template.available ? (
          renderPreview(template.type, api, "mobile")
        ) : (
          <SubscriptionMock />
        )}
      </div>
      <div className="bx-tpl-body">
        <h2 className="bx-tpl-name">{template.name}</h2>
        <p className="bx-tpl-desc">{template.description}</p>
      </div>
      <div className="bx-tpl-foot">
        {template.available ? (
          <Button
            full
            variant="primary"
            to={`/app/offers/new?template=${template.id}`}
          >
            Use this template
          </Button>
        ) : (
          <Button full disabled>
            Not available yet
          </Button>
        )}
      </div>
    </UiCard>
  );
}

type Filter = "popular" | "all";

/** The common starting points first; everything else is one click away. */
export function TemplateGallery() {
  const [filter, setFilter] = useState<Filter>("popular");
  const shown = TEMPLATES.filter(
    (template) => filter === "all" || template.featured,
  );

  return (
    <div className="bx-stack">
      <div className="bx-tpl-tabs">
        <STabs
          label="Templates to show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "popular", label: "Popular" },
            { value: "all", label: `All ${TEMPLATES.length}` },
          ]}
        />
      </div>
      <div
        className="bx-grid bx-tpl-grid"
        style={{ ["--min" as string]: "320px" }}
        key={filter}
      >
        {shown.map((template, index) => (
          <TemplateCard key={template.id} template={template} index={index} />
        ))}
      </div>
    </div>
  );
}
