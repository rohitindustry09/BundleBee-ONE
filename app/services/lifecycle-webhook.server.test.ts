import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { authenticateLifecycleWebhook, hmacMatches } from "./lifecycle-webhook.server";

const SECRET = "test-secret";
const sign = (body: string, secret = SECRET) =>
  createHmac("sha256", secret).update(body, "utf8").digest("base64");

const request = (body: string, headers: Record<string, string>, method = "POST"): Request =>
  new Request("https://app.test/webhooks/x", {
    method,
    headers,
    ...(method === "POST" ? { body } : {}),
  });

const good = (body = "{}") => ({
  "X-Shopify-Hmac-Sha256": sign(body),
  "X-Shopify-Shop-Domain": "Gone.myshopify.com",
  "X-Shopify-Topic": "app/uninstalled",
});

describe("hmacMatches", () => {
  test("accepts the signature made with the secret and nothing else", () => {
    expect(hmacMatches("{}", sign("{}"), SECRET)).toBe(true);
    expect(hmacMatches("{}", sign("{}", "other"), SECRET)).toBe(false);
    expect(hmacMatches("{ }", sign("{}"), SECRET)).toBe(false);
    expect(hmacMatches("{}", null, SECRET)).toBe(false);
    expect(hmacMatches("{}", "not base64!", SECRET)).toBe(false);
  });

  test("never accepts anything when there is no secret", () => {
    expect(hmacMatches("{}", sign("{}", ""), "")).toBe(false);
  });
});

describe("authenticateLifecycleWebhook", () => {
  test("gives the shop and the topic for a signed webhook, with no store login needed", async () => {
    const result = await authenticateLifecycleWebhook(request("{}", good()), SECRET);
    expect(result).toEqual({ shop: "gone.myshopify.com", topic: "APP_UNINSTALLED" });
  });

  test("names compliance topics the way the library does", async () => {
    const headers = { ...good(), "X-Shopify-Topic": "shop/redact" };
    expect((await authenticateLifecycleWebhook(request("{}", headers), SECRET)).topic).toBe("SHOP_REDACT");
  });

  test("answers 401 for a bad signature", async () => {
    const headers = { ...good(), "X-Shopify-Hmac-Sha256": "AAAA" };
    await expect(authenticateLifecycleWebhook(request("{}", headers), SECRET)).rejects.toMatchObject({ status: 401 });
  });

  test("answers 405 to anything but POST", async () => {
    await expect(authenticateLifecycleWebhook(request("", good(), "GET"), SECRET)).rejects.toMatchObject({ status: 405 });
  });

  test("answers 400 when the shop or the topic is missing or not a store address", async () => {
    for (const change of [{ "X-Shopify-Shop-Domain": "evil.example.com" }, { "X-Shopify-Topic": "" }]) {
      await expect(
        authenticateLifecycleWebhook(request("{}", { ...good(), ...change }), SECRET),
      ).rejects.toMatchObject({ status: 400 });
    }
  });
});
