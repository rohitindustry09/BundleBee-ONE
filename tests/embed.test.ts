import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { beforeEach, describe, expect, test, vi } from "vitest";

const ext = resolve(__dirname, "../extensions/bundle-picker");
const liquid = new Liquid({ root: [resolve(ext, "snippets")], extname: ".liquid", jsTruthy: false });
liquid.registerFilter("t", (key: string) => key);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image: string) => String(image));
liquid.registerFilter("asset_url", (file: string) => `/assets/${file}`);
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
liquid.registerFilter("stylesheet_tag", (url: string) => `<link rel="stylesheet" href="${url}">`);

const source = (file: string) => readFileSync(resolve(ext, "blocks", file), "utf8").replace(/\{% schema %\}[\s\S]*\{% endschema %\}/, "");
const P = (n: number) => `gid://shopify/Product/${n}`;
const shopProduct = (n: number, price: number) => ({
  id: n,
  title: `Product ${n}`,
  url: `/products/p${n}`,
  available: true,
  featured_image: null,
  selected_or_first_available_variant: { id: n * 10, price },
  variants: [{ id: n * 10, title: "Default", price, available: true }],
});

const quantity = { id: "q1", type: "quantity", title: "Buy more", enabled: true, productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }], badge: "", };
const fbt = (layout?: string) => ({ id: "f1", type: "fbt", title: "Together", enabled: true, layout, mainProductId: P(1), productIds: [P(2)], kind: "percent", value: 10 });
const gift = { id: "g1", type: "gift", title: "Free tote", enabled: true, giftProductId: P(9), quantity: 1, trigger: { kind: "subtotal", value: 50 } };
const info = (n: number, available = true) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "", variantId: String(n * 10), priceCents: 1000, available });

const settings = { accent: "#FF0000", soft: "#FFEEEE", radius: 8, placement: "above" };

async function embed(offers: unknown[], options: { page?: string; productId?: number; products?: Record<string, unknown>; giftBar?: unknown } = {}) {
  const bundlebee: Record<string, unknown> = { offers: { value: { v: 2, offers } }, products: { value: options.products ?? { [P(2)]: info(2), [P(9)]: info(9) } } };
  // The gift bar setting the app saves; a store that never saved one has none.
  if ("giftBar" in options) bundlebee.gift_bar = { value: options.giftBar };
  return (await liquid.parseAndRender(source("bundlebee_embed.liquid"), {
    request: { page_type: options.page ?? "product" },
    product: options.page === "index" ? undefined : shopProduct(options.productId ?? 1, 2000),
    shop: { money_format: "${{amount}}" },
    all_products: { p1: shopProduct(1, 2000), p2: shopProduct(2, 1500) },
    app: { metafields: { bundlebee } },
    block: { id: "e", settings: { ...settings } },
  }));
}

async function slot(offers: unknown[], designMode = false, productId = 1) {
  return liquid.parseAndRender(source("offers.liquid"), {
    request: { design_mode: designMode },
    product: shopProduct(productId, 2000),
    shop: { money_format: "${{amount}}" },
    all_products: { p1: shopProduct(1, 2000), p2: shopProduct(2, 1500) },
    app: { metafields: { bundlebee: { offers: { value: { v: 2, offers } }, products: { value: { [P(2)]: info(2) } } } } },
    block: { id: "s", shopify_attributes: "" },
  });
}

