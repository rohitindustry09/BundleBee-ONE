import { useState } from "react";
import { useFetcher } from "react-router";
import { Button, Notice } from "./ui/ui";

/**
 * Lets a merchant on the Performance plan go back to the free plan without uninstalling. It asks once
 * before cancelling, since fees already recorded this period still appear on the next Shopify invoice.
 */
export function CancelPlan() {
  const fetcher = useFetcher<{ url: string | null; error: string }>();
  const [confirming, setConfirming] = useState(false);
  const busy = fetcher.state !== "idle";
  const error = fetcher.data?.error ?? "";

  const cancel = () => {
    fetcher.submit({ intent: "cancel" }, { method: "post", action: "/app/plans" });
    setConfirming(false);
  };

  return (
    <div className="bx-pl-cancel">
      {error && (
        <Notice tone="bad" title="The plan could not be cancelled">
          {error}
        </Notice>
      )}
      {confirming ? (
        <div className="bx-pl-cancel-ask" role="alertdialog" aria-label="Cancel the Performance plan">
          <p>
            <strong>Cancel the Performance plan?</strong> Charges stop at once and you go back to the free plan. Fees already
            recorded this period still appear on your next Shopify invoice. You can approve the plan again at any time.
          </p>
          <div className="bx-row" style={{ gap: 8 }}>
            <Button variant="danger" onClick={cancel}>
              Yes, cancel the plan
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Keep the plan
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" loading={busy} onClick={() => setConfirming(true)}>
          Cancel plan
        </Button>
      )}
    </div>
  );
}
