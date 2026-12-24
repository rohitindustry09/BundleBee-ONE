import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("./frame", () => ({ isFramed: vi.fn() }));

import { clientLoader } from "../routes/_index/route";
import { isFramed } from "./frame";

const framed = vi.mocked(isFramed);
const serverLoader = vi.fn();
const run = () => clientLoader({ serverLoader } as never);

/** What the browser-side step throws when it sends the visitor somewhere. */
async function thrownRedirect(): Promise<Response> {
  try {
    await run();
  } catch (thrown) {
    return thrown as Response;
  }
  throw new Error("expected a redirect to be thrown");
}

beforeEach(() => {
  framed.mockReset();
  serverLoader.mockReset();
});

afterEach(() => {
  delete (window as { shopify?: unknown }).shopify;
});

describe("reaching the root page by moving inside a page that is already open", () => {
  test("inside the admin with the app running, goes straight to Hive and never shows the public page", async () => {
    framed.mockReturnValue(true);
    (window as { shopify?: unknown }).shopify = {};
    const sent = await thrownRedirect();
    expect(sent.status).toBe(302);
    expect(sent.headers.get("Location")).toBe("/app");
    expect(serverLoader).not.toHaveBeenCalled();
  });

  test("inside a frame without the app running, is treated as framed so the public page stays away", async () => {
    framed.mockReturnValue(true);
    await expect(run()).resolves.toEqual({ framed: true });
    expect(serverLoader).not.toHaveBeenCalled();
  });

  test("for an ordinary visitor, asks the server as before", async () => {
    framed.mockReturnValue(false);
    serverLoader.mockResolvedValue({ framed: false });
    await expect(run()).resolves.toEqual({ framed: false });
    expect(serverLoader).toHaveBeenCalledTimes(1);
  });
});
