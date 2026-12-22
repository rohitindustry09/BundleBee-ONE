import { renderToStaticMarkup } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";
import type { StaticHandlerContext } from "react-router";
import { describe, expect, test, vi } from "vitest";

vi.mock("../shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: "a.myshopify.com" } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../db.server", () => ({ default: {} }));
vi.mock("../services/billing-status.server", () => ({ DEV_STORES_FREE: false, syncBilling: async () => "pending", shopCurrency: async () => "USD" }));
vi.mock("../services/exchange-rate.server", () => ({ tryRateToUsd: async () => 1 }));
vi.mock("../services/offers.server", () => ({ getOffers: async () => ({ v: 2, offers: [] }) }));

import Plans from "../routes/app.plans";

const base = {
  status: "active",
  plan: "performance",
  devStoresFree: false,
  ended: null as { plan: string; at: string } | null,
  currency: "USD",
  rate: 1 as number | null,
  period: { feeCents: 1_200, capLeftCents: 3_700, capHit: false, freeLeft: 0 },
  free: null,
  ordersThisPeriod: 14,
  bundleSalesThisPeriod: 120_000,
  offers: [{ id: "q1", title: "Buy 4, save 20%", cents: 120_000, share: 1 }],
};

async function render(data: typeof base) {
  const handler = createStaticHandler([{ path: "/", loader: () => data, Component: Plans }]);
  const context = (await handler.query(new Request("http://localhost/"))) as StaticHandlerContext;
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(<StaticRouterProvider router={router} context={context} hydrate={false} />);
}

describe("the Plans page for a store selling in dollars", () => {
  test("shows dollars only: no second currency and no notice about one", async () => {
    const page = await render(base);
    expect(page).not.toContain("about ");
    expect(page).not.toContain("Your store sells in");
    expect(page).not.toContain("ExchangeRate-API");
    expect(page).toContain('value="3000"');
    expect(page).toContain("$12.00");
  });
});

describe("the Plans page for a store whose plan has ended", () => {
  const free = { freeLeft: 10, used: 0, paused: false } as unknown as typeof base.free;
  const gone = { ...base, status: "inactive", plan: "free", period: { ...base.period, feeCents: 0, capLeftCents: 4_900, freeLeft: 10 }, free, ordersThisPeriod: 0, bundleSalesThisPeriod: 0, offers: [] };

  test("says which plan ended and on which day", async () => {
    const page = await render({ ...gone, ended: { plan: "performance", at: "2026-12-21T18:40:00.000Z" } });
    expect(page).toContain("Plan ended");
    expect(page).toContain("Your Performance plan ended on 21 Dec 2026, when the app was uninstalled.");
    expect(page).toContain("Choose a plan");
  });

  test("keeps the plain wording when the day is not known", async () => {
    const page = await render({ ...gone, ended: null });
    expect(page).toContain("Plan ended");
    expect(page).toContain("Nothing is charged. You&#x27;re on the free plan; choose a plan again whenever you like.");
    expect(page).not.toContain("when the app was uninstalled");
  });
});

describe("the Plans page for a store selling in rupees", () => {
  // One rupee is $0.0108.
  const inr = { ...base, currency: "INR", rate: 0.0108 };

  test("explains that billing is in dollars and shows today's rate", async () => {
    const page = await render(inr);
    expect(page).toContain("Your store sells in INR");
    expect(page).toContain("Every order counts, in any currency");
    expect(page).toContain("Plan prices are set in US dollars; Shopify shows them to you in your billing currency");
    expect(page).toContain("1 INR is about $0.0108");
  });

  test("shows the amount in rupees next to the dollar figure, for money and for the limits", async () => {
    const page = await render(inr);
    // $1,200.00 of bundle sales is about 111,111.11 rupees; the $49 limit about 4,537.04; the $5 limit about 462.96.
    expect(page).toContain("$1,200.00");
    expect(page).toContain("about ₹1,11,111.11");
    expect(page).toContain("about ₹4,537.04");
    expect(page).toContain("about ₹462.96");
  });

  test("puts the rupee amount first and the dollar price after it, in the price table", async () => {
    const page = await render(inr);
    expect(page.indexOf("about ₹462.96")).toBeGreaterThan(-1);
    expect(page.indexOf("about ₹462.96")).toBeLessThan(page.indexOf("$5.00"));
    expect(page.indexOf("about ₹4,537.04")).toBeLessThan(page.indexOf("$49.00"));
  });

  test("the estimate box is in rupees, in round numbers, with the rupee sign", async () => {
    const page = await render(inr);
    expect(page).toContain("₹</i>");
    expect(page).toContain('value="200000"');
    expect(page).toContain('step="50000"');
  });

  test("credits the exchange-rate sources, since the amounts depend on them", async () => {
    expect(await render(inr)).toContain("European Central Bank and ExchangeRate-API");
  });
});

describe("the Plans page when today's rate could not be loaded", () => {
  test("still shows every dollar amount, says why there is no second currency, and invents nothing", async () => {
    const page = await render({ ...base, currency: "INR", rate: null });
    expect(page).toContain("Your store sells in INR");
    expect(page).toContain("could not be loaded");
    expect(page).toContain("Shopify shows them to you in your billing currency");
    expect(page).toContain("$12.00");
    expect(page).not.toContain("about ₹");
    expect(page).toContain('value="3000"');
  });
});
