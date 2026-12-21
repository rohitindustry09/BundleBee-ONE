import { beforeEach, describe, expect, test, vi } from "vitest";
import type { BillingEvent } from "../lib/billing-events";
import { clearTokenCache, sendBillingEvent } from "./app-events.server";

const env = { SHOPIFY_API_KEY: "client_id_1", SHOPIFY_API_SECRET: "shpss_client_secret" };
const event: BillingEvent = {
  shop_id: "gid://shopify/Shop/1",
  event_handle: "bundle_fee",
  timestamp: "2026-12-21T10:00:00.000Z",
  idempotency_key: "fee_abc",
  attributes: { value: 237 },
};

type Reply = { ok?: boolean; status?: number; body?: unknown };
/** A fetch that answers the token request and the event request from two scripts, in order. */
function script(token: Reply[], events: Reply[]) {
  const tokens = [...token];
  const posts = [...events];
  return vi.fn<typeof fetch>(async (url) => {
    const next = (String(url).endsWith("/auth/access_token") ? tokens : posts).shift() ?? { status: 500 };
    return { ok: next.ok ?? (next.status ?? 200) < 400, status: next.status ?? 200, json: async () => next.body ?? {} } as Response;
  });
}
const goodToken = { body: { access_token: "jwt_token_1", token_type: "Bearer" } };

beforeEach(() => clearTokenCache());

describe("sendBillingEvent", () => {
  test("gets a token with the app's own credentials, then posts the event with it", async () => {
    const fetchFn = script([goodToken], [{ status: 202, body: { success: true } }]);
    expect(await sendBillingEvent(event, { fetchFn: fetchFn, env })).toBe("fee_abc");
    const [tokenUrl, tokenInit] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(tokenUrl).toBe("https://api.shopify.com/auth/access_token");
    expect(JSON.parse(String(tokenInit.body))).toEqual({ client_id: "client_id_1", client_secret: "shpss_client_secret", grant_type: "client_credentials" });
    const [eventUrl, eventInit] = fetchFn.mock.calls[1] as unknown as [string, RequestInit];
    expect(eventUrl).toBe("https://api.shopify.com/app/2026-10/events");
    const headers = eventInit.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer jwt_token_1");
    expect(headers["User-Agent"]).toBeTruthy();
    expect(JSON.parse(String(eventInit.body))).toEqual(event);
  });

  test("sends a User-Agent with the token request too, which Shopify requires", async () => {
    const fetchFn = script([goodToken], [{ status: 202 }]);
    await sendBillingEvent(event, { fetchFn: fetchFn, env });
    const [, tokenInit] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect((tokenInit.headers as Record<string, string>)["User-Agent"]).toBeTruthy();
  });

  test("reuses the token until shortly before it expires", async () => {
    const fetchFn = script([goodToken, { body: { access_token: "jwt_token_2" } }], [{ status: 202 }, { status: 202 }, { status: 202 }]);
    let now = 5_000_000;
    const options = { fetchFn: fetchFn, env, now: () => now };
    await sendBillingEvent(event, options);
    now += 50 * 60_000;
    await sendBillingEvent(event, options);
    expect(fetchFn.mock.calls.filter(([url]) => String(url).endsWith("/auth/access_token"))).toHaveLength(1);
    now += 10 * 60_000;
    await sendBillingEvent(event, options);
    expect(fetchFn.mock.calls.filter(([url]) => String(url).endsWith("/auth/access_token"))).toHaveLength(2);
  });

  test("takes a new token and tries once more when Shopify says the token is no good", async () => {
    const fetchFn = script([goodToken, { body: { access_token: "jwt_token_2" } }], [{ status: 401 }, { status: 202 }]);
    expect(await sendBillingEvent(event, { fetchFn: fetchFn, env })).toBe("fee_abc");
    const lastInit = fetchFn.mock.calls[3]?.[1] as unknown as RequestInit;
    expect((lastInit.headers as Record<string, string>).Authorization).toBe("Bearer jwt_token_2");
  });

  test("throws when Shopify refuses the event, so the webhook is retried", async () => {
    const fetchFn = script([goodToken], [{ status: 500 }]);
    await expect(sendBillingEvent(event, { fetchFn: fetchFn, env })).rejects.toThrow("500");
  });

  test("throws when no token can be had, without repeating the secret", async () => {
    const fetchFn = script([{ status: 403, body: { message: "shpss_client_secret rejected" } }], []);
    const failure = sendBillingEvent(event, { fetchFn: fetchFn, env });
    await expect(failure).rejects.toThrow("403");
    await expect(failure).rejects.not.toThrow(/shpss_client_secret/);
  });

  test("throws a clear error when the app's credentials are not set", async () => {
    await expect(sendBillingEvent(event, { fetchFn: script([], []), env: {} })).rejects.toThrow("SHOPIFY_API_KEY");
  });
});
