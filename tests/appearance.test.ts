import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { checkInput } from "../app/lib/offer-form";
import { cleanAppearance, cleanOffers } from "../app/lib/offers";

const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
const look = (offer: unknown) => liquid.parseAndRender(`<div {% render 'bb_look', offer: offer %}></div>`, { offer });

describe("an offer's own design and colours", () => {
  test("default to the cards design with the theme's colours", () => {
    expect(cleanAppearance(undefined)).toEqual({ design: "cards", arrangement: "list", accent: "", soft: "", radius: null });
  });

  test("keep a valid design, valid hex colours (lower-cased) and a roundness in range", () => {
    expect(cleanAppearance({ design: "soft", arrangement: "grid", accent: "#7A3DFF", soft: "#F3EEFF", radius: "16" })).toEqual({ design: "soft", arrangement: "grid", accent: "#7a3dff", soft: "#f3eeff", radius: 16 });
  });

  test("drop anything that is not a design, a #RRGGBB colour or a roundness from 0 to 28", () => {
    expect(cleanAppearance({ design: "neon", accent: "red; background:url(x)", soft: "#fff", radius: 99 })).toEqual({ design: "cards", arrangement: "list", accent: "", soft: "", radius: null });
  });

  test("a saved offer keeps its appearance, and an older offer gets the default", () => {
    const gift = { id: "o1", enabled: true, type: "gift", title: "G", giftProductId: "gid://shopify/Product/9", quantity: 1, trigger: { kind: "quantity", value: 1 } };
    const [plain, styled] = cleanOffers({ offers: [gift, { ...gift, id: "o2", appearance: { design: "minimal", accent: "#111827" } }] }).offers;
    expect(plain?.appearance?.design).toBe("cards");
    expect(styled?.appearance).toMatchObject({ design: "minimal", accent: "#111827" });
    const checked = checkInput({ ...gift, appearance: { design: "soft" } });
    expect("offer" in checked && checked.offer.appearance?.design).toBe("soft");
  });
});

describe("the storefront gets the look as attributes", () => {
  test("the design and only the colours that were set, as CSS variables", async () => {
    const html = await look({ appearance: { design: "soft", accent: "#7a3dff", soft: "", radius: 20 } });
    expect(html).toContain('data-design="soft"');
    expect(html).toContain("--bb-primary:#7a3dff;");
    expect(html).toContain("--bb-radius:20px;");
    expect(html).not.toContain("--bb-soft");
  });

  test("the arrangement reaches the page too", async () => {
    expect(await look({ appearance: { design: "cards", arrangement: "grid", accent: "", soft: "", radius: null } })).toContain('data-layout="grid"');
    expect(await look({})).toContain('data-layout="list"');
  });

  test("an offer with no appearance is the cards design with no inline style", async () => {
    const html = await look({});
    expect(html).toContain('data-design="cards"');
    expect(html).not.toContain("style=");
  });

  test("a radius of 0 is kept (square corners)", async () => {
    expect(await look({ appearance: { design: "cards", accent: "", soft: "", radius: 0 } })).toContain("--bb-radius:0px;");
  });
});
