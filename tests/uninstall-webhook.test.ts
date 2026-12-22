import { beforeEach, describe, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => ({ billing: [] as { where: unknown; data: Record<string, unknown> }[], sessions: [] as unknown[] }));

vi.mock("../app/db.server", () => ({
  default: {
    session: { deleteMany: async (args: unknown) => void calls.sessions.push(args) },
    billingShop: { updateMany: async (args: { where: unknown; data: Record<string, unknown> }) => void calls.billing.push(args) },
  },
}));
vi.mock("../app/services/lifecycle-webhook.server", () => ({
  authenticateLifecycleWebhook: async () => ({ shop: "demo.myshopify.com", topic: "APP_UNINSTALLED" }),
}));

import { action } from "../app/routes/webhooks.app.uninstalled";

beforeEach(() => {
  calls.billing.length = 0;
  calls.sessions.length = 0;
});

describe("app uninstalled webhook", () => {
  test("marks the plan ended and clears the period, but keeps which plan it was", async () => {
    await action({ request: new Request("http://localhost/webhooks/app/uninstalled", { method: "POST" }), params: {}, context: {} } as never);
    expect(calls.sessions).toEqual([{ where: { shop: "demo.myshopify.com" } }]);
    expect(calls.billing).toHaveLength(1);
    expect(calls.billing[0].where).toEqual({ shop: "demo.myshopify.com" });
    expect(calls.billing[0].data).toMatchObject({ status: "inactive", subscriptionLineItemId: null, periodStart: null });
    // the plan stays, so the Plans page can say which plan ended; an inactive store is never charged whatever the plan says
    expect(calls.billing[0].data).not.toHaveProperty("plan");
  });
});
