import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { FrontPage } from "./FrontPage";

const html = () => renderToStaticMarkup(<FrontPage />);

describe("FrontPage", () => {
  test("never asks a visitor to type their store address", () => {
    const page = html();
    expect(page).not.toContain("<input");
    expect(page).not.toContain("<form");
    expect(page).not.toContain("myshopify.com");
  });

  test("tells the visitor to open the app from the Shopify admin", () => {
    const page = html();
    expect(page).toContain("Apps");
    expect(page).toContain("Shopify admin");
  });

  test("names the app and what it does, with no template text left", () => {
    const page = html();
    expect(page).toContain("BundleBee");
    expect(page).toContain("bundle");
    expect(page).not.toContain("[your app]");
    expect(page).not.toContain("Product feature");
  });

  test("states the pricing the same way the app does", () => {
    const page = html();
    expect(page).toContain("first 10 bundle orders");
    expect(page).toContain("$49");
  });
});
