import { readFileSync } from "node:fs";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { checkInput } from "../app/lib/offer-form";

const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
liquid.registerFilter("t", (key: string) => key);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image: string) => String(image));
liquid.registerFilter("asset_url", (file: string) => `/assets/${file}`);
liquid.registerFilter("handleize", (value: string) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-"));

const P = (n: number) => `gid://shopify/Product/${n}`;
const shopProduct = (n: number) => ({
  id: n,
  title: `Product ${n}`,
  url: `/products/p${n}`,
  available: true,
  featured_image: null,
  selected_or_first_available_variant: { id: n * 10, price: 1000 },
  variants: [{ id: n * 10, title: "Default", price: 1000, available: true }],
});
const info = (n: number) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "", variantId: String(n * 10), priceCents: 1000, available: true });
const offer = (extra: Record<string, unknown> = {}) => ({ id: "f1", type: "fbt", title: "Together", enabled: true, mainProductId: P(1), productIds: [P(2), P(3), P(4)], kind: "percent", value: 10, ...extra });

// Rendered as the snippet itself, so the store-wide all_products is in reach as it is in a theme.
const snippet = readFileSync(`${__dirname}/../extensions/bundle-picker/snippets/bb_fbt.liquid`, "utf8");

async function render(extra: Record<string, unknown>, productId: number) {
  return liquid.parseAndRender(snippet, {
    product: shopProduct(productId),
    offers: { v: 2, offers: [offer(extra)] },
    products: Object.fromEntries([1, 2, 3, 4].map((n) => [P(n), info(n)])),
    all_products: Object.fromEntries([1, 2, 3, 4].map((n) => [`p${n}`, shopProduct(n)])),
    shop: { money_format: "${{amount}}" },
  });
}

/** The product names in the order they are listed: this page's first, then the others. */
const titles = (html: string) =>
  [...html.matchAll(/(?:<\/strong>|<a class="bundlebee-fbt__title"[^>]*>)\s*(Product \d)/g)].map((match) => match[1]!.trim());

describe("the same set on the suggested products' pages", () => {
  test("is off unless the offer says so: a suggested page shows nothing", async () => {
    expect(await render({}, 2)).not.toContain("data-bundlebee-fbt");
    expect(await render({ showOnSuggested: false }, 2)).not.toContain("data-bundlebee-fbt");
  });

  test("the main product's page still shows it, whatever the switch says", async () => {
    expect(titles(await render({ showOnSuggested: true }, 1))).toEqual(["Product 1", "Product 2", "Product 3", "Product 4"]);
    expect(titles(await render({}, 1))).toEqual(["Product 1", "Product 2", "Product 3", "Product 4"]);
  });

  test("on, a suggested page shows the whole set: this item, then the main product and the other suggestions", async () => {
    const html = await render({ showOnSuggested: true }, 3);
    expect(titles(html)).toEqual(["Product 3", "Product 1", "Product 2", "Product 4"]);
    expect(html).toContain('data-set-size="4"');
  });

  test("the discount settings travel with it, so the set is priced the same wherever it is bought", async () => {
    const html = await render({ showOnSuggested: true }, 2);
    expect(html).toContain('data-kind="percent"');
    expect(html).toContain('data-value="10"');
  });

  test("a product that is not in the offer gets nothing", async () => {
    expect(await render({ showOnSuggested: true }, 9)).not.toContain("data-bundlebee-fbt");
  });
});

describe("columns", () => {
  test("automatic adds no columns class", async () => {
    expect(await render({ columns: 0 }, 1)).not.toContain("bundlebee-cols--");
  });

  test("a number that fits fewer than all the products becomes a class for that many columns", async () => {
    expect(await render({ columns: 2 }, 1)).toContain("bundlebee-cols--2");
  });

  test("a number as large as the set is the same as automatic (one row)", async () => {
    expect(await render({ columns: 4 }, 1)).not.toContain("bundlebee-cols--");
    expect(await render({ columns: 6 }, 1)).not.toContain("bundlebee-cols--");
  });
});

describe("saving the settings", () => {
  const input = (extra: Record<string, unknown> = {}) => ({ id: "o1", enabled: true, type: "fbt", title: "T", mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10, ...extra });
  const saved = (extra: Record<string, unknown>) => {
    const checked = checkInput(input(extra));
    if (!("offer" in checked) || checked.offer.type !== "fbt") throw new Error("not saved");
    return checked.offer;
  };

  test("an older offer gets automatic columns and the suggested pages off", () => {
    expect(saved({})).toMatchObject({ columns: 0, showOnSuggested: false });
  });

  test("keeps the columns (0 to 6) and the switch", () => {
    expect(saved({ columns: "2", showOnSuggested: true })).toMatchObject({ columns: 2, showOnSuggested: true });
    expect(saved({ columns: 99 })).toMatchObject({ columns: 0 });
  });

  test("only a real true turns the suggested pages on", () => {
    expect(saved({ showOnSuggested: "yes" }).showOnSuggested).toBe(false);
  });
});
