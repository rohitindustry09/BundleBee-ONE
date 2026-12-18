import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const assets = resolve(__dirname, "../extensions/bundle-picker/assets");
const read = (file: string) => readFileSync(resolve(assets, file), "utf8");
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

function load(script: string) {
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(read(script));
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = "";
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
  delete (window as unknown as Record<string, unknown>).publish;
  delete (window as unknown as Record<string, unknown>).PUB_SUB_EVENTS;
  document.body.innerHTML = "";
});

describe("a free gift for chosen products", () => {
  const TOTE = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };
  const line = (productId: number, price: number, ref?: string, key = "k") => ({
    key,
    product_id: productId,
    variant_id: ref ? 99 : productId * 10,
    quantity: 1,
    original_line_price: price,
    properties: ref ? { _bb: ref } : {},
  });

  function start(gift: Record<string, unknown>, items: ReturnType<typeof line>[]) {
    document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-money-format="\${{amount}}" data-bar="false">${JSON.stringify([gift])}</script>`;
    const calls: { url: string; body?: Record<string, unknown> }[] = [];
    window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return json(String(url).includes("/cart.js") ? { item_count: items.length, items } : { items: [] });
    }) as typeof window.fetch;
    load("bundlebee-gifts.js");
    return calls;
  }
  const changed = (calls: { url: string }[]) => calls.filter((call) => /\/cart\/(add|change)\.js/.test(call.url));

  test("goes when its product is no longer in the cart, even if other things still add up to the amount", async () => {
    const calls = start({ ...TOTE, products: [111] }, [line(222, 6000), line(0, 0, "gift", "gift-key")]);
    await vi.runAllTimersAsync();
    const change = calls.find((call) => call.url.includes("/cart/change.js"))!;
    expect(change.body).toEqual({ id: "gift-key", quantity: 0 });
  });

  test("stays while its product is in the cart", async () => {
    const calls = start({ ...TOTE, products: [111] }, [line(111, 6000), line(0, 0, "gift", "gift-key")]);
    await vi.runAllTimersAsync();
    expect(changed(calls)).toEqual([]);
  });

  test("is added when its product is in the cart and the amount is reached", async () => {
    const calls = start({ ...TOTE, products: [111] }, [line(111, 6000)]);
    await vi.runAllTimersAsync();
    expect(calls.find((call) => call.url.includes("/cart/add.js"))!.body).toEqual({ items: [{ id: 99, quantity: 1, properties: { _bb: "gift" } }] });
  });

  test("is not added for other products even when they reach the amount", async () => {
    const calls = start({ ...TOTE, products: [111] }, [line(222, 6000)]);
    await vi.runAllTimersAsync();
    expect(changed(calls)).toEqual([]);
  });

  test("a gift with no product list still works on the whole cart, as before", async () => {
    const calls = start(TOTE, [line(222, 6000)]);
    await vi.runAllTimersAsync();
    expect(calls.some((call) => call.url.includes("/cart/add.js"))).toBe(true);
  });

  test("an empty product list means every product, as before", async () => {
    const calls = start({ ...TOTE, products: [] }, [line(222, 6000)]);
    await vi.runAllTimersAsync();
    expect(calls.some((call) => call.url.includes("/cart/add.js"))).toBe(true);
  });
});

describe("telling the theme's cart that BundleBee changed it", () => {
  const cart = { item_count: 2, items: [] };
  const announce = () => document.dispatchEvent(new CustomEvent("bundlebee:cart-updated", { detail: { cart } }));

  test("a Dawn drawer is redrawn inside, keeping its overlay and open state, and the theme's own cart-update message is left alone", async () => {
    // That message makes Dawn paste the cart PAGE's items into the drawer, which drops the drawer's form and breaks Check out.
    document.body.innerHTML =
      '<div id="shopify-section-cart-drawer" class="shopify-section"><cart-drawer class="drawer is-empty active"><div id="CartDrawer"><div id="CartDrawer-Overlay"></div><div class="drawer__inner"><p>old</p></div></div></cart-drawer></div>';
    const overlay = document.getElementById("CartDrawer-Overlay");
    const fresh =
      '<div id="shopify-section-cart-drawer" class="shopify-section"><cart-drawer class="drawer"><div id="CartDrawer"><div id="CartDrawer-Overlay"></div><div class="drawer__inner"><form id="CartDrawer-Form"></form><p>new: free gift</p><button form="CartDrawer-Form" name="checkout">Check out</button></div></div></cart-drawer></div>';
    const publish = vi.fn();
    (window as unknown as Record<string, unknown>).publish = publish;
    (window as unknown as Record<string, unknown>).PUB_SUB_EVENTS = { cartUpdate: "cart-update" };
    window.fetch = vi.fn(async () => json({ "cart-drawer": fresh })) as typeof window.fetch;
    load("bundlebee-theme.js");
    announce();
    await vi.runAllTimersAsync();
    const drawer = document.querySelector("cart-drawer")!;
    expect(drawer.querySelector(".drawer__inner")!.innerHTML).toContain("new: free gift");
    // the checkout button's form is back, so Check out has something to submit
    const checkout = drawer.querySelector("button[name=checkout]")!;
    expect(document.getElementById(checkout.getAttribute("form")!)).not.toBeNull();
    expect(document.getElementById("CartDrawer-Overlay")).toBe(overlay);
    expect(drawer.classList.contains("active")).toBe(true);
    expect(drawer.classList.contains("is-empty")).toBe(false);
    expect(publish).not.toHaveBeenCalled();
  });

  test("a theme with a cart drawer and no such message has the drawer redrawn from its own section", async () => {
    document.body.innerHTML = '<div id="shopify-section-cart-drawer" class="shopify-section"><cart-drawer id="CartDrawer" class="active"><p>old</p></cart-drawer></div>';
    const urls: string[] = [];
    window.fetch = vi.fn(async (url: string) => {
      urls.push(String(url));
      return json({ "cart-drawer": '<div id="shopify-section-cart-drawer"><cart-drawer id="CartDrawer"><p>new: free gift</p></cart-drawer></div>' });
    }) as typeof window.fetch;
    load("bundlebee-theme.js");
    announce();
    await vi.runAllTimersAsync();
    expect(urls).toEqual(["/?sections=cart-drawer"]);
    const drawer = document.querySelector("cart-drawer")!;
    expect(drawer.innerHTML).toContain("new: free gift");
    // the drawer itself stays, so it stays open
    expect(drawer.classList.contains("active")).toBe(true);
  });

  test("a theme with no cart drawer is left alone", async () => {
    document.body.innerHTML = "<main><p>page</p></main>";
    const fetchMock = vi.fn(async () => json({}));
    window.fetch = fetchMock as typeof window.fetch;
    load("bundlebee-theme.js");
    announce();
    await vi.runAllTimersAsync();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toBe("<main><p>page</p></main>");
  });

  test("a drawer section that cannot be read leaves the drawer as it was", async () => {
    document.body.innerHTML = '<div id="shopify-section-cart-drawer" class="shopify-section"><cart-drawer><p>old</p></cart-drawer></div>';
    window.fetch = vi.fn(async () => new Response("nope", { status: 500 })) as typeof window.fetch;
    load("bundlebee-theme.js");
    announce();
    await vi.runAllTimersAsync();
    expect(document.querySelector("cart-drawer")!.innerHTML).toBe("<p>old</p>");
  });
});
