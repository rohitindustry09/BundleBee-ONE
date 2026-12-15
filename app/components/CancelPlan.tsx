import { useEffect } from "react";
import { useFetcher } from "react-router";

const MODAL_ID = "bx-cancel-plan";

/**
 * Lets a merchant on the Performance plan go back to the free plan without uninstalling. The button opens
 * Shopify's own confirmation dialog, since fees already recorded this period still appear on the next
 * Shopify invoice. The dialog stays open while the plan is being cancelled and shows why if Shopify refuses.
 */
export function CancelPlan() {
  const fetcher = useFetcher<{ url: string | null; error: string }>();
  const busy = fetcher.state !== "idle";
  const error = fetcher.data?.error ?? "";

  useEffect(() => {
    // A cancelled plan makes the page read the free plan again, which removes this button; closing the dialog first
    // keeps Shopify's overlay from being left behind.
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error && typeof shopify !== "undefined") {
      void shopify.modal.hide(MODAL_ID);
    }
  }, [fetcher.state, fetcher.data]);

  const cancel = () => fetcher.submit({ intent: "cancel" }, { method: "post", action: "/app/plans" });

  return (
    <>
      <s-button variant="secondary" command="--show" commandFor={MODAL_ID}>
        Cancel plan
      </s-button>
      <s-modal id={MODAL_ID} heading="Cancel the Performance plan?">
        <s-stack gap="base">
          {error && <s-banner tone="critical">{error}</s-banner>}
          <s-paragraph>
            Charges stop at once and you go back to the free plan. Fees already recorded this period still appear on your next
            Shopify invoice. You can approve the plan again at any time.
          </s-paragraph>
        </s-stack>
        <s-button slot="primary-action" variant="primary" tone="critical" loading={busy || undefined} onClick={cancel}>
          Yes, cancel the plan
        </s-button>
        <s-button slot="secondary-actions" command="--hide" commandFor={MODAL_ID} disabled={busy || undefined}>
          Keep the plan
        </s-button>
      </s-modal>
    </>
  );
}
