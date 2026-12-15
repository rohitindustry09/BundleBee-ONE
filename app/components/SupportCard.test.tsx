import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { SupportCard } from "./SupportCard";

describe("SupportCard", () => {
  test("with a support address it offers one Email support button and shows the address", () => {
    const page = renderToStaticMarkup(<SupportCard email="help@acme.test" />);
    expect(page).toContain("Still stuck?");
    expect(page).toContain('href="mailto:help@acme.test"');
    expect(page).toContain("Email support");
    expect(page).toContain(">help@acme.test</s-text>");
  });

  test("always links the privacy policy and the terms, each in a new tab", () => {
    const page = renderToStaticMarkup(<SupportCard email="" />);
    expect(page).toContain('href="/privacy"');
    expect(page).toContain('href="/terms"');
    expect(page.match(/target="_blank"/g)).toHaveLength(2);
  });

  test("without a support address it points to the app listing and shows no email button", () => {
    const page = renderToStaticMarkup(<SupportCard email="" />);
    expect(page).toContain("Shopify App Store");
    expect(page).not.toContain("mailto:");
    expect(page).not.toContain("Email support");
  });

  test("is laid out with Shopify's own components, not custom boxes", () => {
    const page = renderToStaticMarkup(<SupportCard email="help@acme.test" />);
    for (const tag of ["<s-stack", "<s-icon", "<s-button", "<s-link", "<s-divider"]) expect(page).toContain(tag);
  });
});
