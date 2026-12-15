// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { keepWarmSettings, startKeepWarm } from "../server.js";

/** A timer that never runs by itself: the test calls the saved function when it wants a tick. */
function fakeTimer() {
  const timer = { tick: null as null | (() => unknown), ms: 0, cleared: false, unrefd: false };
  const set = (fn: () => unknown, ms: number) => {
    timer.tick = fn;
    timer.ms = ms;
    return { unref: () => { timer.unrefd = true; } };
  };
  const clear = () => { timer.cleared = true; };
  return { timer, set, clear };
}

const ON = { KEEP_WARM: "1", SHOPIFY_APP_URL: "https://bundlebee.example.com" };

describe("the keep-warm settings", () => {
  it("is off unless KEEP_WARM is exactly 1, so a VPS or Docker host never runs it", () => {
    expect(keepWarmSettings({ SHOPIFY_APP_URL: "https://a.example.com" })).toBeNull();
    expect(keepWarmSettings({ KEEP_WARM: "0", SHOPIFY_APP_URL: "https://a.example.com" })).toBeNull();
    expect(keepWarmSettings({ KEEP_WARM: "true", SHOPIFY_APP_URL: "https://a.example.com" })).toBeNull();
    expect(keepWarmSettings({ KEEP_WARM: "1", SHOPIFY_APP_URL: "https://a.example.com" })).not.toBeNull();
  });

  it("pings the health check of the app's own public address, every 4 minutes by default", () => {
    expect(keepWarmSettings(ON)).toEqual({ target: "https://bundlebee.example.com/healthz", intervalMs: 240_000 });
  });

  it("ignores a path or trailing slash in the app address", () => {
    expect(keepWarmSettings({ KEEP_WARM: "1", SHOPIFY_APP_URL: "https://a.example.com/some/path/" })?.target).toBe("https://a.example.com/healthz");
  });

  it("lets KEEP_WARM_URL name a different address", () => {
    expect(keepWarmSettings({ ...ON, KEEP_WARM_URL: "https://other.example.com/healthz" })?.target).toBe("https://other.example.com/healthz");
  });

  it("keeps the interval inside 60 to 270 seconds, under Hostinger's 300-second stop", () => {
    expect(keepWarmSettings({ ...ON, KEEP_WARM_INTERVAL_SECONDS: "120" })?.intervalMs).toBe(120_000);
    expect(keepWarmSettings({ ...ON, KEEP_WARM_INTERVAL_SECONDS: "5" })?.intervalMs).toBe(60_000);
    expect(keepWarmSettings({ ...ON, KEEP_WARM_INTERVAL_SECONDS: "900" })?.intervalMs).toBe(270_000);
    expect(keepWarmSettings({ ...ON, KEEP_WARM_INTERVAL_SECONDS: "soon" })?.intervalMs).toBe(240_000);
  });

  it("does nothing when there is no usable web address", () => {
    expect(keepWarmSettings({ KEEP_WARM: "1" })).toBeNull();
    expect(keepWarmSettings({ KEEP_WARM: "1", SHOPIFY_APP_URL: "not a url" })).toBeNull();
    expect(keepWarmSettings({ KEEP_WARM: "1", SHOPIFY_APP_URL: "ftp://a.example.com" })).toBeNull();
    expect(keepWarmSettings({ KEEP_WARM: "1", KEEP_WARM_URL: "file:///etc/passwd" })).toBeNull();
  });
});

describe("starting the keep-warm timer", () => {
  it("starts nothing when it is off", () => {
    const { set } = fakeTimer();
    const setTimer = vi.fn(set);
    expect(startKeepWarm({ env: {}, setTimer, log: () => {} })).toBeNull();
    expect(setTimer).not.toHaveBeenCalled();
  });

  it("says why it did not start when it is on but has no address", () => {
    const log = vi.fn();
    expect(startKeepWarm({ env: { KEEP_WARM: "1" }, log })).toBeNull();
    expect(log.mock.calls.join(" ")).toMatch(/KEEP_WARM is on but/);
  });

  it("sets one repeating timer at the interval, and does not keep the process alive by itself", () => {
    const { timer, set } = fakeTimer();
    startKeepWarm({ env: ON, setTimer: set, log: () => {} });
    expect(timer.ms).toBe(240_000);
    expect(timer.unrefd).toBe(true);
  });

  it("each tick asks the public address, with a fresh query so a cache cannot answer it", async () => {
    const { timer, set } = fakeTimer();
    const fetchFn = vi.fn(async () => ({ ok: true, status: 200 }));
    startKeepWarm({ env: ON, fetchFn, setTimer: set, log: () => {} });
    await timer.tick!();
    await timer.tick!();
    const urls = fetchFn.mock.calls.map((call) => String((call as unknown as [URL])[0]));
    expect(urls).toHaveLength(2);
    expect(urls[0]).toMatch(/^https:\/\/bundlebee\.example\.com\/healthz\?warm=\d+$/);
    expect((fetchFn.mock.calls[0] as unknown as [URL, RequestInit])[1].headers).toMatchObject({ "cache-control": "no-cache" });
  });

  it("reports the first failure once, stays quiet while it keeps failing, and reports the recovery", async () => {
    const { timer, set } = fakeTimer();
    const log = vi.fn();
    let up = false;
    const fetchFn = vi.fn(async () => {
      if (!up) throw new Error("connect ECONNREFUSED");
      return { ok: true, status: 200 };
    });
    startKeepWarm({ env: ON, fetchFn, setTimer: set, log });
    log.mockClear();
    await timer.tick!();
    await timer.tick!();
    await timer.tick!();
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]![0])).toMatch(/ping failed.*ECONNREFUSED/);
    up = true;
    await timer.tick!();
    await timer.tick!();
    expect(log).toHaveBeenCalledTimes(2);
    expect(String(log.mock.calls[1]![0])).toMatch(/recovered/);
  });

  it("counts an error answer such as 503 as a failure, but never throws out of a tick", async () => {
    const { timer, set } = fakeTimer();
    const log = vi.fn();
    startKeepWarm({ env: ON, fetchFn: async () => ({ ok: false, status: 503 }), setTimer: set, log });
    log.mockClear();
    await expect(timer.tick!()).resolves.toBeUndefined();
    expect(String(log.mock.calls[0]![0])).toMatch(/status 503/);
  });

  it("can be stopped", () => {
    const { timer, set, clear } = fakeTimer();
    const warm = startKeepWarm({ env: ON, setTimer: set, clearTimer: clear, log: () => {} });
    warm!.stop();
    expect(timer.cleared).toBe(true);
  });
});
