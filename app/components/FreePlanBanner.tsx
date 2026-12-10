import { useEffect } from "react";
import { useFetcher } from "react-router";
import { Button, Card, Notice } from "./ui/ui";
import { PERIOD_CAP_CENTS, formatUsd } from "../lib/billing-fee";
import type { FreePlan } from "../lib/free-plan";

/** How the free plan reads at each point: what the merchant is told and how loudly. */
function copyFor(plan: FreePlan): { tone: "calm" | "warn" | "bad"; title: string; text: string } {
  const cap = formatUsd(PERIOD_CAP_CENTS);
  switch (plan.stage) {
    case "used-up":
      return {
        tone: "bad",
        title: "Your free orders are used up. Offers are paused.",
        text: `Approve the Performance plan and your offers turn back on straight away. Approving costs nothing now; after the free orders you pay only when bundles sell, never more than ${cap} a month.`,
      };
    case "low":
      return {
        tone: "warn",
        title: `Only ${plan.left} free bundle order${plan.left === 1 ? "" : "s"} left this month`,
        text: `Approve the Performance plan now so your offers keep running without a pause. Nothing is charged to approve.`,
      };
    default:
      return {
        tone: "calm",
        title: "You're on the free plan",
        text: `Your first ${plan.limit} bundle orders each month are free. Approve the Performance plan any time, even now, so offers never pause: nothing is charged until the free orders are used, then you pay only when bundles sell, never more than ${cap} a month.`,
      };
  }
}

/** The progress bar and count for the free orders used this month. */
export function FreePlanMeter({ plan }: { plan: FreePlan }) {
  const { tone } = copyFor(plan);
  return (
    <div className={`bx-free-meter bx-free-meter--${tone}`}>
      <div className="bx-free-track" role="progressbar" aria-label="Free bundle orders used this month" aria-valuemin={0} aria-valuemax={plan.limit} aria-valuenow={plan.used}>
        <i style={{ width: `${plan.percent}%` }} />
      </div>
      <span className="bx-free-count">
        <strong>{plan.used}</strong> of {plan.limit} free orders used
      </span>
    </div>
  );
}

/** Sends the merchant to Shopify's own approval page for the plan. Used by every place that offers the plan. */
export function useApprovePlan() {
  const fetcher = useFetcher<{ url: string | null; error: string }>();
  useEffect(() => {
    // The approval page belongs to Shopify, so it opens in the top window, not inside the app's frame.
    if (fetcher.data?.url) window.open(fetcher.data.url, "_top");
  }, [fetcher.data]);
  return {
    approve: () => fetcher.submit({ intent: "subscribe" }, { method: "post", action: "/app/plans" }),
    loading: fetcher.state !== "idle",
    error: fetcher.data?.error ?? "",
  };
}

/** Home's free-plan card: where the store stands on its 10 free orders, with the way to approve the plan. */
export function FreePlanBanner({ plan }: { plan: FreePlan }) {
  const { approve, loading, error } = useApprovePlan();
  const { tone, title, text } = copyFor(plan);
  return (
    <Card index={0}>
      <section className={`bx-free bx-free--${tone}`} aria-label="Free plan">
        <div className="bx-free-top">
          <div className="bx-free-copy">
            <strong>{title}</strong>
            <p>{text}</p>
          </div>
          <Button variant="primary" loading={loading} onClick={approve}>
            Approve the Performance plan
          </Button>
        </div>
        <FreePlanMeter plan={plan} />
      </section>
      {error && (
        <Notice tone="bad" title="The plan could not be started">
          {error}
        </Notice>
      )}
    </Card>
  );
}
