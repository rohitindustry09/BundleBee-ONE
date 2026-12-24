// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { cleanGiftBar, contrastRatio, DEFAULT_GIFT_BAR, GIFT_BAR_SCHEMES, schemeOf } from "../app/lib/gift-bar";
import { getGiftBar, saveGiftBar } from "../app/services/gift-bar.server";
import type { AdminGraphql } from "../app/services/admin.server";

describe("the gift bar settings", () => {
  test("start on, at the bottom, as a full-width bar in the standard colours", () => {
    expect(DEFAULT_GIFT_BAR).toEqual({ v: 1, on: true, position: "bottom", shape: "bar", background: "#111827", text: "#ffffff", done: "#1a7f37" });
  });

  test("anything that is not a settings object gives the defaults", () => {
    for (const junk of [undefined, null, "junk", 42, [], true]) expect(cleanGiftBar(junk)).toEqual(DEFAULT_GIFT_BAR);
  });

  test("what Shopify returns as a JSON string is read too", () => {
    const saved = JSON.stringify({ v: 1, on: false, position: "top", shape: "pill", background: "#7a3dff", text: "#ffffff", done: "#0f9d6b" });
    expect(cleanGiftBar(saved)).toEqual({ v: 1, on: false, position: "top", shape: "pill", background: "#7a3dff", text: "#ffffff", done: "#0f9d6b" });
    expect(cleanGiftBar("{broken")).toEqual(DEFAULT_GIFT_BAR);
  });

  test("colours are kept as lower-case #rrggbb, trimmed", () => {
    expect(cleanGiftBar({ background: " #7A3DFF ", text: "#FFFFFF", done: "#0F9D6B" })).toMatchObject({ background: "#7a3dff", text: "#ffffff", done: "#0f9d6b" });
  });

  test("a colour that is not #rrggbb falls back to the default, and only that one", () => {
    const cleaned = cleanGiftBar({ background: "red", text: "#fff", done: 'url("x")' });
    expect(cleaned.background).toBe(DEFAULT_GIFT_BAR.background);
    expect(cleaned.text).toBe(DEFAULT_GIFT_BAR.text);
    expect(cleaned.done).toBe(DEFAULT_GIFT_BAR.done);
    expect(cleanGiftBar({ background: "#7a3dff", text: "javascript:alert(1)" })).toMatchObject({ background: "#7a3dff", text: DEFAULT_GIFT_BAR.text });
  });

  test("the bar is off only when it is clearly set to false", () => {
    expect(cleanGiftBar({ on: false }).on).toBe(false);
    for (const value of [true, undefined, null, "false", 0, "off"]) expect(cleanGiftBar({ on: value }).on).toBe(true);
  });

  test("an unknown position or shape falls back to the default", () => {
    expect(cleanGiftBar({ position: "top", shape: "pill" })).toMatchObject({ position: "top", shape: "pill" });
    expect(cleanGiftBar({ position: "left", shape: "round" })).toMatchObject({ position: "bottom", shape: "bar" });
  });

  test("the ready-made colour schemes are real colours with readable text", () => {
    expect(GIFT_BAR_SCHEMES.length).toBeGreaterThanOrEqual(5);
    expect(new Set(GIFT_BAR_SCHEMES.map((scheme) => scheme.name)).size).toBe(GIFT_BAR_SCHEMES.length);
    for (const scheme of GIFT_BAR_SCHEMES) {
      for (const colour of [scheme.background, scheme.text, scheme.done]) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrastRatio(scheme.background, scheme.text), scheme.name).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(scheme.done, scheme.text), scheme.name).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("the first scheme is the standard look, so a store that never customises matches it", () => {
    const [first] = GIFT_BAR_SCHEMES;
    expect(first).toMatchObject({ background: DEFAULT_GIFT_BAR.background, text: DEFAULT_GIFT_BAR.text, done: DEFAULT_GIFT_BAR.done });
  });

  test("finds which scheme the colours are, or none for a custom mix", () => {
    const violet = GIFT_BAR_SCHEMES.find((scheme) => scheme.name === "Violet")!;
    expect(schemeOf({ ...DEFAULT_GIFT_BAR, background: violet.background, text: violet.text, done: violet.done })?.name).toBe("Violet");
    expect(schemeOf({ ...DEFAULT_GIFT_BAR, background: "#123456" })).toBeNull();
  });

  test("measures contrast the way WCAG does, and says 0 for a colour it cannot read", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
    expect(contrastRatio("nope", "#ffffff")).toBe(0);
  });
});

function fakeAdmin(stored: string | null, options: { userError?: string } = {}) {
  const calls: { query: string; variables: Record<string, unknown> }[] = [];
  const admin: AdminGraphql = {
    graphql: vi.fn(async (query: string, init?: { variables?: Record<string, unknown> }) => {
      calls.push({ query, variables: init?.variables ?? {} });
      if (query.includes("metafieldsSet")) {
        const userErrors = options.userError ? [{ field: ["metafields"], message: options.userError }] : [];
        return new Response(JSON.stringify({ data: { metafieldsSet: { metafields: [{ id: "m1" }], userErrors } } }));
      }
      return new Response(JSON.stringify({ data: { currentAppInstallation: { id: "gid://shopify/AppInstallation/1", giftBar: stored === null ? null : { value: stored } } } }));
    }),
  };
  return { admin, calls };
}

describe("reading and saving the gift bar", () => {
  test("a store that never saved anything gets the defaults", async () => {
    const { admin } = fakeAdmin(null);
    expect(await getGiftBar(admin)).toEqual(DEFAULT_GIFT_BAR);
  });

  test("reads what was saved, cleaned", async () => {
    const { admin } = fakeAdmin(JSON.stringify({ on: false, position: "top", background: "#7A3DFF", text: "bad" }));
    expect(await getGiftBar(admin)).toEqual({ ...DEFAULT_GIFT_BAR, on: false, position: "top", background: "#7a3dff" });
  });

  test("saves the cleaned settings as the app's gift_bar setting, which the theme reads", async () => {
    const { admin, calls } = fakeAdmin(null);
    const saved = await saveGiftBar(admin, { on: false, position: "top", shape: "pill", background: "#7A3DFF", text: "oops", done: "#0f9d6b" });
    expect(saved).toEqual({ v: 1, on: false, position: "top", shape: "pill", background: "#7a3dff", text: "#ffffff", done: "#0f9d6b" });
    const write = calls.find((call) => call.query.includes("metafieldsSet"))!;
    expect(write.variables.metafields).toEqual([{ ownerId: "gid://shopify/AppInstallation/1", namespace: "bundlebee", key: "gift_bar", type: "json", value: JSON.stringify(saved) }]);
  });

  test("says so when Shopify refuses the write", async () => {
    const { admin } = fakeAdmin(null, { userError: "Value is too long" });
    await expect(saveGiftBar(admin, DEFAULT_GIFT_BAR)).rejects.toThrow("Value is too long");
  });
});
