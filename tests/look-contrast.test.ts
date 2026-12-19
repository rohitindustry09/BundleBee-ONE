import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";

/** An offer can carry its own accent colour. The text on that accent has to stay readable, whatever colour it is. */
const liquid = new Liquid({ root: [resolve(__dirname, "../extensions/bundle-picker/snippets")], extname: ".liquid", jsTruthy: false });

// Shopify's own colour filter: the WCAG contrast ratio between two #rrggbb colours.
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
liquid.registerFilter("color_contrast", (color: string, other: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(String(color))) throw new Error("invalid color");
  const [hi, lo] = [luminance(String(color)), luminance(other)].sort((a, b) => b - a);
  return (hi! + 0.05) / (lo! + 0.05);
});

const look = (appearance: Record<string, unknown>) => liquid.parseAndRender(`{%- render 'bb_look', offer: offer -%}`, { offer: { id: "o1", appearance } });

describe("the offer's own look", () => {
  test("a dark accent keeps white text, a light one gets dark text", async () => {
    for (const dark of ["#ff0000", "#b87400", "#111111", "#2563eb"]) expect(await look({ accent: dark }), dark).toContain("--bb-on-primary: #ffffff");
    for (const light of ["#ffd700", "#ffffff", "#a7f3d0", "#fde047"]) expect(await look({ accent: light }), light).toContain("--bb-on-primary: #161616");
  });

  test("an offer with no accent of its own leaves the text colour to the theme's setting", async () => {
    const html = await look({ accent: "", soft: "#eeeeee", radius: 8 });
    expect(html).toContain("--bb-soft: #eeeeee");
    expect(html).not.toContain("--bb-on-primary");
  });

  test("an offer with no look at all prints nothing", async () => {
    expect((await look({ accent: "", soft: "", radius: null })).trim()).toBe("");
  });

  test("an accent that is not a #rrggbb colour is never used, and never breaks the page", async () => {
    for (const odd of ["red", "#fff", "javascript:alert(1)"]) {
      const html = await look({ accent: odd });
      expect(html, odd).not.toMatch(/Liquid error|invalid color/i);
      expect(html, odd).not.toContain("--bb-primary");
    }
  });
});
