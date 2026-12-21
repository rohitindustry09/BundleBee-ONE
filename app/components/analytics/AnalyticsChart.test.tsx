import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { AnalyticsChart } from "./AnalyticsChart";

const labels = ["Nov 22", "Nov 23", "Nov 24"];
const chart = (current: number[], extra: Partial<Parameters<typeof AnalyticsChart>[0]> = {}) =>
  renderToStaticMarkup(<AnalyticsChart kind="money" label="Bundle sales" current={current} compare={null} labels={labels} compareLabels={null} currentName="Nov 22 – Nov 24" compareName={null} {...extra} />);

describe("AnalyticsChart", () => {
  test("shows no price scale while there is nothing to plot, but keeps the dates and the flat line", () => {
    const markup = chart([0, 0, 0]);
    expect(markup).not.toContain("$");
    expect(markup).toContain("Nov 22");
    expect(markup).toContain("bx-chart-line");
  });

  test("shows no scale for an empty count or percentage either", () => {
    expect(chart([0, 0, 0], { kind: "count" })).not.toMatch(/>\d+</);
    expect(chart([0, 0, 0], { kind: "percent" })).not.toContain("%");
  });

  test("shows the scale once there is something to plot", () => {
    const markup = chart([0, 5_000, 0]);
    expect(markup).toContain("$80");
    expect(markup).toContain("$20");
  });

  test("shows the scale in the store's currency", () => {
    expect(chart([0, 500_000, 0], { currency: "INR" })).toContain("₹");
  });

  test("shows the scale when only the comparison period has something", () => {
    expect(chart([0, 0, 0], { compare: [0, 5_000, 0] })).toContain("$80");
  });
});
