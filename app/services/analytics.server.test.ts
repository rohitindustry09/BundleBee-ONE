import { describe, expect, test } from "vitest";
import { cleanOffers } from "../lib/offers";
import { getAnalytics, MAX_ORDERS, rowOf } from "./analytics.server";
import type { AdminGraphql } from "./admin.server";

const { offers } = cleanOffers({
  offers: [{ id: "q1", type: "quantity", title: "Buy more", productIds: ["gid://shopify/Product/1"], tiers: [{ quantity: 2, kind: "percent", value: 10 }] }],
});

const order = (id: string, total: string, ...allocations: [string, string][]) => ({
  id,
  currentTotalPriceSet: { shopMoney: { amount: total } },
  lineItems: {
    nodes: [
      {
        discountAllocations: allocations.map(([title, amount]) => ({
          allocatedAmountSet: { shopMoney: { amount } },
          discountApplication: { title },
        })),
      },
    ],
  },
});

/** A pretend store with `count` orders, handed out a page at a time like Shopify does. */
function store(count: number, options: { fail?: boolean; message?: string } = {}) {
  const queries: Record<string, unknown>[] = [];
  const admin: AdminGraphql = {
    graphql: async (_query, opts) => {
      queries.push(opts?.variables ?? {});
      if (options.fail) return new Response(JSON.stringify({ errors: [{ message: options.message ?? "Access denied for orders field." }] }));
      const start = Number((opts?.variables?.after as string | null)?.replace("c", "") ?? 0);
      const end = Math.min(count, start + 25);
      const nodes = Array.from({ length: end - start }, (_, i) => order(`o${start + i}`, "50.00", ["Buy 2, save 10%", "5.00"]));
      return new Response(JSON.stringify({ data: { orders: { pageInfo: { hasNextPage: end < count, endCursor: `c${end}` }, nodes } } }));
    },
  };
  return { admin, queries };
}

describe("rowOf", () => {
  test("adds up what one discount took off across lines, by its name", () => {
    const node = order("o1", "90.00", ["Buy 2, save 10%", "4.00"], ["Buy 2, save 10%", "6.50"], ["SUMMER", "3.00"]);
    expect(rowOf(node)).toEqual({
      id: "o1",
      total: 90,
      discounts: [
        { title: "Buy 2, save 10%", amount: 10.5 },
        { title: "SUMMER", amount: 3 },
      ],
    });
  });

  test("skips an allocation whose discount has no name (a code discount, for instance)", () => {
    const node = order("o1", "10.00");
    node.lineItems.nodes[0]!.discountAllocations.push({ allocatedAmountSet: { shopMoney: { amount: "1.00" } }, discountApplication: {} as { title: string } });
    expect(rowOf(node).discounts).toEqual([]);
  });
});

function worked(result: Awaited<ReturnType<typeof getAnalytics>>) {
  if (!("analytics" in result)) throw new Error("expected numbers, got " + JSON.stringify(result));
  return result;
}

describe("getAnalytics", () => {
  test("reads the recent orders and works the numbers out", async () => {
    const { admin } = store(30);
    const result = worked(await getAnalytics(admin, offers));
    expect(result.analytics.orders).toBe(30);
    expect(result.analytics.ordersWithOffers).toBe(30);
    expect(result.analytics.discountGiven).toBe(150);
    expect(result.sampled).toBe(false);
  });

  test("asks only for orders inside the period", async () => {
    const { admin, queries } = store(3);
    await getAnalytics(admin, offers, 7);
    expect(String(queries[0]!.query)).toMatch(/^created_at:>=\d{4}-\d{2}-\d{2}T/);
  });

  test("stops at the cap and says the numbers are for the newest orders only", async () => {
    const { admin } = store(MAX_ORDERS + 80);
    const result = worked(await getAnalytics(admin, offers));
    expect(result.analytics.orders).toBe(MAX_ORDERS);
    expect(result.sampled).toBe(true);
  });

  test("says it is blocked, not zeros, when orders cannot be read", async () => {
    const { admin } = store(5, { fail: true });
    expect(await getAnalytics(admin, offers)).toEqual({ blocked: "unknown" });
  });

  test("tells a missing protected customer data approval apart from other failures", async () => {
    const { admin } = store(5, { fail: true, message: "This app is not approved to access the Order object. See https://shopify.dev/docs/apps/launch/protected-customer-data" });
    expect(await getAnalytics(admin, offers)).toEqual({ blocked: "protected-data" });
  });
});
