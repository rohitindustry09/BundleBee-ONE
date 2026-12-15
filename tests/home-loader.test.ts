// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";

/**
 * The Home page needs about ten Shopify calls. Each takes a few hundred milliseconds from the server, so the page
 * must start every call that needs nothing from another at once, and wait for the slowest, not for the sum.
 */
const mocks = vi.hoisted(() => {
  const started: string[] = [];
  const open = new Map<string, () => void>();
  /** A call that stays open until the test lets it finish, so what started together can be seen. */
  const gate = <T>(name: string, value: T) => {
    started.push(name);
    return new Promise<T>((resolve) => open.set(name, () => resolve(value)));
  };
  return { started, open, gate, billingRead: vi.fn(), usageRead: vi.fn() };
});

vi.mock("../app/shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: "a.myshopify.com" } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../app/db.server", () => ({ default: { billingShop: { findUnique: mocks.billingRead }, billingUsage: { findUnique: mocks.usageRead } } }));
vi.mock("../app/services/themes.server", () => ({ listThemes: () => mocks.gate("themes", []) }));
vi.mock("../app/services/billing-status.server", () => ({ syncBilling: () => mocks.gate("billing", "pending") }));
vi.mock("../app/services/store-status.server", () => ({ getDiscountsStatus: () => mocks.gate("discount status", { state: "ACTIVE", timesUsed: 0, hasErrors: false }) }));
vi.mock("../app/services/offers.server", () => ({
  getOffersAndDiscountIds: () => mocks.gate("offers", { config: { v: 2, offers: [] }, discountIds: ["gid://shopify/DiscountAutomaticNode/1"] }),
  findStrayDiscounts: () => mocks.gate("stray discounts", []),
  listActiveDiscounts: () => mocks.gate("active discounts", []),
  fetchProductInfo: () => mocks.gate("product info", {}),
  storefrontProductIds: () => [],
  getDiscountIds: async () => [],
  getOffers: async () => ({ v: 2, offers: [] }),
  deleteAutomaticDiscount: async () => ({ ok: true }),
  removeStrayDiscounts: async () => 0,
}));

import { loader } from "../app/routes/app._index";

const run = () => loader({ request: new Request("https://app.test/app"), params: {}, context: {} } as never);
/** Lets every promise that can already move do so. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const finish = (...names: string[]) => names.forEach((name) => mocks.open.get(name)?.());

beforeEach(() => {
  mocks.started.length = 0;
  mocks.open.clear();
  mocks.billingRead.mockReset().mockResolvedValue({ status: "pending", periodStart: null });
  mocks.usageRead.mockReset().mockResolvedValue({ orders: 3 });
});

describe("the Home page loader", () => {
  test("starts the offers, the themes and the plan check together, before any of them finishes", async () => {
    const result = run();
    await settle();
    expect(mocks.started.sort()).toEqual(["billing", "offers", "themes"]);
    finish("offers", "themes", "billing");
    await settle();
    finish("discount status", "stray discounts", "active discounts", "product info");
    await result;
  });

  test("starts the four calls that need the discount ids together, as soon as the offers are known", async () => {
    const result = run();
    await settle();
    finish("offers");
    await settle();
    expect(mocks.started.slice(3).sort()).toEqual(["active discounts", "discount status", "product info", "stray discounts"]);
    finish("themes", "billing", "discount status", "stray discounts", "active discounts", "product info");
    await result;
  });

  test("reads the saved plan only after the plan was synced from Shopify", async () => {
    const result = run();
    await settle();
    finish("offers", "themes");
    await settle();
    finish("discount status", "stray discounts", "active discounts", "product info");
    await settle();
    expect(mocks.billingRead).not.toHaveBeenCalled();
    finish("billing");
    const data = await result;
    expect(mocks.billingRead).toHaveBeenCalledTimes(1);
    expect(data.free).not.toBeNull();
  });
});
