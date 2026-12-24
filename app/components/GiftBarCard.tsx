import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useFetcher } from "react-router";
import { GiftBarPreview } from "./GiftBarPreview";
import { STabs, SToggle, useToast } from "./ui/controls";
import { Badge, Button, Card, Notice } from "./ui/ui";
import { softOf } from "../lib/colour";
import { cleanGiftBar, contrastRatio, DEFAULT_GIFT_BAR, GIFT_BAR_SCHEMES, schemeOf } from "../lib/gift-bar";
import type { GiftBarPosition, GiftBarSettings, GiftBarShape } from "../lib/gift-bar";
import { moneyIn } from "../lib/offer-summary";

/** WCAG's bar for normal text. */
const READABLE = 4.5;
const SAMPLE_AMOUNT = 20;

const POSITIONS: { value: GiftBarPosition; label: string }[] = [
  { value: "bottom", label: "Bottom of the page" },
  { value: "top", label: "Top of the page" },
];
const SHAPES: { value: GiftBarShape; label: string }[] = [
  { value: "bar", label: "Full-width bar" },
  { value: "pill", label: "Floating pill" },
];

function Part({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <div className="bx-group">
      <div className="bx-group-head">
        <strong>{title}</strong>
        {help && <span>{help}</span>}
      </div>
      {children}
    </div>
  );
}

interface SaveResult {
  ok: boolean;
  intent?: string;
  message?: string;
}

interface Props {
  settings: GiftBarSettings;
  currency: string;
  /** False when no gift offer exists yet, so the card can say the bar waits for one. */
  hasGifts?: boolean;
  /** Open the panel at once, for a link that sends the merchant here to change the look. */
  startOpen?: boolean;
}

/** The one place the free-gift progress bar is set up, for every gift offer: on or off, where, its shape and colours. */
export function GiftBarCard({ settings, currency, hasGifts = true, startOpen = false }: Props) {
  const fetcher = useFetcher<SaveResult>();
  const toast = useToast();
  const [open, setOpen] = useState(startOpen);
  const [draft, setDraft] = useState(settings);
  const closeWhenSaved = useRef(false);
  const told = useRef<unknown>(null);

  // The switch shows its new state while the save is still on its way.
  const sent = fetcher.formData;
  const on = sent ? sent.get("on") === "true" : settings.on;
  const saving = fetcher.state !== "idle";
  const failure = fetcher.data && !fetcher.data.ok ? (fetcher.data.message ?? "Could not save.") : null;

  useEffect(() => {
    const data = fetcher.data;
    if (!data?.ok || told.current === data) return;
    told.current = data;
    toast.show("Gift bar saved");
    if (closeWhenSaved.current) {
      closeWhenSaved.current = false;
      setOpen(false);
    }
  }, [fetcher.data, toast]);

  const save = (look: GiftBarSettings, thenClose: boolean) => {
    closeWhenSaved.current = thenClose;
    const form = new FormData();
    form.set("intent", "gift-bar");
    form.set("on", String(look.on));
    form.set("position", look.position);
    form.set("shape", look.shape);
    form.set("background", look.background);
    form.set("text", look.text);
    form.set("done", look.done);
    fetcher.submit(form, { method: "POST" });
  };

  const change = (patch: Partial<GiftBarSettings>) => setDraft((now) => ({ ...now, ...patch }));
  const toggle = () => {
    if (!open) setDraft(settings);
    setOpen(!open);
  };

  // The preview and the warning use what would actually be saved: a colour that is not #rrggbb is not shown as if it were.
  const look = cleanGiftBar({ ...draft, on });
  const hardToRead = contrastRatio(look.background, look.text) < READABLE || contrastRatio(look.done, look.text) < READABLE;
  const chosenScheme = schemeOf(look)?.name;

  return (
    <Card index={0} id="gift-bar" className="bx-gbar">
      <div className="bx-gbar-head">
        <div className="bx-gbar-copy">
          <div className="bx-row">
            <h2>Gift bar</h2>
            <Badge tone={on ? "ok" : "plain"}>{on ? "On" : "Off"}</Badge>
          </div>
          <p className="bx-muted">
            Shows shoppers how close they are to a free gift. One look for every gift offer.
            {!hasGifts && " It appears once you create a free gift offer."}
          </p>
        </div>
        <div className="bx-gbar-actions">
          <SToggle checked={on} disabled={saving && !open} label="Show the gift bar" onChange={(next) => save({ ...settings, on: next }, false)} />
          <Button onClick={toggle}>{open ? "Close" : "Customise"}</Button>
        </div>
      </div>

      {failure && (
        <Notice tone="bad" title="Could not save the gift bar">
          {failure}
        </Notice>
      )}

      {open && (
        <div className="bx-gbar-panel">
          <div className="bx-groups">
            <Part title="Colours" help="One click sets the bar, its text and the gift-earned colour.">
              <div className="bx-schemes bx-gbar-schemes">
                {GIFT_BAR_SCHEMES.map((scheme) => (
                  <button
                    key={scheme.name}
                    type="button"
                    className="bx-scheme"
                    aria-pressed={chosenScheme === scheme.name}
                    style={{ ["--scheme" as string]: scheme.background, ["--scheme-soft" as string]: softOf(scheme.background) }}
                    onClick={() => change({ background: scheme.background, text: scheme.text, done: scheme.done })}
                  >
                    <span aria-hidden="true" />
                    {scheme.name}
                  </button>
                ))}
              </div>
              <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                <s-color-field label="Bar colour" value={draft.background} onChange={(event) => change({ background: event.currentTarget.value })} />
                <s-color-field label="Text colour" value={draft.text} onChange={(event) => change({ text: event.currentTarget.value })} />
                <s-color-field label="Gift earned colour" value={draft.done} onChange={(event) => change({ done: event.currentTarget.value })} />
              </s-grid>
              {hardToRead && (
                <Notice tone="warn" title="Text may be hard to read">
                  {" "}
                  Pick a lighter text colour or a darker bar.
                </Notice>
              )}
            </Part>

            <Part title="Position" help="Where the bar sits while shoppers browse.">
              <STabs label="Bar position" value={draft.position} options={POSITIONS} onChange={(position) => change({ position })} />
            </Part>

            <Part title="Shape">
              <STabs label="Bar shape" value={draft.shape} options={SHAPES} onChange={(shape) => change({ shape })} />
            </Part>

            <div className="bx-actions">
              <Button variant="primary" loading={saving} onClick={() => save({ ...draft, on }, true)}>
                Save gift bar
              </Button>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="ghost" onClick={() => setDraft({ ...DEFAULT_GIFT_BAR, on })}>
                Back to the standard look
              </Button>
            </div>
          </div>

          <div className="bx-gbar-side">
            <strong>Preview</strong>
            <GiftBarPreview look={look} amount={moneyIn(currency)(SAMPLE_AMOUNT)} />
          </div>
        </div>
      )}
    </Card>
  );
}
