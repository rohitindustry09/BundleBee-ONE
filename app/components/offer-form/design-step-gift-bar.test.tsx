import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test, vi } from "vitest";
import type { OfferType } from "../../lib/offers";
import { designStep } from "./design-step";
import type { FormApi } from "./fields";

const api: FormApi = { input: {}, products: {}, set: vi.fn(), remember: vi.fn() };
const html = (type: OfferType) => renderToStaticMarkup(<MemoryRouter>{designStep(api, type).content}</MemoryRouter>);

describe("the Design step and the gift bar", () => {
  test("a gift offer points to the one place the gift bar is set up, opening its panel", () => {
    const page = html("gift");
    expect(page).toContain("Gift progress bar");
    expect(page).toContain('href="/app/offers?gift-bar=open"');
    expect(page).toContain("same for every gift offer");
  });

  test("other kinds of offer have no gift bar to set", () => {
    for (const type of ["quantity", "bogo", "bundle", "mix", "fbt"] as OfferType[]) expect(html(type)).not.toContain("Gift progress bar");
  });
});
