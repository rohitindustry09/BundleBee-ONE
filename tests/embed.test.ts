import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { beforeEach, describe, expect, test } from "vitest";

const ext = resolve(__dirname, "../extensions/bundle-picker");
const liquid = new Liquid({ root: [resolve(ext, "snippets")], extname: ".liquid", jsTruthy: false });
liquid.registerFilter("t", (key: string) => key);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image: string) => String(image));
liquid.registerFilter("asset_url", (file: string) => `/assets/${file}`);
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

const quantity = { id: "q1", type: "quantity", title: "Buy more", enabled: true, productIds: [P(1)], tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }], badge: "", timerMinutes: 0 };
const fbt = (layout?: string) => ({ id: "f1", type: "fbt", title: "Together", enabled: true, layout, mainProductId: P(1), productIds: [P(2)], kind: "percent", value: 10 });
const gift = { id: "g1", type: "gift", title: "Free tote", enabled: true, giftProductId: P(9), quantity: 1, trigger: { kind: "subtotal", value: 50 } };
const info = (n: number, available = true) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "", variantId: String(n * 10), priceCents: 1000, available });

const settings = { accent: "#FF0000", soft: "#FFEEEE", radius: 8, placement: "above", show_bar: true, position: "bottom" };

async function embed(offers: unknown[], options: { page?: string; productId?: number; products?: Record<string, unknown> } = {}) {
  return (await liquid.parseAndRender(source("bundlebee_embed.liquid"), {
    request: { page_type: options.page ?? "product" },
    product: options.page === "index" ? undefined : shopProduct(options.productId ?? 1, 2000),
    shop: { money_format: "${{amount}}" },
    all_products: { p1: shopProduct(1, 2000), p2: shopProduct(2, 1500) },
    app: { metafields: { bundlebee: { offers: { value: { v: 2, offers } }, products: { value: options.products ?? { [P(2)]: info(2), [P(9)]: info(9) } } } } },
    block: { id: "e", settings: { ...settings } },
  })).replace(/<!-- bundlebee:[\s\S]*?-->/, "");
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

  test("loads no offer UI on a page with no offer and no gift, only the cart script that groups lines", async () => {
    expect((await embed([], {})).trim()).toBe("");
    for (const html of [await embed([quantity], { productId: 5 }), await embed([quantity], { page: "index" })]) {
      expect(html).not.toContain("bundlebee-core.js");
      expect(html).not.toContain("bundle-picker.css");
      expect(html).toContain("bundlebee-cart.js");
    }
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

  test("the countdown script loads once with the offers, and not on a page with none", async () => {
    const both = await embed([quantity, gift]);
    expect(both.split("bundlebee-timers.js")).toHaveLength(2);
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

  async function place(extra = "") {
    const html = await embed([quantity]);
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
    const markup = html.replace(/<script[\s\S]*?<\/script>/g, "");
    document.body.innerHTML = `<main><div id="wrap"><form action="/cart/add" method="post"><button type="submit">Add</button></form></div>${extra}</main>${markup}`;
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

  test("stays hidden when the page has no add-to-cart form to sit next to", async () => {
    const html = await embed([quantity]);
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
    document.body.innerHTML = html.replace(/<script[\s\S]*?<\/script>/g, "");
    (0, eval)(script);
    expect(document.querySelector("[data-bundlebee-auto]")!.hasAttribute("hidden")).toBe(true);
  });
});
