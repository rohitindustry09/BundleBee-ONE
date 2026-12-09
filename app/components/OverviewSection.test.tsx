import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { overviewStats } from "../lib/overview";
import { OverviewSection, Sparkline } from "./OverviewSection";

const NOW = new Date("2026-12-09T12:00:00Z");
const html = (props: Partial<Parameters<typeof OverviewSection>[0]> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <OverviewSection stats={overviewStats([], "7d", NOW)} range="7d" widget="disabled" {...props} />
    </MemoryRouter>,
  );

describe("OverviewSection", () => {
  test("shows the four numbers, the ranges and the widget state", () => {
    const out = html();
    for (const text of ["Overview", "Store widget is disabled", "Bundle sales", "Average order value", "Orders with bundles", "Share of revenue", "24 hours", "7 days", "30 days", "All time", "View full analytics"]) {
      expect(out).toContain(text);
    }
    expect(out).toContain("$0.00");
    expect(out).toContain("0%");
  });

  test("marks the chosen range and links the others", () => {
    const out = html({ range: "30d" });
    expect(out).toMatch(/href="\/\?range=24h"/);
    expect(out).toMatch(/class="is-on"[^>]*aria-current="true"[^>]*>30 days/);
  });

  test("says when the widget is on", () => {
    expect(html({ widget: "enabled" })).toContain("Store widget is enabled");
  });

  test("shows real numbers", () => {
    const stats = overviewStats([{ createdAt: new Date("2026-12-09T10:00:00Z"), bundleCents: 12_345, orderCents: 20_000 }], "7d", NOW);
    const out = html({ stats });
    expect(out).toContain("$123.45");
    expect(out).toContain("$200.00");
    expect(out).toContain("100%");
  });
});

describe("Sparkline", () => {
  test("is a flat line for no data and a line that rises for growing data", () => {
    expect(renderToStaticMarkup(<Sparkline values={[0, 0, 0]} />)).toContain("0.0,26.0 60.0,26.0 120.0,26.0");
    expect(renderToStaticMarkup(<Sparkline values={[0, 5]} />)).toContain("0.0,26.0 120.0,2.0");
  });
});
