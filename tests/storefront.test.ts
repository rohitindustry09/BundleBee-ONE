import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { buildAll, MAX_BYTES } from "../scripts/build-storefront.mjs";
import { calcDiscounts } from "../app/lib/offer-math";
import type { CartLine } from "../app/lib/offer-math";
import { cleanOffers } from "../app/lib/offers";

const root = resolve(__dirname, "..");
const assets = resolve(root, "extensions/bundle-picker/assets");
const read = (file: string) => readFileSync(resolve(assets, file), "utf8").replace(/\r\n/g, "\n");

describe("the built storefront scripts", () => {
  const built = buildAll() as Record<string, string>;

  test("are up to date with the sources (run `node scripts/build-storefront.mjs`)", () => {
    for (const [file, text] of Object.entries(built)) expect(read(file), file).toBe(text);
  });

  test("each stays under the 10,000-byte limit for an app block's script", () => {
    for (const [file, text] of Object.entries(built)) expect(Buffer.byteLength(text), file).toBeLessThanOrEqual(MAX_BYTES);
  });

  test("each is valid JavaScript", () => {
    for (const [file, text] of Object.entries(built)) expect(() => new Function(text), file).not.toThrow();
  });

  test("every script a block names exists", () => {
    const named = readdirSync(resolve(assets, "../blocks"))
      .map((file) => readFileSync(resolve(assets, "../blocks", file), "utf8"))
      .map((text) => /"javascript": "([^"]+)"/.exec(text)?.[1])
      .filter(Boolean);
    for (const file of named) expect(Object.keys(built)).toContain(file);
  });
});

// ---- running the real scripts against the real blocks, in a browser-like page ----------------

const liquid = new Liquid({ jsTruthy: false });
liquid.registerFilter("t", (key: string) => key);
liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image: string) => String(image));

const P = (n: number) => `gid://shopify/Product/${n}`;
const info = (n: number, priceCents: number) => ({ id: P(n), title: `Product ${n}`, handle: `p${n}`, image: "", variantId: String(n * 10), priceCents, available: true });

const shopProduct = (n: number, price: number) => ({
  id: n,
  title: `Product ${n}`,
  url: `/products/p${n}`,
  available: true,
  featured_image: null,
  selected_or_first_available_variant: { id: n * 10, price },
  variants: [{ id: n * 10, title: "Default", price, available: true }],
});

function load(script: string) {
  // Each script runs once per page; every test is a new page, so forget that it already ran.
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  // The script is plain browser code; run it in the test page's global scope.
  (0, eval)(read(script));
}

