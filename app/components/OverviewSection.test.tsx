import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { overviewStats, RANGES } from "../lib/overview";
import type { OverviewRange } from "../lib/overview";
import { OverviewView, Sparkline } from "./OverviewSection";
import type { OverviewByRange } from "./OverviewSection";

const NOW = new Date("2026-12-09T12:00:00Z");
const noop = () => undefined;

const statsFor = (events: Parameters<typeof overviewStats>[0]): OverviewByRange =>
  Object.fromEntries(RANGES.map((range) => [range.id, overviewStats(events, range.id, NOW)])) as OverviewByRange;

const html = (props: Partial<Parameters<typeof OverviewView>[0]> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <OverviewView stats={statsFor([])} range="7d" onRange={noop} widget="disabled" {...props} />
    </MemoryRouter>,
  );

describe("OverviewView", () => {
  test("shows the four numbers, the range tabs and the widget state", () => {
    const out = html();
    for (const text of ["Overview", "Store widget is disabled", "Bundle sales", "Average order value", "Orders with bundles", "Share of revenue", "24 hours", "7 days", "30 days", "All time", "View full analytics"]) {
      expect(out).toContain(text);
    }
    expect(out).toContain("$0.00");
    expect(out).toContain("0%");
  });

  test("the range tabs are real tabs, with the chosen one selected", () => {
    const out = html({ range: "30d" });
    expect(out).toContain('role="tablist"');
    expect(out.match(/role="tab"/g)).toHaveLength(4);
    expect(out).toMatch(/aria-selected="true"[^>]*tabindex="0"[^>]*class="is-on"[^>]*>30 days/);
    expect(out.match(/aria-selected="false"/g)).toHaveLength(3);
  });

  test("shows each range's own numbers from the same data", () => {
    const stats = statsFor([
      { createdAt: new Date("2026-12-09T10:00:00Z"), bundleCents: 12_345, orderCents: 20_000 },
      { createdAt: new Date("2026-11-20T10:00:00Z"), bundleCents: 5_000, orderCents: 9_000 },
    ]);
    const week = html({ stats, range: "7d" });
    expect(week).toContain("$123.45");
    expect(week).not.toContain("$173.45");
    const all: OverviewRange = "all";
    expect(html({ stats, range: all })).toContain("$173.45");
  });

  test("shows placeholders, not zeros, while the numbers load", () => {
    const out = html({ stats: null });
    expect(out).toContain("bx-skel");
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain("$0.00");
  });

  test("says when the widget is on", () => {
    expect(html({ widget: "enabled" })).toContain("Store widget is enabled");
  });
});

describe("Sparkline", () => {
  test("is a flat line for no data and a line that rises for growing data", () => {
    expect(renderToStaticMarkup(<Sparkline values={[0, 0, 0]} />)).toContain("0.0,26.0 60.0,26.0 120.0,26.0");
    expect(renderToStaticMarkup(<Sparkline values={[0, 5]} />)).toContain("0.0,26.0 120.0,2.0");
  });
});
