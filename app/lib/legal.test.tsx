import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test } from "vitest";
import { LegalDocument } from "../components/LegalDocument";
import { legalContext, privacySections, termsSections } from "./legal";

const html = (kind: "privacy" | "terms", env: Record<string, string>) => {
  const context = legalContext(env);
  const sections = kind === "privacy" ? privacySections(context) : termsSections(context);
  return renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(LegalDocument, { title: kind === "privacy" ? "Privacy policy" : "Terms of use", context, sections, current: kind }),
    ),
  );
};

describe("legalContext", () => {
  test("reads the company details from the environment, with safe defaults", () => {
    expect(legalContext({ LEGAL_COMPANY: " Acme ", SUPPORT_EMAIL: "help@acme.test", LEGAL_LAW: "Singapore", SHOPIFY_APP_URL: "https://app.test/" })).toMatchObject({
      company: "Acme",
      email: "help@acme.test",
      law: "Singapore",
      appUrl: "https://app.test",
    });
    expect(legalContext({})).toMatchObject({ company: "Tech Monkies", email: "", law: "India" });
  });
});

describe("the public pages", () => {
  test("the privacy policy names the company, the contact address, what is kept and deletion", () => {
    const page = html("privacy", { SUPPORT_EMAIL: "help@acme.test" });
    expect(page).toContain("Privacy policy");
    expect(page).toContain("BundleBee by Tech Monkies");
    expect(page).toContain("help@acme.test");
    expect(page).toContain("access token");
    expect(page).toContain("daily counts");
    expect(page).toContain("24 months");
    expect(page).toContain("48 hours");
    expect(page).toContain("does not collect, store or use personal information about your store&#x27;s customers");
    expect(page).toContain('href="/terms"');
  });

  test("the terms state the fees in the app's own numbers and the way to stop", () => {
    const page = html("terms", {});
    expect(page).toContain("Terms of use");
    expect(page).toContain("first 10 bundle orders each month are free");
    expect(page).toContain("1% of bundle sales up to $2,000");
    expect(page).toContain("$49");
    expect(page).toContain("cancelling the plan in the app");
    expect(page).toContain('href="/privacy"');
  });

  test("without a support address it points merchants at the listing instead of printing a blank", () => {
    const page = html("privacy", {});
    expect(page).toContain("support link on the app&#x27;s Shopify App Store listing");
    expect(page).not.toContain("Write to us at");
  });

  test("never claims what the app does not do", () => {
    const text = JSON.stringify([...privacySections(legalContext({})), ...termsSections(legalContext({}))]);
    expect(text).not.toMatch(/trial|development stores? (?:are|is) free/i);
  });
});
