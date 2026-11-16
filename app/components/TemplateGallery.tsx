import { useState } from "react";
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

function Card({ template }: { template: OfferTemplate }) {
  const api: FormApi = {
    input: { ...blankInput(template.type, template.input), ...SAMPLE_FILL[template.type] },
    products: SAMPLE_PRODUCTS,
    set: () => undefined,
    remember: () => undefined,
  };
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack gap="base">
        <s-stack gap="small-300">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-heading>{template.name}</s-heading>
            <s-badge>{TYPE_LABEL[template.type]}</s-badge>
            {!template.available && <s-badge tone="info">Coming soon</s-badge>}
          </s-stack>
          <s-text color="subdued">{template.description}</s-text>
        </s-stack>
        {template.available && renderPreview(template.type, api, "mobile")}
        <s-stack direction="inline">
          {template.available ? (
            <s-button variant="primary" href={`/app/offers/new?template=${template.id}`}>
              Use template
            </s-button>
          ) : (
            <s-button disabled>Not available yet</s-button>
          )}
        </s-stack>
      </s-stack>
    </s-box>
  );
}

type Filter = "all" | OfferType;

/** Every starting point in one gallery, with a filter by offer type. */
export function TemplateGallery() {
  const [filter, setFilter] = useState<Filter>("all");
  const types = [...new Set(TEMPLATES.map((template) => template.type))];
  const shown = TEMPLATES.filter((template) => filter === "all" || template.type === filter);

  return (
    <s-stack gap="base">
      <s-button-group>
        <s-button slot="secondary-actions" variant={filter === "all" ? "primary" : "secondary"} onClick={() => setFilter("all")}>
          All templates
        </s-button>
        {types.map((type) => (
          <s-button key={type} slot="secondary-actions" variant={filter === type ? "primary" : "secondary"} onClick={() => setFilter(type)}>
            {TYPE_LABEL[type]}
          </s-button>
        ))}
      </s-button-group>
      <s-grid gridTemplateColumns="repeat(auto-fill, minmax(300px, 1fr))" gap="base">
        {shown.map((template) => (
          <Card key={template.id} template={template} />
        ))}
      </s-grid>
    </s-stack>
  );
}
