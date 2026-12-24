import { describe, expect, test } from "vitest";
import { isFramed } from "./frame";

describe("isFramed", () => {
  test("is false for a page that is the top of its own window", () => {
    const page = {};
    expect(isFramed({ self: page, top: page } as never)).toBe(false);
  });

  test("is true for a page shown inside another page's frame, as the Shopify admin shows the app", () => {
    expect(isFramed({ self: {}, top: {} } as never)).toBe(true);
  });

  test("is true when the browser refuses to say what is above the page", () => {
    const page = {
      self: {},
      get top(): never {
        throw new Error("blocked by the browser");
      },
    };
    expect(isFramed(page as never)).toBe(true);
  });
});
