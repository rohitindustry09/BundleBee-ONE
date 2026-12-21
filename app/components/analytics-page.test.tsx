import { cleanup, fireEvent, render as mount, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, createStaticHandler, createStaticRouter, RouterProvider, StaticRouterProvider } from "react-router";
import type { StaticHandlerContext } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("../shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: "a.myshopify.com" } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../db.server", () => ({ default: {} }));
vi.mock("../services/billing-status.server", () => ({ shopCurrency: async () => "USD" }));
vi.mock("../services/offers.server", () => ({ getOffers: async () => ({ v: 2, offers: [] }) }));

import Analytics from "../routes/app.analytics";

const OFFER = { id: "a", title: "Buy 3, save 10%", type: "quantity" };

// One rupee was $0.0108 when this order came in, so its $49.00 of bundle sales was ₹4,537.04.
const rupeeOrder = {
  createdAt: "2026-12-05T10:00:00.000Z",
  bundleCents: 4_900,
  orderCents: 10_800,
  feeCents: 49,
  creditedCents: 0,
  byOffer: '{"a":4900}',
  currency: "INR",
  rateToUsd: 0.0108,
};
const dollarOrder = { ...rupeeOrder, currency: "USD", rateToUsd: 1 };

const base = { now: "2026-12-09T15:30:00.000Z", truncated: false, traffic: [], events: [rupeeOrder], offers: [OFFER], currency: "INR" };

async function render(data: typeof base) {
  const handler = createStaticHandler([{ path: "/", loader: () => data, Component: Analytics }]);
  const context = (await handler.query(new Request("http://localhost/"))) as StaticHandlerContext;
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(<StaticRouterProvider router={router} context={context} hydrate={false} />);
}

describe("the Analytics page for a store selling in rupees", () => {
  test("shows the sales in rupees, as the store sold them, with no line about it on the page", async () => {
    const page = await render(base);
    expect(page).toContain("₹4,537.04");
    expect(page).not.toContain("$49.00");
    expect(page).not.toContain("Amounts are in INR");
  });

  test("explains the fees in the Fees card's hint, where someone who wonders will look", async () => {
    const page = await render(base);
    expect(page).toContain(
      'title="What BundleBee charged for these orders, after refund credits. Fees are charged in US dollars, so they are shown here converted to INR at the rate of each order."',
    );
  });

  test("offers a switch for the amounts, set to the store's currency to begin with", async () => {
    const page = await render(base);
    expect(page).toContain('aria-label="Show amounts in"');
    expect(page).toContain("Store currency (INR)");
    expect(page).not.toContain("US dollars (USD)");
  });

  test("shows the offers table and the fees in rupees too", async () => {
    const page = await render(base);
    // The $0.49 fee is ₹45.37 at the order's rate.
    expect(page).toContain("₹45.37");
    expect(page.match(/₹4,537\.04/g)?.length).toBeGreaterThan(2);
  });

  test("a store with no orders yet shows rupee zeros, not dollar zeros", async () => {
    const page = await render({ ...base, events: [] });
    expect(page).toContain("₹0.00");
    expect(page).not.toContain("$0.00");
    expect(page).toContain("Store currency (INR)");
  });
});

describe("switching the amounts", () => {
  afterEach(cleanup);

  const open = () => fireEvent.click(screen.getByRole("button", { name: "Show amounts in" }));

  test("to US dollars shows the dollar figures, and back to the store's currency shows rupees again", async () => {
    mount(<RouterProvider router={createMemoryRouter([{ path: "/", loader: () => base, Component: Analytics }])} />);
    expect((await screen.findAllByText("₹4,537.04")).length).toBeGreaterThan(0);

    open();
    fireEvent.click(screen.getByRole("option", { name: "US dollars (USD)" }));
    expect(screen.queryAllByText("₹4,537.04")).toHaveLength(0);
    expect(screen.getAllByText("$49.00").length).toBeGreaterThan(0);
    // Fees are in dollars already, so there is nothing to explain.
    expect(screen.queryByTitle(/Fees are charged in US dollars/)).toBeNull();

    open();
    fireEvent.click(screen.getByRole("option", { name: "Store currency (INR)" }));
    expect(screen.getAllByText("₹4,537.04").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("$49.00")).toHaveLength(0);
    expect(screen.getByTitle(/Fees are charged in US dollars/)).toBeTruthy();
  });
});

describe("the Analytics page for a store selling in dollars", () => {
  test("shows dollars only, with no switch and no note about a currency", async () => {
    const page = await render({ ...base, currency: "USD", events: [dollarOrder] });
    expect(page).toContain("$49.00");
    expect(page).not.toContain("Show amounts in");
    expect(page).not.toContain("Amounts are in");
    expect(page).not.toContain("Fees are charged in US dollars");
  });
});

describe("the Analytics page for orders in more than one currency", () => {
  test("stays in dollars rather than add rupees to dollars, and says why", async () => {
    const page = await render({ ...base, events: [rupeeOrder, { ...dollarOrder, createdAt: "2026-12-06T10:00:00.000Z" }] });
    expect(page).not.toContain("Show amounts in");
    expect(page).not.toContain("₹");
    expect(page).toContain("placed in more than one currency");
    // $49.00 and $49.00.
    expect(page).toContain("$98.00");
  });
});
