import { BundleOfferPreview, QuantityOfferPreview } from "./OfferPreview";
import type { BundleTemplate, QuantityTemplate } from "../lib/offer-templates";
import { BUNDLE_TEMPLATES, QUANTITY_TEMPLATES } from "../lib/offer-templates";

/** Stand-in products so a bundle template can be shown as the shopper would see it. */
const SAMPLE_MAIN = { id: "sample-main", title: "Your main product" };
const SAMPLE_PARTNERS = [
  { id: "sample-a", title: "Partner product", quantity: "1" },
  { id: "sample-b", title: "Another partner", quantity: "1" },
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
        <s-heading>{template.name}</s-heading>
        <s-text color="subdued">{template.description}</s-text>
      </s-stack>
      <QuantityOfferPreview tiers={template.tiers} compact />
      <s-stack direction="inline">
        <s-button variant="primary" href={`/app/offers/new?template=${template.id}`}>
          Use this layout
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
          {!template.available && <s-badge tone="neutral">Coming soon</s-badge>}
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
        />
      )}
      <s-stack direction="inline">
        {template.available ? (
          <s-button variant="primary" href={`/app/bundles/new?template=${template.id}`}>
            Use this layout
          </s-button>
        ) : (
          <s-button disabled>Not available yet</s-button>
        )}
      </s-stack>
    </CardShell>
  );
}

export function QuantityTemplateGrid() {
  return (
    <s-grid gridTemplateColumns="repeat(auto-fit, minmax(300px, 1fr))" gap="base">
      {QUANTITY_TEMPLATES.map((template) => (
        <QuantityCard key={template.id} template={template} />
      ))}
    </s-grid>
  );
}

export function BundleTemplateGrid() {
  return (
    <s-grid gridTemplateColumns="repeat(auto-fit, minmax(300px, 1fr))" gap="base">
      {BUNDLE_TEMPLATES.map((template) => (
        <BundleCard key={template.id} template={template} />
      ))}
    </s-grid>
  );
}
