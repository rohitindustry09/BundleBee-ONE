import type { CSSProperties } from "react";
import type { GiftBarSettings } from "../lib/gift-bar";

interface StageProps {
  look: GiftBarSettings;
  done: boolean;
  caption: string;
  text: string;
}

/** One moment of the bar on a miniature page: where it sits, its shape and its colours. */
function Stage({ look, done, caption, text }: StageProps) {
  const vars = { "--gb-bg": look.background, "--gb-fg": look.text, "--gb-done": look.done } as CSSProperties;
  return (
    <figure className="bx-gbar-stage" data-position={look.position} data-shape={look.shape}>
      <div className="bx-gbar-screen">
        <div className="bx-gbar-page" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className={`bx-gbar-sample${done ? " is-done" : ""}`} style={vars}>
          <span className="bx-gbar-fill" style={{ width: done ? "100%" : "60%" }} aria-hidden="true" />
          <span className="bx-gbar-text">{text}</span>
        </div>
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

/** The gift bar as shoppers will see it, before and after the gift is earned. `amount` is written in the store's currency. */
export function GiftBarPreview({ look, amount }: { look: GiftBarSettings; amount: string }) {
  return (
    <div className="bx-gbar-pair">
      <Stage look={look} done={false} caption="Cart is short of the gift" text={`Add ${amount} more to get a free gift`} />
      <Stage look={look} done caption="Gift earned (hides itself after 3 seconds on the store)" text="You got a free gift!" />
    </div>
  );
}
