import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { AppNav } from "./AppNav";

afterEach(cleanup);

describe("the app's menu in the Shopify admin", () => {
  test("names /app as the app's home page, so the app's name in the sidebar opens Hive and not the public root", () => {
    const { container } = render(<AppNav />);
    const homes = container.querySelectorAll('s-link[rel="home"]');
    expect(homes).toHaveLength(1);
    expect(homes[0].getAttribute("href")).toBe("/app");
  });

  test("still lists every page, Hive first, and does not list the hidden home link twice", () => {
    const { container } = render(<AppNav />);
    const shown = [...container.querySelectorAll("s-link:not([rel='home'])")].map((link) => [link.textContent, link.getAttribute("href")]);
    expect(shown).toEqual([
      ["Hive", "/app"],
      ["Offers", "/app/offers"],
      ["Honeycomb", "/app/templates"],
      ["Analytics", "/app/analytics"],
      ["Plan & results", "/app/plans"],
      ["Help", "/app/guide"],
    ]);
  });
});
