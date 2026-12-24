import { Button, Card, Notice, Page } from "../ui/ui";
import { STabs } from "../ui/controls";
import { SmoothHeight } from "../ui/smooth-height";
import { useState } from "react";
import type { ReactNode } from "react";
import type { PreviewDevice } from "../OfferPreview";
import { PreviewLink } from "./PreviewLink";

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
  /** The offer's product on the store, which the Live preview icon opens; none until a product is chosen. */
  previewUrl?: string | null;
  onSaveDraft: () => void;
  onSave: () => void;
}

function DeviceToggle({
  device,
  onChange,
}: {
  device: PreviewDevice;
  onChange: (device: PreviewDevice) => void;
}) {
  return (
    <STabs
      label="Preview size"
      value={device}
      onChange={onChange}
      options={[
        { value: "desktop", label: "Desktop" },
        { value: "mobile", label: "Mobile" },
      ]}
    />
  );
}

/**
 * The offer form: everything a merchant needs on one page (the products, then the discount) with the
 * live storefront preview beside it. The rarely-used settings are in one closed "Advanced" section
 * at the end. "Save as draft" saves the offer switched off.
 */
export function OfferWizard({
  heading,
  subtitle,
  backHref,
  steps,
  preview,
  saving,
  problems,
  previewUrl,
  onSaveDraft,
  onSave,
}: OfferWizardProps) {
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const main = steps.slice(0, -1);
  const advanced = steps.at(-1);

  return (
    <Page
      title={heading}
      subtitle={subtitle}
      back={{ to: backHref, label: "Offers" }}
      actions={
        <>
          <Button variant="ghost" disabled={saving} onClick={onSaveDraft}>
            Save as draft
          </Button>
          <Button variant="primary" loading={saving} onClick={onSave}>
            Save offer
          </Button>
        </>
      }
    >
      {problems.length > 0 && (
        <Notice tone="bad" title="Fix these before saving">
          <ul>
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Notice>
      )}

      <div className="bx-editor">
        <div className="bx-editor-main">
          {main.map((step, index) => (
            <Card key={step.key} index={index}>
              <h2 style={{ marginBottom: 14 }}>{step.label}</h2>
              {step.content}
            </Card>
          ))}
          {advanced && (
            <Card index={main.length}>
              <details className="bx-adv">
                <summary>{advanced.label}</summary>
                <div style={{ paddingTop: 16 }}>{advanced.content}</div>
              </details>
            </Card>
          )}
        </div>
        <div className="bx-sticky">
          <Card index={1}>
            <div className="bx-spread" style={{ marginBottom: 14 }}>
              <div className="bx-preview-title">
                <h2 style={{ margin: 0 }}>Live preview</h2>
                <PreviewLink href={previewUrl ?? null} />
              </div>
              <DeviceToggle device={device} onChange={setDevice} />
            </div>
            <div className="bx-preview-scroll">
              <SmoothHeight>{preview(device)}</SmoothHeight>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
