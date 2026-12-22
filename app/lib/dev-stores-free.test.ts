import { describe, expect, test } from "vitest";
import { devStoresFree } from "./dev-stores-free";

describe("devStoresFree", () => {
  test("is on when the setting is missing or empty", () => {
    expect(devStoresFree({})).toBe(true);
    expect(devStoresFree({ DEV_STORES_FREE: "" })).toBe(true);
    expect(devStoresFree({ DEV_STORES_FREE: "   " })).toBe(true);
  });

  test("is on for any value that is not an explicit off", () => {
    expect(devStoresFree({ DEV_STORES_FREE: "true" })).toBe(true);
    expect(devStoresFree({ DEV_STORES_FREE: "1" })).toBe(true);
    expect(devStoresFree({ DEV_STORES_FREE: "banana" })).toBe(true);
  });

  test("is off for false, 0, no and off, in any case and with spaces", () => {
    for (const value of ["false", "FALSE", " False ", "0", "no", "No", "off", "OFF"]) {
      expect(devStoresFree({ DEV_STORES_FREE: value }), value).toBe(false);
    }
  });
});