beforeEach(() => {
  document.body.innerHTML = "";
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("frequently bought together in the page", () => {
  const fbt = (kind: string, value: number) => ({
    id: "f1",
    type: "fbt",
    title: "Together",
    enabled: true,
    mainProductId: P(1),
    productIds: [P(2), P(3)],
    kind,
    value,
  });

  async function draw(offer: Record<string, unknown>) {
    const html = await liquid.parseAndRender(
      readFileSync(resolve(root, "extensions/bundle-picker/snippets/bb_fbt.liquid"), "utf8").replace(/\{% schema %\}[\s\S]*\{% endschema %\}/, ""),
      {
        product: shopProduct(1, 2000),
        shop: { money_format: "${{amount}}" },
        all_products: { p2: shopProduct(2, 1500), p3: shopProduct(3, 1000) },
        offers: { v: 2, offers: [offer] } ,
        products: { [P(2)]: info(2, 1500), [P(3)]: info(3, 1000) } ,
        uid: "b",
      },
    );
    document.body.innerHTML = html;
    load("bundlebee-fbt.js");
  }

  const total = () => document.querySelector("[data-bundlebee-fbt-total]")!.textContent;

  test("the total with everything ticked equals what checkout charges", async () => {
    for (const [kind, value] of [["percent", 10], ["amount", 4], ["fixed_price", 30], ["none", 0]] as const) {
      document.body.innerHTML = "";
      await draw(fbt(kind, value));
      const lines: CartLine[] = [
        { id: "a", productId: P(1), quantity: 1, unit: 20 },
        { id: "b", productId: P(2), quantity: 1, unit: 15 },
        { id: "c", productId: P(3), quantity: 1, unit: 10 },
      ];
      const saved = calcDiscounts(lines, cleanOffers({ offers: [fbt(kind, value)] })).reduce((sum, candidate) => {
        const line = lines.find((item) => item.id === candidate.lineId)!;
        return sum + (candidate.kind === "percent" ? (line.unit * candidate.quantity * candidate.value) / 100 : candidate.each ? candidate.value * candidate.quantity : candidate.value);
      }, 0);
      expect(total(), `${kind} ${value}`).toBe(`$${(45 - saved).toFixed(2)}`);
    }
  });

  test("unticking a suggestion drops the discount and the total follows", async () => {
    await draw(fbt("percent", 10));
    expect(total()).toBe("$40.50");
    const toggle = document.querySelector<HTMLInputElement>("[data-bundlebee-fbt-toggle]")!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    // Only two of three are ticked: the set is not complete, so no discount (the Function agrees).
    expect(total()).toBe("$30.00");
    expect(document.querySelector("[data-bundlebee-fbt-save]")!.hasAttribute("hidden")).toBe(true);
  });

  test("Add selected sends every ticked item in one request and tells the theme the cart changed", async () => {
    const calls: { url: string; body?: unknown }[] = [];
    window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const body = String(url).includes("/cart.js") ? { item_count: 3, items: [] } : { items: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof window.fetch;
    const events: string[] = [];
    document.addEventListener("bundlebee:cart-updated", () => events.push("updated"));

    await draw(fbt("percent", 10));
    document.querySelector<HTMLButtonElement>("[data-bundlebee-fbt-add]")!.click();
    await vi.runAllTimersAsync();

    const add = calls.find((call) => call.url.includes("/cart/add.js"))!;
    expect(add.body).toEqual({ items: [{ id: 10, quantity: 1 }, { id: 20, quantity: 1 }, { id: 30, quantity: 1 }] });
    expect(events).toEqual(["updated"]);
    expect(document.querySelector("[data-bundlebee-fbt-status]")!.textContent).toBe("bundlebee.added");
  });

  test("a failed add shows the error and leaves the ticks alone", async () => {
    window.fetch = vi.fn(async () => new Response("{}", { status: 422 })) as typeof window.fetch;
    await draw(fbt("percent", 10));
    document.querySelector<HTMLButtonElement>("[data-bundlebee-fbt-add]")!.click();
    await vi.runAllTimersAsync();
    const status = document.querySelector("[data-bundlebee-fbt-status]")!;
    expect(status.textContent).toBe("bundlebee.add_failed");
    expect(status.classList.contains("is-error")).toBe(true);
    expect(document.querySelectorAll("[data-bundlebee-fbt-toggle]:checked")).toHaveLength(2);
  });
});

describe("free gifts in the cart", () => {
  const gift = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };

  const cartItem = (price: number, quantity = 1, ref?: string, key = "k") => ({
    key,
    variant_id: ref ? 99 : 1,
    quantity,
    original_line_price: price * quantity,
    properties: ref ? { _bb: ref } : {},
  });

  function start(items: ReturnType<typeof cartItem>[]) {
    document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-money-format="\${{amount}}" data-bar="true" data-position="bottom" data-more="Add [amount] more to get a free [gift]" data-done="You got a free [gift]!">${JSON.stringify([gift])}</script>`;
    const calls: { url: string; body?: Record<string, unknown> }[] = [];
    window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const body = String(url).includes("/cart.js") ? { item_count: items.length, items } : { items: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof window.fetch;
    load("bundlebee-gifts.js");
    return calls;
  }

  test("adds the gift, with its reference, once the cart reaches the amount", async () => {
    const calls = start([cartItem(6000)]);
    await vi.runAllTimersAsync();
    const add = calls.find((call) => call.url.includes("/cart/add.js"))!;
    expect(add.body).toEqual({ items: [{ id: 99, quantity: 1, properties: { _bb: "gift" } }] });
  });

  test("does not add the gift below the amount, and the bar says how much is left", async () => {
    const calls = start([cartItem(3000)]);
    await vi.runAllTimersAsync();
    expect(calls.some((call) => call.url.includes("/cart/add.js"))).toBe(false);
    expect(document.querySelector(".bundlebee-gift-bar")!.textContent).toBe("Add $20.00 more to get a free Tote");
  });

  test("takes the gift out again when the cart drops below the amount", async () => {
    const calls = start([cartItem(3000), cartItem(0, 1, "gift", "gift-key")]);
    await vi.runAllTimersAsync();
    const change = calls.find((call) => call.url.includes("/cart/change.js"))!;
    expect(change.body).toEqual({ id: "gift-key", quantity: 0 });
  });

  test("the gift does not count toward the amount that unlocks it", async () => {
    const calls = start([cartItem(3000), cartItem(2500, 1, "gift", "gift-key")]);
    await vi.runAllTimersAsync();
    // $30 of products plus a $25 gift is not $50 of products: the gift goes.
    expect(calls.some((call) => call.url.includes("/cart/change.js"))).toBe(true);
  });

  test("leaves a correct cart alone", async () => {
    const calls = start([cartItem(6000), cartItem(0, 1, "gift", "gift-key")]);
    await vi.runAllTimersAsync();
    expect(calls.filter((call) => call.url.includes("/cart/add.js") || call.url.includes("/cart/change.js"))).toEqual([]);
    expect(document.querySelector(".bundlebee-gift-bar")!.textContent).toBe("You got a free Tote!");
  });
});
