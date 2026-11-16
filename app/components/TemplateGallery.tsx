import { useState } from "react";
import { BundleOfferPreview, QuantityOfferPreview } from "./OfferPreview";
import type { BundleTemplate, QuantityTemplate } from "../lib/offer-templates";
import { BUNDLE_TEMPLATES, QUANTITY_TEMPLATES } from "../lib/offer-templates";

/** Stand-in products so a bundle template can be shown as the shopper would see it. */
const SAMPLE_MAIN = { id: "sample-main", title: "Your main product" };
const SAMPLE_PARTNERS = [
  { id: "sample-a", title: "Partner product", quantity: "1" },
  { id: "sample-b", title: "Another partner", quantity: "1" },
];

type Filter = "all" | "quantity" | "bundle";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All templates" },
  { value: "quantity", label: "Quantity breaks" },
  { value: "bundle", label: "Bundles" },
];

function CardShell({ children }: { children: React.ReactNode }) {
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack gap="base">{children}</s-stack>
    </s-box>
  );
}

function QuantityCard({ template }: { template: QuantityTemplate }) {
  return (
    <CardShell>
      <s-stack gap="small-300">
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-heading>{template.name}</s-heading>
          <s-badge>Quantity breaks</s-badge>
        </s-stack>
        <s-text color="subdued">{template.description}</s-text>
      </s-stack>
      <QuantityOfferPreview tiers={template.tiers} compact device="mobile" title={template.name} />
      <s-stack direction="inline">
        <s-button variant="primary" href={`/app/offers/new?type=quantity&template=${template.id}`}>
          Use template
        </s-button>
      </s-stack>
    </CardShell>
  );
}

function BundleCard({ template }: { template: BundleTemplate }) {
  return (
    <CardShell>
      <s-stack gap="small-300">
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-heading>{template.name}</s-heading>
          <s-badge>Bundle</s-badge>
          {!template.available && <s-badge tone="info">Coming soon</s-badge>}
        </s-stack>
        <s-text color="subdued">{template.description}</s-text>
      </s-stack>
      {template.available && (
        <BundleOfferPreview
          title={template.name}
          main={SAMPLE_MAIN}
          partners={SAMPLE_PARTNERS}
          kind={template.kind}
          value={template.value}
          compact
          device="mobile"
        />
      )}
      <s-stack direction="inline">
        {template.available ? (
          <s-button variant="primary" href={`/app/offers/new?type=bundle&template=${template.id}`}>
            Use template
          </s-button>
        ) : (
          <s-button disabled>Not available yet</s-button>
        )}
      </s-stack>
    </CardShell>
  );
}

/** Every starting point in one gallery, with a filter by offer type. */
export function TemplateGallery() {
  const [filter, setFilter] = useState<Filter>("all");

  return (
    <s-stack gap="base">
      <s-button-group>
        {FILTERS.map((item) => (
          <s-button
            key={item.value}
            slot="secondary-actions"
            variant={filter === item.value ? "primary" : "secondary"}
            onClick={() => setFilter(item.value)}
          >
            {item.label}
          </s-button>
        ))}
      </s-button-group>
      <s-grid gridTemplateColumns="repeat(auto-fill, minmax(300px, 1fr))" gap="base">
        {filter !== "bundle" && QUANTITY_TEMPLATES.map((template) => <QuantityCard key={template.id} template={template} />)}
        {filter !== "quantity" && BUNDLE_TEMPLATES.map((template) => <BundleCard key={template.id} template={template} />)}
      </s-grid>
    </s-stack>
  );
}
