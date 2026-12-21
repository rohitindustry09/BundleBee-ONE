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
  orderId: "gid://shopify/Order/1",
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

describe("the Recent orders feed", () => {
  // Newer, with no offer in it. The page was loaded on 9 December at 15:30 UTC.
  const later = { ...rupeeOrder, orderId: "gid://shopify/Order/2", createdAt: "2026-12-06T16:45:00.000Z", bundleCents: 0, byOffer: "{}" };
  const feedOf = (page: string) => {
    const start = page.indexOf('class="bx-feed"');
    return start === -1 ? "" : page.slice(start, page.indexOf("</ul>", start));
  };

  test("is a card of its own, with the newest order on top", async () => {
    const page = await render({ ...base, events: [rupeeOrder, later] });
    expect(page).toContain("Recent orders");
    const feed = feedOf(page);
    expect(feed.indexOf("16:45")).toBeGreaterThan(-1);
    expect(feed.indexOf("16:45")).toBeLessThan(feed.indexOf("10:00"));
  });

  test("gives each order's time and day, and the offer it held", async () => {
    const feed = feedOf(await render({ ...base, events: [rupeeOrder, later] }));
    expect(feed).toContain("16:45 UTC");
    expect(feed).toContain("Dec 6");
    expect(feed).toContain("Dec 5");
    expect(feed).toContain("Buy 3, save 10%");
    expect(feed).toContain("No bundle offer");
  });

  test("shows no prices in any currency", async () => {
    const feed = feedOf(await render({ ...base, events: [rupeeOrder, later] }));
    expect(feed).not.toMatch(/[$₹€£]/);
    expect(feed).not.toMatch(/\d[.,]\d{2}\b/);
  });

  test("says when a new order will appear, for a store with none yet", async () => {
    const page = await render({ ...base, events: [] });
    expect(page).toContain("Recent orders");
    expect(page).toContain("A new order appears here by itself");
    expect(feedOf(page)).toBe("");
  });

  test("lists only the latest fifteen", async () => {
    const many = Array.from({ length: 30 }, (_, index) => ({ ...rupeeOrder, orderId: `gid://shopify/Order/${100 + index}`, createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString() }));
    expect(feedOf(await render({ ...base, events: many })).match(/<li /g)).toHaveLength(15);
  });
});

describe("the Analytics chart for a store with no orders", () => {
  test("shows no price scale, whatever the currency", async () => {
    for (const currency of ["INR", "USD"]) {
      const page = await render({ ...base, currency, events: [] });
      const chart = page.slice(page.indexOf('class="bx-chart"'), page.indexOf("bx-chart-legend"));
      expect(chart).toContain("bx-chart-grid");
      expect(chart).not.toMatch(/bx-chart-tick[^>]*>[$₹]/);
    }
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
    const page = await render({ ...base, events: [rupeeOrder, { ...dollarOrder, orderId: "gid://shopify/Order/9", createdAt: "2026-12-06T10:00:00.000Z" }] });
    expect(page).not.toContain("Show amounts in");
    expect(page).not.toContain("₹");
    expect(page).toContain("placed in more than one currency");
    // $49.00 and $49.00.
    expect(page).toContain("$98.00");
  });
});
