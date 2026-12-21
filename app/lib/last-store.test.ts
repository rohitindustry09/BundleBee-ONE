import { describe, expect, test } from "vitest";
import { browserStorage, isHost, isShop, recallStore, rememberStore, reopenPath } from "./last-store";
import type { SimpleStorage } from "./last-store";

const memory = (): SimpleStorage & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (key) => data[key] ?? null, setItem: (key, value) => void (data[key] = value) };
};

const HOST = "YWRtaW4uc2hvcGlmeS5jb20vc3RvcmUvcHJpY2lmeS0zMjY5";
const NOW = 1_800_000_000_000;

describe("last store", () => {
  test("is remembered and found again", () => {
    const storage = memory();
    rememberStore(storage, "pricify-3269.myshopify.com", HOST, NOW);
    expect(recallStore(storage, NOW + 1000)).toEqual({ shop: "pricify-3269.myshopify.com", host: HOST });
  });

  test("is not saved when the store or host looks wrong", () => {
    const storage = memory();
    rememberStore(storage, "evil.com", HOST, NOW);
    rememberStore(storage, "pricify-3269.myshopify.com.evil.com", HOST, NOW);
    rememberStore(storage, "pricify-3269.myshopify.com", "<script>", NOW);
    rememberStore(storage, null, null, NOW);
    expect(Object.keys(storage.data)).toEqual([]);
  });

  test("is not found when empty, old, from the future, or damaged", () => {
    const storage = memory();
    expect(recallStore(storage, NOW)).toBeNull();
    rememberStore(storage, "pricify-3269.myshopify.com", HOST, NOW);
    expect(recallStore(storage, NOW + 31 * 24 * 3_600_000)).toBeNull();
    expect(recallStore(storage, NOW - 10 * 60_000)).toBeNull();
    storage.data["bundlebee.lastStore"] = "{not json";
    expect(recallStore(storage, NOW)).toBeNull();
    storage.data["bundlebee.lastStore"] = JSON.stringify({ shop: "evil.com", host: HOST, at: NOW });
    expect(recallStore(storage, NOW)).toBeNull();
  });

  test("survives storage that refuses to save or read", () => {
    const refusing: SimpleStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => rememberStore(refusing, "pricify-3269.myshopify.com", HOST, NOW)).not.toThrow();
    expect(recallStore(refusing, NOW)).toBeNull();
  });

  test("the address that reopens the app carries the store and host, encoded", () => {
    expect(reopenPath({ shop: "pricify-3269.myshopify.com", host: HOST })).toBe(`/app?embedded=1&host=${HOST}&shop=pricify-3269.myshopify.com`);
  });

  test("shop and host checks", () => {
    expect(isShop("a.myshopify.com")).toBe(true);
    expect(isShop("A.myshopify.com")).toBe(false);
    expect(isShop(5)).toBe(false);
    expect(isHost(HOST)).toBe(true);
    expect(isHost("short")).toBe(false);
  });
});

describe("browser storage that may be blocked", () => {
  test("is returned when it can be read", () => {
    const storage = memory();
    expect(browserStorage(() => storage)).toBe(storage);
  });

  test("is null when reading it throws, as in a frame with storage blocked", () => {
    const blocked = (): SimpleStorage => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    };
    expect(browserStorage(blocked)).toBeNull();
  });

  test("remembering and recalling do nothing without storage", () => {
    expect(() => rememberStore(null, "pricify-3269.myshopify.com", HOST, NOW)).not.toThrow();
    expect(recallStore(null, NOW)).toBeNull();
  });
});
