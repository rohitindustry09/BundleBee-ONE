import { useState } from "react";
import type { ReactNode } from "react";
import type { PreviewDevice } from "../OfferPreview";

/** One part of the offer form. The last part is the optional "Advanced" one and starts closed. */
export interface WizardStep {
  key: string;
  label: string;
  content: ReactNode;
}

interface OfferWizardProps {
  heading: string;
  subtitle: string;
  backHref: string;
  steps: WizardStep[];
  /** The storefront preview, drawn for the chosen device width. */
  preview: (device: PreviewDevice) => ReactNode;
  saving: boolean;
  /** Problems to fix before saving, from this page and from the server. */
  problems: string[];
  onSaveDraft: () => void;
  onSave: () => void;
}

function DeviceToggle({ device, onChange }: { device: PreviewDevice; onChange: (device: PreviewDevice) => void }) {
  return (
    <s-button-group>
      <s-button slot="secondary-actions" variant={device === "desktop" ? "primary" : "secondary"} onClick={() => onChange("desktop")}>
        Desktop
      </s-button>
      <s-button slot="secondary-actions" variant={device === "mobile" ? "primary" : "secondary"} onClick={() => onChange("mobile")}>
        Mobile
      </s-button>
    </s-button-group>
  );
}

/**
 * The offer form: everything a merchant needs on one page (the products, then the discount) with the
 * live storefront preview beside it. The rarely-used settings are in one closed "Advanced" section
 * at the end. "Save as draft" saves the offer switched off.
 */
export function OfferWizard({ heading, subtitle, backHref, steps, preview, saving, problems, onSaveDraft, onSave }: OfferWizardProps) {
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const main = steps.slice(0, -1);
  const advanced = steps.at(-1);

  return (
    <s-page heading={heading}>
      <s-button slot="secondary-actions" href={backHref}>
        Back
      </s-button>
      <s-button slot="secondary-actions" disabled={saving} onClick={onSaveDraft}>
        Save as draft
      </s-button>
      <s-button slot="primary-action" variant="primary" loading={saving} onClick={onSave}>
        Save offer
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

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <s-text color="subdued">{subtitle}</s-text>
          {main.map((step) => (
            <s-section key={step.key} heading={step.label}>
              {step.content}
            </s-section>
          ))}
          {advanced && (
            <s-section>
              <details>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>{advanced.label}</summary>
                <div style={{ paddingTop: 16 }}>{advanced.content}</div>
              </details>
            </s-section>
          )}
        </div>
        <div style={{ position: "sticky", top: 16 }}>
          <s-section heading="Live preview">
            <s-stack gap="base">
              <DeviceToggle device={device} onChange={setDevice} />
              {preview(device)}
            </s-stack>
          </s-section>
        </div>
      </div>
    </s-page>
  );
}
