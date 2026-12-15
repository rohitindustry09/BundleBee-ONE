import { afterEach, describe, expect, test, vi } from "vitest";
import { logAndUse } from "./fallback";

afterEach(() => vi.restoreAllMocks());

describe("logAndUse", () => {
  test("hands the stand-in value to the page so it still opens", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const rows = await Promise.reject(new Error("down")).catch(logAndUse("Could not read the orders", [] as string[]));
    expect(rows).toEqual([]);
  });

  test("writes what failed, and why, to the server log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cause = new Error("Shopify is slow");
    await Promise.reject(cause).catch(logAndUse("Could not read the plan for a.myshopify.com", null));
    expect(log).toHaveBeenCalledWith("Could not read the plan for a.myshopify.com", cause);
  });

  test("keeps a value that loaded fine as it is", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const value = await Promise.resolve(7).catch(logAndUse("unused", 0));
    expect(value).toBe(7);
    expect(log).not.toHaveBeenCalled();
  });
});
