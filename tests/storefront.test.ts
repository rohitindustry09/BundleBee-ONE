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

const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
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

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

beforeEach(() => {
  document.body.innerHTML = "";
  vi.useFakeTimers();
  document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    documentListeners.push([type, listener, options]);
    addToDocument(type, listener, options);
  }) as typeof document.addEventListener;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const [type, listener, options] of documentListeners.splice(0)) document.removeEventListener(type, listener, options);
  document.addEventListener = addToDocument as typeof document.addEventListener;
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

  async function draw(offer: Record<string, unknown>, before = "", prices: [number, number, number] = [2000, 1500, 1000]) {
    const html = await liquid.parseAndRender(
      readFileSync(resolve(root, "extensions/bundle-picker/snippets/bb_fbt.liquid"), "utf8").replace(/\{% schema %\}[\s\S]*\{% endschema %\}/, ""),
      {
        product: shopProduct(1, prices[0]),
        shop: { money_format: "${{amount}}" },
        all_products: { p2: shopProduct(2, prices[1]), p3: shopProduct(3, prices[2]) },
        offers: { v: 2, offers: [offer] } ,
        products: { [P(2)]: info(2, prices[1]), [P(3)]: info(3, prices[2]) } ,
        uid: "b",
      },
    );
    document.body.innerHTML = before + html;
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

  test("a percentage is taken off each product and rounded to the cent, the way checkout does it", async () => {
    // $24.95 less 10% is $22.455: checkout shows $22.46 for each, so three of them are $67.38 (not $67.36)
    await draw(fbt("percent", 10), "", [2495, 2495, 2495]);
    expect(total()).toBe("$67.38");
  });

  test("a card the theme draws again after a variant change is set up like the first one", async () => {
    await draw(fbt("percent", 10));
    // the theme swaps the product section for a fresh copy: no totals yet, never set up
    const fresh = document.createElement("div");
    fresh.innerHTML = document.body.innerHTML;
    fresh.querySelector("[data-bundlebee-fbt]")!.removeAttribute("data-bb-init");
    fresh.querySelector("[data-bundlebee-fbt-total]")!.textContent = "";
    document.body.innerHTML = fresh.innerHTML;
    await vi.runAllTimersAsync();
    expect(total()).toBe("$40.50");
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

  test("the card has no add button of its own: the theme's Add to cart does the adding", async () => {
    await draw(fbt("percent", 10));
    expect(document.querySelector("[data-bundlebee-fbt-add]")).toBeNull();
    expect(document.querySelector("[data-bundlebee-fbt-add-one]")).toBeNull();
    expect(document.querySelectorAll("[data-bundlebee-fbt-toggle]")).toHaveLength(2);
  });

  describe("with the theme's own Add to cart button on the page", () => {
    const form = (extra = "") =>
      `<form action="/cart/add" method="post"><input name="id" value="10">${extra}<button type="submit" class="button button--primary">Add to cart</button></form>`;

    /** The order things happen in: our requests and the theme's add. */
    function record(options: { failAdd?: boolean } = {}) {
      const events: string[] = [];
      const bodies: { items: { id: number; properties?: Record<string, string> }[] }[] = [];
      window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        if (String(url).includes("/cart/add.js")) {
          events.push(`add ${body.items.map((item: { id: number }) => item.id).join(",")}`);
          bodies.push(body);
        }
        if (options.failAdd && String(url).includes("/cart/add.js")) return new Response("{}", { status: 422 });
        return new Response(JSON.stringify({ item_count: 1, items: [] }), { status: 200 });
      }) as typeof window.fetch;
      return { events, bodies };
    }

    /** The theme's own handler: it records that it ran and what the form carried. */
    function themeHandler(events: string[]) {
      const seen: { group: string | null } = { group: null };
      document.querySelector("form")!.addEventListener("submit", (event) => {
        event.preventDefault();
        seen.group = (document.querySelector('form [name="properties[_bb_group]"]') as HTMLInputElement | null)?.value ?? null;
        events.push("theme add-to-cart");
      });
      return seen;
    }

    const press = () => document.querySelector<HTMLButtonElement>("form button")!.click();

    test("the other products go in first, then the theme's add carries on as it always does", async () => {
      const { events, bodies } = record();
      await draw(fbt("percent", 10), form());
      const seen = themeHandler(events);
      press();
      await vi.runAllTimersAsync();
      expect(events).toEqual(["add 20,30", "theme add-to-cart"]);
      // nothing private is added to any line: the cart merges them as it always does
      expect(bodies[0]!.items.every((item) => item.properties?._bb_group === undefined)).toBe(true);
      expect(seen.group).toBeNull();
    });

    test("pressing Enter in the form (a submit with no click) works the same way", async () => {
      const { events } = record();
      await draw(fbt("percent", 10), form());
      themeHandler(events);
      document.querySelector("form")!.requestSubmit();
      await vi.runAllTimersAsync();
      expect(events).toEqual(["add 20,30", "theme add-to-cart"]);
    });

    test("does not add this page's product itself: the theme does that", async () => {
      const { events } = record();
      await draw(fbt("percent", 10), form());
      themeHandler(events);
      press();
      await vi.runAllTimersAsync();
      expect(events.join("|")).not.toContain("10");
    });

    test("untick every other product and only the theme's add happens, with no tag", async () => {
      const { events } = record();
      await draw(fbt("percent", 10), form());
      const seen = themeHandler(events);
      for (const toggle of document.querySelectorAll<HTMLInputElement>("[data-bundlebee-fbt-toggle]")) toggle.checked = false;
      press();
      await vi.runAllTimersAsync();
      expect(events).toEqual(["theme add-to-cart"]);
      expect(seen.group).toBeNull();
    });

    test("the theme gets the variant chosen on the card", async () => {
      const { events } = record();
      await draw(fbt("percent", 10), form());
      themeHandler(events);
      const main = document.querySelector<HTMLInputElement>("[data-main] [data-bundlebee-fbt-variant]")!;
      main.value = "55";
      press();
      await vi.runAllTimersAsync();
      expect(document.querySelector<HTMLInputElement>('form [name="id"]')!.value).toBe("55");
    });

    test("if the other products cannot be added, the theme's add does not run and the shopper is told", async () => {
      const { events } = record({ failAdd: true });
      await draw(fbt("percent", 10), form());
      themeHandler(events);
      press();
      await vi.runAllTimersAsync();
      expect(events).toEqual(["add 20,30"]);
      expect(document.querySelector("[data-bundlebee-fbt-status]")!.textContent).toBe("bundlebee.add_failed");
    });

    test("a press that is not on the product form is left alone", async () => {
      const { events } = record();
      await draw(fbt("percent", 10), form() + '<form action="/search"><button type="submit" id="other">Search</button></form>');
      document.querySelector('form[action="/search"]')!.addEventListener("submit", (event) => event.preventDefault());
      document.querySelector<HTMLButtonElement>("#other")!.click();
      await vi.runAllTimersAsync();
      expect(events).toEqual([]);
    });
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

describe("the gift bar for a gift limited to chosen products", () => {
  const limited = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote", products: [111] };
  const open = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };
  const item = (productId: number, price: number) => ({ key: `k${productId}`, product_id: productId, variant_id: productId * 10, quantity: 1, original_line_price: price, properties: {} });

  function start(gift: Record<string, unknown>, items: ReturnType<typeof item>[], page = "") {
    document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-product="${page}" data-money-format="\${{amount}}" data-bar="true" data-position="bottom" data-more="Add [amount] more to get a free [gift]" data-done="You got a free [gift]!">${JSON.stringify([gift])}</script>`;
    window.fetch = vi.fn(async (url: string) => {
      const body = String(url).includes("/cart.js") ? { item_count: items.length, items } : { items: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof window.fetch;
    load("bundlebee-gifts.js");
  }
  const bar = () => document.querySelector<HTMLElement>(".bundlebee-gift-bar")!;

  test("stays hidden on a page that is not one of its products, while the cart is empty", async () => {
    start(limited, [], "222");
    await vi.runAllTimersAsync();
    expect(bar().hidden).toBe(true);
  });

  test("stays hidden on pages that are not product pages, such as the cart page", async () => {
    start(limited, [], "");
    await vi.runAllTimersAsync();
    expect(bar().hidden).toBe(true);
  });

  test("shows on one of its products, even with an empty cart", async () => {
    start(limited, [], "111");
    await vi.runAllTimersAsync();
    expect(bar().hidden).toBe(false);
    expect(bar().textContent).toBe("Add $50.00 more to get a free Tote");
  });

  test("shows anywhere once one of its products is in the cart", async () => {
    start(limited, [item(111, 3000)], "222");
    await vi.runAllTimersAsync();
    expect(bar().hidden).toBe(false);
    expect(bar().textContent).toBe("Add $20.00 more to get a free Tote");
  });

  test("stays hidden when the cart holds only other products and the page is another product", async () => {
    start(limited, [item(222, 3000)], "333");
    await vi.runAllTimersAsync();
    expect(bar().hidden).toBe(true);
  });

  test("a gift for every product still shows on any page with an empty cart", async () => {
    start(open, [], "222");
    await vi.runAllTimersAsync();
    expect(bar().hidden).toBe(false);
    expect(bar().textContent).toBe("Add $50.00 more to get a free Tote");
  });
});

describe("the gift bar look from the app's setting", () => {
  const gift = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };
  const look = { background: "#7a3dff", text: "#ffffff", done: "#0b7a52" };

  function start(attributes: string) {
    document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-product="" data-money-format="\${{amount}}" data-more="Add [amount] more to get a free [gift]" data-done="You got a free [gift]!" ${attributes}>${JSON.stringify([gift])}</script>`;
    window.fetch = vi.fn(async (url: string) => {
      const body = String(url).includes("/cart.js") ? { item_count: 0, items: [] } : { items: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof window.fetch;
    load("bundlebee-gifts.js");
  }
  const bar = () => document.querySelector<HTMLElement>(".bundlebee-gift-bar")!;

  test("the bar takes its three colours from the setting", async () => {
    start(`data-bar="true" data-position="bottom" data-shape="bar" data-bar-bg="${look.background}" data-bar-fg="${look.text}" data-bar-done="${look.done}"`);
    await vi.runAllTimersAsync();
    expect(bar().style.getPropertyValue("--bb-bar-bg")).toBe("#7a3dff");
    expect(bar().style.getPropertyValue("--bb-bar-fg")).toBe("#ffffff");
    expect(bar().style.getPropertyValue("--bb-bar-done")).toBe("#0b7a52");
  });

  test("a colour that is not #rrggbb is ignored, so nothing odd reaches the page's style", async () => {
    start(`data-bar="true" data-position="bottom" data-bar-bg="red; background:url(x)" data-bar-fg="#fff" data-bar-done=""`);
    await vi.runAllTimersAsync();
    for (const name of ["--bb-bar-bg", "--bb-bar-fg", "--bb-bar-done"]) expect(bar().style.getPropertyValue(name)).toBe("");
  });

  test("the pill shape and the top position are class names the stylesheet knows", async () => {
    start(`data-bar="true" data-position="top" data-shape="pill"`);
    await vi.runAllTimersAsync();
    expect(bar().classList.contains("bundlebee-gift-bar--pill")).toBe(true);
    expect(bar().classList.contains("bundlebee-gift-bar--top")).toBe(true);
  });

  test("the standard full-width bar has no pill class", async () => {
    start(`data-bar="true" data-position="bottom" data-shape="bar"`);
    await vi.runAllTimersAsync();
    expect(bar().classList.contains("bundlebee-gift-bar--pill")).toBe(false);
    expect(bar().classList.contains("bundlebee-gift-bar--bottom")).toBe(true);
  });

  test("with the bar switched off in the app there is no bar at all", async () => {
    start(`data-bar="false" data-position="bottom" data-shape="bar" data-bar-bg="${look.background}"`);
    await vi.runAllTimersAsync();
    expect(document.querySelector(".bundlebee-gift-bar")).toBeNull();
  });
});

describe("the gift bar's 'you got a free gift' message", () => {
  const gift = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };
  const item = (price: number, ref?: string) => ({
    key: ref ? "gift-key" : "k",
    variant_id: ref ? 99 : 1,
    quantity: 1,
    original_line_price: price,
    properties: ref ? { _bb: ref } : {},
  });
  let items: ReturnType<typeof item>[] = [];
  const earned = () => [item(6000), item(0, "gift")];
  const short = () => [item(3000)];

  async function open(cart: typeof items) {
    items = cart;
    document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-money-format="\${{amount}}" data-bar="true" data-position="bottom" data-more="Add [amount] more to get a free [gift]" data-done="You got a free [gift]!">${JSON.stringify([gift])}</script>`;
    window.fetch = vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes("/cart.js") ? { item_count: items.length, items } : { items: [] }), { status: 200 })) as typeof window.fetch;
    load("bundlebee-gifts.js");
    await vi.advanceTimersByTimeAsync(500);
  }
  /** The shopper's cart changes (the theme's own request), and the script has time to react. */
  async function cartChanges(next: typeof items) {
    items = next;
    await window.fetch("/cart/change.js", { method: "POST", body: "{}" });
    await vi.advanceTimersByTimeAsync(500);
  }
  const bar = () => document.querySelector<HTMLElement>(".bundlebee-gift-bar")!;
  const away = () => bar().classList.contains("is-away");

  test("is shown when the gift is earned, fades after 3 seconds and is gone just after", async () => {
    await open(earned());
    expect(bar().hidden).toBe(false);
    expect(bar().textContent).toBe("You got a free Tote!");
    await vi.advanceTimersByTimeAsync(2000);
    expect(bar().hidden).toBe(false);
    expect(away()).toBe(false);
    await vi.advanceTimersByTimeAsync(700);
    expect(away()).toBe(true);
    expect(bar().hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(bar().hidden).toBe(true);
  });

  test("the message that says how much is left never hides by itself", async () => {
    await open(short());
    await vi.advanceTimersByTimeAsync(20000);
    expect(bar().hidden).toBe(false);
    expect(bar().textContent).toBe("Add $20.00 more to get a free Tote");
    expect(away()).toBe(false);
  });

  test("once it has gone, a cart change that still has the gift does not bring it back", async () => {
    await open(earned());
    await vi.advanceTimersByTimeAsync(4000);
    expect(bar().hidden).toBe(true);
    await cartChanges([item(7000), item(0, "gift")]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(bar().hidden).toBe(true);
  });

  test("comes back, for another 3 seconds, when the gift is lost and earned again", async () => {
    await open(earned());
    await vi.advanceTimersByTimeAsync(4000);
    expect(bar().hidden).toBe(true);
    await cartChanges(short());
    expect(bar().hidden).toBe(false);
    expect(bar().classList.contains("is-done")).toBe(false);
    await cartChanges(earned());
    expect(bar().hidden).toBe(false);
    expect(bar().classList.contains("is-done")).toBe(true);
    expect(away()).toBe(false);
    await vi.advanceTimersByTimeAsync(4000);
    expect(bar().hidden).toBe(true);
  });

  test("a cart change while the message is fading does not hide the new message that follows", async () => {
    await open(earned());
    await vi.advanceTimersByTimeAsync(2600);
    expect(away()).toBe(true);
    await cartChanges(short());
    await vi.advanceTimersByTimeAsync(3000);
    expect(bar().hidden).toBe(false);
    expect(away()).toBe(false);
    expect(bar().textContent).toBe("Add $20.00 more to get a free Tote");
  });
});
