import { useState } from "react";
import type { ReactNode } from "react";
import type { PreviewDevice } from "../OfferPreview";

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

const ACCENT = "#7A3DFF";
const ACCENT_SOFT = "#F3EEFF";

function StepPill({
  number,
  label,
  state,
  onSelect,
}: {
  number: number;
  label: string;
  state: "done" | "current" | "todo";
  onSelect: () => void;
}) {
  const filled = state !== "todo";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={state === "current" ? "step" : undefined}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 14px 6px 6px",
        border: "1px solid " + (state === "current" ? ACCENT : "#E5E7EB"),
        borderRadius: 999,
        background: state === "current" ? ACCENT_SOFT : "#fff",
        color: state === "current" ? ACCENT : "#111827",
        font: "inherit",
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: 26,
          height: 26,
          borderRadius: "50%",
          background: filled ? ACCENT : "#fff",
          border: "1.5px solid " + (filled ? ACCENT : "#9CA3AF"),
          color: filled ? "#fff" : "#374151",
          fontSize: 13,
        }}
      >
        {state === "done" ? "✓" : number}
      </span>
      {label}
    </button>
  );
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
 * The step-by-step page every offer type uses: a stepper, the current step's form on the left and a
 * live storefront preview on the right (desktop or mobile width). "Save as draft" saves the offer
 * switched off; the last step's button saves it as entered.
 */
export function OfferWizard({
  heading,
  subtitle,
  backHref,
  steps,
  preview,
  saving,
  problems,
  onSaveDraft,
  onSave,
}: OfferWizardProps) {
  const [index, setIndex] = useState(0);
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const last = index === steps.length - 1;
  const step = steps[index]!;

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

      <s-section>
        <s-stack gap="base">
          <s-text color="subdued">{subtitle}</s-text>
          <nav aria-label="Offer setup steps" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {steps.map((item, at) => (
              <StepPill
                key={item.key}
                number={at + 1}
                label={item.label}
                state={at < index ? "done" : at === index ? "current" : "todo"}
                onSelect={() => setIndex(at)}
              />
            ))}
          </nav>
        </s-stack>
      </s-section>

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
        <s-section heading={step.label}>
          <s-stack gap="base">
            {step.content}
            {!last && (
              <s-stack direction="inline">
                <s-button variant="tertiary" onClick={() => setIndex(index + 1)}>
                  Next: {steps[index + 1]!.label}
                </s-button>
              </s-stack>
            )}
          </s-stack>
        </s-section>
        <s-section heading="Live preview">
          <s-stack gap="base">
            <DeviceToggle device={device} onChange={setDevice} />
            {preview(device)}
          </s-stack>
        </s-section>
      </div>
    </s-page>
  );
}
