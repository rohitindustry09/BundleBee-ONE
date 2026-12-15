import { describe, expect, test, vi } from "vitest";
import { cancelSubscription } from "./billing-shopify.server";
import type { AdminGraphql } from "./admin.server";

const adminReturning = (payload: unknown) => {
  const graphql = vi.fn(async () => ({ json: async () => payload }));
  return { admin: { graphql } as unknown as AdminGraphql, graphql };
};

describe("cancelSubscription", () => {
  test("asks Shopify to cancel the subscription without prorating", async () => {
    const { admin, graphql } = adminReturning({ data: { appSubscriptionCancel: { appSubscription: { id: "gid://shopify/AppSubscription/1" }, userErrors: [] } } });
    await cancelSubscription(admin, "gid://shopify/AppSubscription/1");
    expect(graphql).toHaveBeenCalledTimes(1);
    const [query, options] = graphql.mock.calls[0] as unknown as [string, { variables: { id: string } }];
    expect(query).toContain("appSubscriptionCancel");
    expect(query).toContain("prorate: false");
    expect(options.variables).toEqual({ id: "gid://shopify/AppSubscription/1" });
  });

  test("throws Shopify's reason when the cancellation is refused", async () => {
    const { admin } = adminReturning({ data: { appSubscriptionCancel: { appSubscription: null, userErrors: [{ field: ["id"], message: "Subscription is not active" }] } } });
    await expect(cancelSubscription(admin, "gid://shopify/AppSubscription/2")).rejects.toThrow("Subscription is not active");
  });
});
