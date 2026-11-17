import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { checkInput } from "../app/lib/offer-form";
import { cleanAppearance, cleanOffers } from "../app/lib/offers";

const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
// Shopify has this filter built in; liquidjs does not.
liquid.registerFilter("handleize", (value: string) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-"));
liquid.registerFilter("t", (key: string) => key);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
const look = (offer: unknown) => liquid.parseAndRender(`<div>{% render 'bb_look', offer: offer %}</div>`, { offer });

describe("an offer's own design and colours", () => {
  test("default to the cards design with the theme's colours", () => {
    expect(cleanAppearance(undefined)).toEqual({ design: "cards", arrangement: "list", badge: "inline", tag: "solid", accent: "", soft: "", radius: null });
  });

  test("keep a valid design, valid hex colours (lower-cased) and a roundness in range", () => {
    expect(cleanAppearance({ design: "soft", arrangement: "grid", accent: "#7A3DFF", soft: "#F3EEFF", radius: "16" })).toEqual({ design: "soft", arrangement: "grid", badge: "inline", tag: "solid", accent: "#7a3dff", soft: "#f3eeff", radius: 16 });
  });

  test("drop anything that is not a design, a #RRGGBB colour or a roundness from 0 to 28", () => {
    expect(cleanAppearance({ design: "neon", accent: "red; background:url(x)", soft: "#fff", radius: 99 })).toEqual({ design: "cards", arrangement: "list", badge: "inline", tag: "solid", accent: "", soft: "", radius: null });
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

describe("the storefront gets the look as classes and a small style rule", () => {
  const giftOffer = (appearance: unknown) => ({
    id: "o9Ab",
    type: "gift",
    enabled: true,
    title: "G",
    giftProductId: "gid://shopify/Product/9",
    quantity: 1,
    trigger: { kind: "quantity", value: 1 },
    appearance,
  });
  const card = (appearance: unknown) =>
    liquid.parseAndRender(`{% render 'bb_gift', product: product, offers: offers, products: products, uid: 'u' %}`, {
      product: { id: 1, collections: [] },
      offers: { v: 2, offers: [giftOffer(appearance)] },
      products: { "gid://shopify/Product/9": { id: "gid://shopify/Product/9", title: "Gift", handle: "g", image: "", variantId: "90", priceCents: 1000, available: true } },
      all_products: {},
    });

  test("the design and arrangement are plain class names on the offer", async () => {
    const html = await card({ design: "soft", arrangement: "grid", accent: "", soft: "", radius: null });
    expect(html).toContain("bundlebee-design--soft");
    expect(html).toContain("bundlebee-layout--grid");
    expect(html).toContain("bundlebee-look-o9ab");
  });

  test("the savings tag position is a class on the offer, and defaults to beside the title", async () => {
    expect(await card({ design: "cards", arrangement: "list", badge: "corner", accent: "", soft: "", radius: null })).toContain("bundlebee-badge--corner");
    expect(await card({ design: "cards", arrangement: "list", accent: "", soft: "", radius: null })).toContain("bundlebee-badge--inline");
    expect(cleanAppearance({ badge: "sparkle" }).badge).toBe("inline");
  });

  test("nothing about the look sits in an attribute value that could break the tag", async () => {
    const html = await card({ design: "minimal", accent: "#7a3dff", soft: "#f3eeff", radius: 20 });
    const tag = /<div class="bundlebee-offer bundlebee-gift[^>]*>/.exec(html)![0];
    expect(tag).not.toContain("style=");
    expect(tag).not.toContain("--bb-");
  });

  test("only the colours that were set become CSS variables, in a rule for just this offer", async () => {
    const html = await look({ id: "o9Ab", appearance: { design: "soft", accent: "#7a3dff", soft: "", radius: 20 } });
    expect(html).toContain("bundlebee-look-o9ab");
    expect(html).toContain("--bb-primary: #7a3dff;");
    expect(html).toContain("--bb-radius: 20px;");
    expect(html).not.toContain("--bb-soft");
  });

  test("an offer using the theme's settings prints no style rule", async () => {
    expect((await look({ id: "o1", appearance: { design: "cards", arrangement: "list", accent: "", soft: "", radius: null } })).replace(/<div>|<\/div>/g, "").trim()).toBe("");
  });

  test("a radius of 0 is kept (square corners)", async () => {
    expect(await look({ id: "o1", appearance: { design: "cards", accent: "", soft: "", radius: 0 } })).toContain("--bb-radius: 0px;");
  });

  test("an offer with no appearance is the cards design in a list", async () => {
    const html = await card(undefined);
    expect(html).toContain("bundlebee-design--cards");
    expect(html).toContain("bundlebee-layout--list");
  });
});
