import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { AnalyticsFunnel } from "./AnalyticsFunnel";

describe("AnalyticsFunnel", () => {
  const steps = [
    { label: "Offer views", value: 1200, rate: null, width: 1 },
    { label: "Used an offer", value: 300, rate: 0.25, width: 0.25 },
  ];

  test("shows each step with its number, and the rate from the step before", () => {
    const html = renderToStaticMarkup(<AnalyticsFunnel steps={steps} />);
    expect(html).toContain("Offer views");
    expect(html).toContain("1,200");
    expect(html).toContain("25% of the step before");
    expect(html).toContain("scaleX(0.25)");
  });

  test("the first step has no rate line text", () => {
    const html = renderToStaticMarkup(<AnalyticsFunnel steps={steps.slice(0, 1)} />);
    expect(html).not.toContain("of the step before");
  });

  test("is an ordered list a screen reader can walk through", () => {
    expect(renderToStaticMarkup(<AnalyticsFunnel steps={steps} />)).toMatch(/<ol[^>]*aria-label="Funnel/);
  });
});
