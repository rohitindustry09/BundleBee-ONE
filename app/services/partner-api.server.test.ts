import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { clearSubscriptionCache, fetchActiveSubscription, forgetSubscription, partnerConfigured } from "./partner-api.server";

const env = { SHOPIFY_PARTNER_ORG_ID: "777", SHOPIFY_PARTNER_API_ACCESS_TOKEN: "prtapi_secret_token", SHOPIFY_APP_GID: "gid://shopify/App/42" };
const shop = "gid://shopify/Shop/1";
const subscription = { billingPeriod: "EVERY_30_DAYS", items: [] };

const answer = (body: unknown, init: { ok?: boolean; status?: number } = {}) =>
  vi.fn(async () => ({ ok: init.ok ?? true, status: init.status ?? 200, json: async () => body }) as Response);

beforeEach(() => clearSubscriptionCache());
afterEach(() => vi.restoreAllMocks());

describe("partnerConfigured", () => {
  test("is true only when all three settings are there", () => {
    expect(partnerConfigured(env)).toBe(true);
    expect(partnerConfigured({ ...env, SHOPIFY_APP_GID: "" })).toBe(false);
    expect(partnerConfigured({ ...env, SHOPIFY_PARTNER_API_ACCESS_TOKEN: undefined })).toBe(false);
    expect(partnerConfigured({})).toBe(false);
  });
});

describe("fetchActiveSubscription", () => {
  test("asks the Partner API for the shop's subscription to this app", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    expect(await fetchActiveSubscription(shop, { fetchFn, env })).toEqual(subscription);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://partners.shopify.com/777/api/2026-07/graphql.json");
    expect((init.headers as Record<string, string>)["X-Shopify-Access-Token"]).toBe("prtapi_secret_token");
    const body = JSON.parse(String(init.body)) as { query: string; variables: unknown };
    // the activeSubscription query takes gid://shopify/... and answers "Use 'shopify' instead" to gid://partners/...
    expect(body.variables).toEqual({ appId: "gid://shopify/App/42", shopId: "gid://shopify/Shop/1" });
    expect(body.query).toContain("activeSubscription");
  });

  test("settings pasted with spaces, a line break or quote marks still work", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    const pasted = {
      SHOPIFY_PARTNER_ORG_ID: " 777\n",
      SHOPIFY_PARTNER_API_ACCESS_TOKEN: '  "prtapi_secret_token" \r\n',
      SHOPIFY_APP_GID: "'gid://shopify/App/42'",
    };
    expect(partnerConfigured(pasted)).toBe(true);
    await fetchActiveSubscription(shop, { fetchFn, env: pasted });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://partners.shopify.com/777/api/2026-07/graphql.json");
    expect((init.headers as Record<string, string>)["X-Shopify-Access-Token"]).toBe("prtapi_secret_token");
    expect(JSON.parse(String(init.body)).variables.appId).toBe("gid://shopify/App/42");
  });

  test("ids written gid://partners/... (the form the Explorer's app query uses) are sent as gid://shopify/...", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    await fetchActiveSubscription("gid://partners/Shop/9", { fetchFn, env: { ...env, SHOPIFY_APP_GID: "gid://partners/App/42" } });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).variables).toEqual({ appId: "gid://shopify/App/42", shopId: "gid://shopify/Shop/9" });
  });

  test("ids already written gid://shopify/... are sent as they are", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    await fetchActiveSubscription("gid://shopify/Shop/9", { fetchFn, env });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).variables).toEqual({ appId: "gid://shopify/App/42", shopId: "gid://shopify/Shop/9" });
  });

  test("a setting that is only spaces or empty quotes counts as missing", () => {
    expect(partnerConfigured({ ...env, SHOPIFY_APP_GID: "   " })).toBe(false);
    expect(partnerConfigured({ ...env, SHOPIFY_PARTNER_API_ACCESS_TOKEN: '""' })).toBe(false);
  });

  test("writes one line saying how Shopify's answer was read, only when that answer changes, and never the token", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const tiered = { billingPeriod: "EVERY_30_DAYS", items: [{ handle: "bundle_fee", price: { __typename: "TieredPrice", active: true } }] };
    await fetchActiveSubscription(shop, { fetchFn: answer({ data: { activeSubscription: tiered } }), env });
    forgetSubscription(shop);
    await fetchActiveSubscription(shop, { fetchFn: answer({ data: { activeSubscription: tiered } }), env });
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(line).toContain(shop);
    expect(line).toContain("plan read as performance");
    expect(line).not.toContain("prtapi_secret_token");
    forgetSubscription(shop);
    await fetchActiveSubscription(shop, { fetchFn: answer({ data: { activeSubscription: null } }), env });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[1][0])).toContain("no subscription");
  });

  test("a shop with no subscription is null, which is the free plan", async () => {
    const fetchFn = answer({ data: { activeSubscription: null } });
    expect(await fetchActiveSubscription(shop, { fetchFn, env })).toBeNull();
  });

  test("a failed or throttled request throws, so a paying store is never taken for a free one", async () => {
    await expect(fetchActiveSubscription(shop, { fetchFn: answer({}, { ok: false, status: 429 }), env })).rejects.toThrow("429");
    await expect(fetchActiveSubscription(shop, { fetchFn: answer({ errors: [{ message: "boom" }] }), env })).rejects.toThrow("boom");
  });

  test("an error never repeats the access token", async () => {
    const failing = vi.fn(async () => {
      throw new Error("network down prtapi_secret_token");
    });
    await expect(fetchActiveSubscription(shop, { fetchFn: failing as unknown as typeof fetch, env })).rejects.toThrow(/Partner API/);
    await expect(fetchActiveSubscription(shop, { fetchFn: failing as unknown as typeof fetch, env })).rejects.not.toThrow(/prtapi_secret_token/);
  });

  test("throws a clear error when the settings are missing", async () => {
    await expect(fetchActiveSubscription(shop, { fetchFn: answer({}), env: {} })).rejects.toThrow("SHOPIFY_PARTNER_ORG_ID");
  });

  test("keeps a confirmed subscription for five minutes, then asks again", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    let now = 1_000_000;
    const options = { fetchFn, env, now: () => now };
    await fetchActiveSubscription(shop, options);
    now += 4 * 60_000;
    await fetchActiveSubscription(shop, options);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    now += 2 * 60_000;
    await fetchActiveSubscription(shop, options);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  test("never keeps a 'no subscription' answer, so a plan approved a moment ago shows at once", async () => {
    const fetchFn = answer({ data: { activeSubscription: null } });
    await fetchActiveSubscription(shop, { fetchFn, env });
    await fetchActiveSubscription(shop, { fetchFn, env });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  test("forgetSubscription makes the next read ask Shopify", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    await fetchActiveSubscription(shop, { fetchFn, env });
    forgetSubscription(shop);
    await fetchActiveSubscription(shop, { fetchFn, env });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  test("keeps each shop's answer apart", async () => {
    const fetchFn = answer({ data: { activeSubscription: subscription } });
    await fetchActiveSubscription(shop, { fetchFn, env });
    await fetchActiveSubscription("gid://shopify/Shop/2", { fetchFn, env });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
