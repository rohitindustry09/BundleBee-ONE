import { formatMetric } from "../../lib/analytics-format";
import type { FunnelStep } from "../../lib/analytics";

type Props = {
  steps: FunnelStep[];
};

/** Views, then using an offer, then adding to the cart, then ordering: how many shoppers each step keeps. */
export function AnalyticsFunnel({ steps }: Props) {
  return (
    <ol className="bx-an-funnel" aria-label="Funnel from offer views to bundle orders">
      {steps.map((step, index) => (
        <li key={step.label} className="bx-an-funnel-step">
          <div className="bx-an-funnel-head">
            <span className="bx-an-funnel-label">{step.label}</span>
            <strong className="bx-an-funnel-value">{formatMetric("count", step.value)}</strong>
          </div>
          <div className="bx-an-funnel-track" aria-hidden="true">
            <span className="bx-an-funnel-bar" style={{ transform: `scaleX(${step.width})`, animationDelay: `${index * 70}ms` }} />
          </div>
          <span className="bx-an-funnel-rate">{step.rate === null ? " " : `${formatMetric("percent", step.rate)} of the step before`}</span>
        </li>
      ))}
    </ol>
  );
}
