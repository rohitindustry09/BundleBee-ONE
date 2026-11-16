import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { gql, MAX_RETRIES } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A response is made fresh for every call, because a response's body can only be read once. */
const reply = (body: unknown) => () => new Response(JSON.stringify(body));
const throttled = reply({ errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }] });

function admin(responses: (() => Response)[]) {
  let calls = 0;
  const client: AdminGraphql = { graphql: async () => responses[Math.min(calls++, responses.length - 1)]!() };
  return { client, calls: () => calls };
}

describe("gql", () => {
  test("returns the data of a good response", async () => {
    const { client } = admin([reply({ data: { shop: { name: "A" } } })]);
    expect(await gql(client, "query")).toEqual({ shop: { name: "A" } });
  });

  test("tries again after a rate limit and returns the later good answer", async () => {
    const { client, calls } = admin([throttled, throttled, reply({ data: { ok: true } })]);
    const result = gql(client, "query");
    await vi.runAllTimersAsync();
    expect(await result).toEqual({ ok: true });
    expect(calls()).toBe(3);
  });

  test("waits longer each time", async () => {
    const { client } = admin([throttled, throttled, reply({ data: {} })]);
    const spy = vi.spyOn(globalThis, "setTimeout");
    const result = gql(client, "query");
    await vi.runAllTimersAsync();
    await result;
    expect(spy.mock.calls.map((call) => call[1])).toEqual([500, 1000]);
  });

  test("gives up after the last retry and says what Shopify said", async () => {
    const { client, calls } = admin([throttled]);
    const result = gql(client, "query").catch((error: Error) => error);
    await vi.runAllTimersAsync();
    expect((await result as Error).message).toBe("Throttled");
    expect(calls()).toBe(MAX_RETRIES + 1);
  });

  test("does not retry an error that is not a rate limit", async () => {
    const { client, calls } = admin([reply({ errors: [{ message: "Access denied" }] })]);
    await expect(gql(client, "query")).rejects.toThrow("Access denied");
    expect(calls()).toBe(1);
  });

  test("turns a mutation's user errors into one plain error", async () => {
    const { client } = admin([reply({ data: { thing: { userErrors: [{ message: "Bad" }, { message: "Worse" }] } } })]);
    await expect(gql(client, "mutation", {}, "thing")).rejects.toThrow("Bad; Worse");
  });
});
