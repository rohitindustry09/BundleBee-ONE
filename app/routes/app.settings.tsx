import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction } from "react-router";
import { useFetcher, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useBrand } from "../components/ui/brand-context";
import { SSlider, STooltip, useToast } from "../components/ui/controls";
import { Button, Card, Page } from "../components/ui/ui";
import { brandVars, cleanBrand, DEFAULT_ACCENT, softOf } from "../lib/brand";
import type { Brand } from "../lib/brand";
import { saveBrand } from "../services/offers.server";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  try {
    const brand = await saveBrand(admin, String(form.get("brand") ?? ""));
    return { ok: true as const, brand };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Could not save." };
  }
};

/** A small offer drawn with the colours being chosen, so the choice is seen before it is saved. */
function Sample({ brand }: { brand: Brand }) {
  const vars = brandVars(brand);
  const accent = vars["--bb-primary"] ?? DEFAULT_ACCENT;
  const soft = vars["--bb-soft"] ?? softOf(DEFAULT_ACCENT);
  const radius = vars["--bb-radius"] ?? "12px";
  const row = (selected: boolean, title: string, price: string, save?: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", border: `1.5px solid ${selected ? accent : "#e5e7eb"}`, borderRadius: radius, background: selected ? soft : "#fff" }}>
      <span style={{ width: 18, height: 18, borderRadius: "50%", border: `2px solid ${selected ? accent : "#9ca3af"}`, display: "grid", placeItems: "center" }}>
        {selected && <span style={{ width: 8, height: 8, borderRadius: "50%", background: accent }} />}
      </span>
      <strong style={{ flex: 1, fontSize: 14 }}>
        {title}
        {save && <span style={{ marginLeft: 8, padding: "1px 8px", borderRadius: 999, background: accent, color: "#fff", fontSize: 11 }}>{save}</span>}
      </strong>
      <strong>{price}</strong>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 8, maxWidth: 380 }}>
      {row(false, "Buy 1", "$40.00")}
      {row(true, "Buy 2, get 1 free", "$80.00", "Save 33%")}
    </div>
  );
}

export default function Settings() {
  const saved = useBrand();
  const fetcher = useFetcher<typeof action>();
  const toast = useToast();
  const [accent, setAccent] = useState(saved.accent);
  // A saved highlight that is just the accent's own tint is "automatic", not a colour the merchant chose.
  const [soft, setSoft] = useState(saved.soft === softOf(saved.accent) ? "" : saved.soft);
  const [radius, setRadius] = useState<number | null>(saved.radius);
  const told = useRef<unknown>(null);

  useEffect(() => {
    const data = fetcher.data;
    if (!data || told.current === data) return;
    told.current = data;
    toast.show(data.ok ? "Settings saved" : "Could not save");
  }, [fetcher.data, toast]);

  const draft: Brand = cleanBrand({ accent, soft, radius });
  const changed = JSON.stringify({ ...draft, soft: draft.soft || softOf(draft.accent) }) !== JSON.stringify(saved);

  return (
    <Page title="Settings" subtitle="Set your colours once. Every offer in your store uses them, and an offer can still choose its own.">
      <Card>
        <div className="bx-stack">
          <div>
            <h2>Brand colours</h2>
            <p className="bx-muted" style={{ margin: 0 }}>
              Used by every offer's selected row, badges and buttons, in the editor previews and on your product pages.
            </p>
          </div>
          <div className="bx-row" style={{ gap: 24, alignItems: "flex-start" }}>
            <label className="bx-stack" style={{ gap: 6 }}>
              <span className="bx-row" style={{ gap: 6 }}>
                <strong>Accent colour</strong>
                <STooltip text="Selected rows, badges and the progress bar" />
              </span>
              <span className="bx-row" style={{ gap: 8 }}>
                <input type="color" aria-label="Accent colour" value={accent || DEFAULT_ACCENT} onChange={(event) => setAccent(event.currentTarget.value)} style={{ width: 44, height: 36, border: "1px solid var(--line-2)", borderRadius: 8, padding: 2, background: "#fff" }} />
                <input className="bx-input" style={{ minWidth: 110, width: 110 }} value={accent} placeholder={DEFAULT_ACCENT} onChange={(event) => setAccent(event.currentTarget.value)} aria-label="Accent colour as a hex code" />
              </span>
            </label>
            <label className="bx-stack" style={{ gap: 6 }}>
              <span className="bx-row" style={{ gap: 6 }}>
                <strong>Selected row background</strong>
                <STooltip text="Leave empty to use a light tint of the accent" />
              </span>
              <span className="bx-row" style={{ gap: 8 }}>
                <input type="color" aria-label="Selected row background" value={soft || softOf(accent || DEFAULT_ACCENT)} onChange={(event) => setSoft(event.currentTarget.value)} style={{ width: 44, height: 36, border: "1px solid var(--line-2)", borderRadius: 8, padding: 2, background: "#fff" }} />
                <input className="bx-input" style={{ minWidth: 110, width: 110 }} value={soft} placeholder="Auto" onChange={(event) => setSoft(event.currentTarget.value)} aria-label="Selected row background as a hex code" />
              </span>
            </label>
          </div>
          <div style={{ marginTop: 6 }}>
            <SSlider label="Corner roundness" min={0} max={28} unit="px" value={radius ?? 12} onChange={setRadius} />
          </div>
        </div>
      </Card>

      <Card index={1}>
        <h2>Preview</h2>
        <p className="bx-muted" style={{ margin: "0 0 12px" }}>How an offer will look with these colours.</p>
        <Sample brand={draft} />
      </Card>

      <div className="bx-actions">
        <Button
          variant="primary"
          loading={fetcher.state !== "idle"}
          disabled={!changed}
          onClick={() => {
            const form = new FormData();
            form.set("brand", JSON.stringify(draft));
            fetcher.submit(form, { method: "POST" });
          }}
        >
          Save settings
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setAccent("");
            setSoft("");
            setRadius(null);
          }}
        >
          Use the defaults
        </Button>
      </div>
    </Page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