describe("the BundleBee app embed", () => {
  test("shows a product's offers by itself, with the merchant's look and the script, and nothing else", async () => {
    const html = await embed([quantity]);
    expect(html).toContain("data-bundlebee-auto");
    expect(html).toContain('data-placement="above"');
    expect(html).toContain("bundlebee-offer");
    expect(html).toContain("--bb-primary: #FF0000");
    expect(html).toContain("--bb-radius: 8px");
    expect(html).toContain('src="/assets/bundlebee-core.js"');
    expect(html).not.toContain("data-bundlebee-gifts");
  });

  test("shows every offer that applies to the product, of any type", async () => {
    const html = await embed([quantity, fbt()]);
    expect(html).toContain("data-bundlebee-quantity-offer");
    expect(html).toContain("data-bundlebee-fbt");
  });

  test("loads no offer UI on a page with no offer and no gift", async () => {
    expect((await embed([], {})).trim()).toBe("");
    for (const html of [await embed([quantity], { productId: 5 }), await embed([quantity], { page: "index" })]) {
      expect(html).not.toContain("bundlebee-core.js");
      expect(html).not.toContain("bundle-picker.css");
    }
  });

  test("the theme's own pickers are hidden by a few rules printed in the page, the same ones as the stylesheet's, so they go in the first paint", async () => {
    const html = await embed([quantity]);
    expect(html).toContain("data-bundlebee-early-css");
    const css = readFileSync(resolve(ext, "assets/bundle-picker.css"), "utf8");
    const rule = css.split("}").find((block) => block.includes("data-bundlebee-hide-theme-pickers"))!;
    const list = /:is\(([^)]*)\)/.exec(rule)![1]!;
    expect(html).toContain(`:is(${list})`);
    expect(html.indexOf("data-bundlebee-early-css")).toBeLessThan(html.indexOf("data-bundlebee-auto"));
    expect(await embed([gift], { page: "index" })).not.toContain("data-bundlebee-early-css");
    expect((await embed([], {})).trim()).toBe("");
  });

  test("a press on Add to cart before the script is ready is held and carried out after: the early guard is in the page before the offers", async () => {
    const html = await embed([quantity]);
    expect(html).toContain("data-bundlebee-early");
    expect(html.indexOf("data-bundlebee-early")).toBeLessThan(html.indexOf("data-bundlebee-auto"));
    expect(await embed([gift], { page: "index" })).not.toContain("data-bundlebee-early");
  });

  test("never loads a script that restyles, groups or edits the theme's own cart: the theme's cart and drawer are left alone", async () => {
    for (const html of [
      await embed([quantity], { productId: 5 }),
      await embed([quantity, fbt()]),
      await embed([quantity], { page: "index" }),
      await embed([quantity], { page: "cart" }),
      await embed([gift], { page: "index" }),
    ]) {
      expect(html).not.toContain("bundlebee-cart.js");
      expect(html).not.toContain("data-bundlebee-cart");
    }
  });

  test("prints nothing for diagnosis: a visitor's page source holds no BundleBee comment, whatever the offers", async () => {
    for (const html of [await embed([quantity, gift]), await embed([gift], { page: "index" }), await embed([quantity], { productId: 5 })]) {
      expect(html).not.toContain("<!--");
      expect(html).not.toMatch(/gift enabled=|offers=\d|variant=\d/);
    }
  });

  test("the text on the accent is white on a dark accent and dark on a light one, so a button is always readable", async () => {
    const withAccent = async (accent: string) => (await liquid.parseAndRender(source("bundlebee_embed.liquid"), {
      request: { page_type: "product" },
      product: shopProduct(1, 2000),
      shop: { money_format: "${{amount}}" },
      all_products: { p1: shopProduct(1, 2000) },
      app: { metafields: { bundlebee: { offers: { value: { v: 2, offers: [quantity] } }, products: { value: {} } } } },
      block: { id: "e", settings: { ...settings, accent } },
    }));
    for (const dark of ["#FF0000", "#B87400", "#111111", "#2563EB"]) expect(await withAccent(dark), dark).toContain("--bb-on-primary: #ffffff");
    for (const light of ["#FFD700", "#FFFFFF", "#A7F3D0", "#FDE047"]) expect(await withAccent(light), light).toContain("--bb-on-primary: #161616");
  });

  test("a cleared colour setting falls back to the default look instead of breaking the page", async () => {
    const html = await liquid.parseAndRender(source("bundlebee_embed.liquid"), {
      request: { page_type: "product" },
      product: shopProduct(1, 2000),
      shop: { money_format: "${{amount}}" },
      all_products: { p1: shopProduct(1, 2000) },
      app: { metafields: { bundlebee: { offers: { value: { v: 2, offers: [quantity] } }, products: { value: {} } } } },
      block: { id: "e", settings: { ...settings, accent: "", soft: "" } },
    });
    expect(html).not.toMatch(/Liquid error|invalid color/i);
    expect(html).toContain("--bb-primary: #b87400");
    expect(html).toContain("--bb-soft: #fff3d1");
    expect(html).toContain("--bb-on-primary: #ffffff");
  });

  test("a gift saved without its numbers still gives valid JSON, so the gift bar never silently dies", async () => {
    const odd = { ...gift, quantity: undefined, trigger: { kind: "quantity" } };
    const html = await embed([odd], { page: "index" });
    const list = JSON.parse(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!) as { quantity: number; value: number }[];
    expect(list[0]).toMatchObject({ quantity: 1, value: 0 });
  });

  test("a paused offer does not show", async () => {
    expect((await embed([{ ...quantity, enabled: false }])).trim()).toBe("");
  });

  test("gifts are listed for every page, with their trigger, and only the script a gift needs", async () => {
    const html = await embed([gift], { page: "index" });
    const json = /<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!;
    expect(JSON.parse(json)).toEqual([{ id: "g1", title: "Free tote", variant: "90", quantity: 1, kind: "subtotal", value: 50, name: "Product 9" }]);
    expect(html).toContain("bundlebee-gifts.js");
    expect(html).not.toContain("bundlebee-core.js");
    expect(html).not.toContain("data-bundlebee-auto");
  });

  test("the gift script is told which product page it is on, and nothing on other pages", async () => {
    const onProduct = await embed([gift], { productId: 7 });
    expect(onProduct).toMatch(/<script type="application\/json" data-bundlebee-gifts[^>]* data-product="7"/);
    const elsewhere = await embed([gift], { page: "index" });
    expect(elsewhere).toMatch(/<script type="application\/json" data-bundlebee-gifts[^>]* data-product=""/);
  });

  describe("the gift bar look, which the app sets for every gift offer", () => {
    const tag = (html: string) => /<script type="application\/json" data-bundlebee-gifts[^>]*>/.exec(html)![0];

    test("a store that never saved it gets the standard bar: on, at the bottom, as a full-width bar", async () => {
      const opening = tag(await embed([gift], { page: "index" }));
      expect(opening).toContain('data-bar="true"');
      expect(opening).toContain('data-position="bottom"');
      expect(opening).toContain('data-shape="bar"');
      expect(opening).toContain('data-bar-bg="#111827"');
      expect(opening).toContain('data-bar-fg="#ffffff"');
      expect(opening).toContain('data-bar-done="#1a7f37"');
    });

    test("what the app saved is passed on: off or on, the position, the shape and the colours", async () => {
      const saved = { v: 1, on: true, position: "top", shape: "pill", background: "#7a3dff", text: "#ffffff", done: "#0b7a52" };
      const opening = tag(await embed([gift], { page: "index", giftBar: saved }));
      expect(opening).toContain('data-bar="true"');
      expect(opening).toContain('data-position="top"');
      expect(opening).toContain('data-shape="pill"');
      expect(opening).toContain('data-bar-bg="#7a3dff"');
      expect(opening).toContain('data-bar-done="#0b7a52"');
      expect(tag(await embed([gift], { page: "index", giftBar: { ...saved, on: false } }))).toContain('data-bar="false"');
    });

    test("a value that cannot be printed safely is escaped", async () => {
      const opening = tag(await embed([gift], { page: "index", giftBar: { on: true, background: 'x" onload="alert(1)' } }));
      expect(opening).not.toContain('onload="alert(1)"');
    });

    test("the theme editor no longer has its own switch for the bar: the app has it", () => {
      const schema = /\{% schema %\}([\s\S]*)\{% endschema %\}/.exec(readFileSync(resolve(ext, "blocks/bundlebee_embed.liquid"), "utf8"))![1]!;
      const ids = (JSON.parse(schema) as { settings: { id?: string }[] }).settings.map((setting) => setting.id);
      expect(ids).not.toContain("show_bar");
      expect(ids).not.toContain("position");
    });
  });

  test("a gift limited to chosen products lists them, on every one of its tiers", async () => {
    const limited = { ...gift, showOn: { kind: "products", productIds: [P(1), P(5)], collectionIds: [] }, tiers: [{ giftProductId: P(2), quantity: 1, trigger: { kind: "subtotal", value: 100 } }] };
    const html = await embed([limited], { page: "index" });
    const list = JSON.parse(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!) as { products?: number[] }[];
    expect(list).toHaveLength(2);
    expect(list.map((entry) => entry.products)).toEqual([[1, 5], [1, 5]]);
  });

  test("a gift shown everywhere, or on collections, lists no products, so it works on the whole cart", async () => {
    for (const showOn of [{ kind: "all", productIds: [], collectionIds: [] }, { kind: "collections", productIds: [], collectionIds: ["gid://shopify/Collection/7"] }]) {
      const html = await embed([{ ...gift, showOn }], { page: "index" });
      expect(JSON.parse(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!)[0]).not.toHaveProperty("products");
    }
  });

  test("the script that redraws the theme's cart loads with the gifts and with the offers, once", async () => {
    expect(await embed([gift], { page: "index" })).toContain("bundlebee-theme.js");
    const both = await embed([quantity, gift]);
    expect(both.split("bundlebee-theme.js")).toHaveLength(2);
    expect(await embed([], { page: "index" })).not.toContain("bundlebee-theme.js");
  });

  test("the script that carries Buy it now through the cart loads with the offers and the gifts, ahead of the others", async () => {
    const both = await embed([quantity, gift]);
    expect(both.split("bundlebee-buy.js")).toHaveLength(2);
    // it has to be first, so it can step in before the other scripts react to the same press
    expect(both.indexOf("bundlebee-buy.js")).toBeLessThan(both.indexOf("bundlebee-core.js"));
    expect(await embed([gift], { page: "index" })).toContain("bundlebee-buy.js");
    expect(await embed([], { page: "index" })).not.toContain("bundlebee-buy.js");
  });

  test("no countdown script is loaded, with offers or without", async () => {
    expect(await embed([quantity, gift])).not.toContain("bundlebee-timers.js");
    expect(await embed([], { page: "index" })).not.toContain("bundlebee-timers.js");
  });

  test("a gift whose product is sold out is left out of the list", async () => {
    const html = await embed([gift], { page: "index", products: { [P(9)]: info(9, false) } });
    expect(html).not.toContain("data-bundlebee-gifts");
  });

  test("the layout chosen on a frequently-bought-together offer is used", async () => {
    expect(await embed([fbt("grid")])).toContain("bundlebee-fbt--grid");
    expect(await embed([fbt()])).toContain("bundlebee-fbt--classic");
  });
});

