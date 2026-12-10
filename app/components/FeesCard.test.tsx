import { MemoryRouter } from "react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { periodSummary } from "../lib/billing-report";
import { FeesCard } from "./FeesCard";

const html = (period = periodSummary(null)) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <FeesCard period={period} />
    </MemoryRouter>,
  );

describe("FeesCard", () => {
  test("a new period shows no fees, all free orders and a link to the log", () => {
    const out = html();
    expect(out).toContain("$0.00");
    expect(out).toContain("10 of 10");
    expect(out).toContain("$49.00 left before the $49.00 monthly limit");
    expect(out).toContain('href="/app/plans/billing"');
  });

  test("shows fees and free orders used so far", () => {
    const out = html(periodSummary({ salesCents: 90_000, feeCents: 900, orders: 14, capHit: false }));
    expect(out).toContain("$9.00");
    expect(out).toContain("0 of 10");
    expect(out).toContain("$40.00 left before");
    expect(out).toContain("14 paid orders with bundles");
  });

  test("says so when the monthly limit is reached", () => {
    const out = html(periodSummary({ salesCents: 900_000, feeCents: 4_900, orders: 80, capHit: true }));
    expect(out).toContain("Limit of $49.00 reached: the rest of this period is free");
  });
});