describe("the optional BundleBee offers block", () => {
  test("wraps the offers in a marker the embed looks for, so a hand-placed spot wins", async () => {
    const html = await slot([quantity]);
    expect(html).toContain("data-bundlebee-slot");
    expect(html).toContain("bundlebee-offer");
  });

  test("shows a hint in the theme editor, and nothing on the live store, when there is nothing to show", async () => {
    expect(await slot([], true)).toContain("bundlebee-offer__hint");
    expect((await slot([], false)).trim()).toBe("");
    expect((await slot([quantity], false, 7)).trim()).toBe("");
  });
});

describe("the placement script", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  async function place(extra = "", cached = false) {
    const html = await embed([quantity]);
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
    const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
    document.body.innerHTML = `<main><div id="wrap"><form action="/cart/add" method="post"><button type="submit">Add</button></form></div>${extra}</main>${markup}`;
    if (cached) Object.defineProperty(document.querySelector('link[href*="bundle-picker.css"]')!, "sheet", { value: {} });
    (0, eval)(script);
    return document.getElementById("wrap")!;
  }

  test("puts the offers just above the theme's Add to cart form", async () => {
    const wrap = await place();
    expect(wrap.children[0]!.hasAttribute("data-bundlebee-auto")).toBe(true);
    expect(wrap.children[1]!.tagName).toBe("FORM");
    expect(wrap.children[0]!.hasAttribute("hidden")).toBe(false);
  });

  test("steps aside when the merchant placed the block by hand", async () => {
    await place('<div data-bundlebee-slot></div>');
    expect(document.querySelector("[data-bundlebee-auto]")).toBeNull();
  });

  test("with the stylesheet not in yet, the offers' place is held by a placeholder until it loads, then the offers show", async () => {
    const wrap = await place();
    const slotNode = wrap.children[0]!;
    expect(slotNode.hasAttribute("data-bundlebee-pending")).toBe(true);
    document.querySelector('link[href*="bundle-picker.css"]')!.dispatchEvent(new Event("load"));
    expect(slotNode.hasAttribute("data-bundlebee-pending")).toBe(false);
  });

  test("a stylesheet that is already in (cached) shows the offers at once, with no placeholder", async () => {
    const wrap = await place("", true);
    expect(wrap.children[0]!.hasAttribute("data-bundlebee-pending")).toBe(false);
    expect(wrap.children[0]!.hasAttribute("hidden")).toBe(false);
  });

  test("a stylesheet that never answers does not keep the placeholder for ever", async () => {
    vi.useFakeTimers();
    try {
      const wrap = await place();
      expect(wrap.children[0]!.hasAttribute("data-bundlebee-pending")).toBe(true);
      vi.advanceTimersByTime(3100);
      expect(wrap.children[0]!.hasAttribute("data-bundlebee-pending")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a stylesheet that fails to load shows the offers anyway", async () => {
    const wrap = await place();
    document.querySelector('link[href*="bundle-picker.css"]')!.dispatchEvent(new Event("error"));
    expect(wrap.children[0]!.hasAttribute("data-bundlebee-pending")).toBe(false);
  });

  test("stays hidden when the page has no add-to-cart form to sit next to", async () => {
    const html = await embed([quantity]);
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
    document.body.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, "");
    (0, eval)(script);
    expect(document.querySelector("[data-bundlebee-auto]")!.hasAttribute("hidden")).toBe(true);
  });
});
