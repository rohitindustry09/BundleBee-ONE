import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * How quickly a free gift is added and taken away after the theme changes the cart, and how many requests that takes.
 * A store's cart requests are slow (about a second each on a busy store), so every extra one the script makes is felt.
 */
const script = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundlebee-gifts.js"), "utf8");
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

const TOTE = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };
interface Line {
  key: string;
  product_id: number;
  variant_id: number;
  quantity: number;
  original_line_price: number;
  properties: Record<string, string>;
}
const paid = (price = 6000): Line => ({ key: "paid", product_id: 111, variant_id: 1110, quantity: 1, original_line_price: price, properties: {} });
const giftLine = (): Line => ({ key: "gift-key", product_id: 9, variant_id: 99, quantity: 1, original_line_price: 0, properties: { _bb: "gift" } });

interface Call {
  url: string;
  at: number;
  body?: { items?: { properties?: Record<string, string> }[] };
}

/** A store with a cart and a response time: what the script asks for, and when. */
function store(items: Line[], options: { latency?: number; dropFirstGiftAdd?: boolean } = {}) {
  const latency = options.latency ?? 0;
  const state = { items: [...items], giftAdds: 0 };
  const calls: Call[] = [];
  const cart = () => ({ item_count: state.items.reduce((sum, line) => sum + line.quantity, 0), items: state.items });
  document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-money-format="\${{amount}}" data-bar="false">${JSON.stringify([TOTE])}</script>`;
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: String(url), at: Date.now(), body });
    await sleep(latency);
    if (/\/cart\.js/.test(String(url))) return json(cart());
    if (/\/cart\/add\.js/.test(String(url))) {
      const isGift = Boolean(body?.items?.[0]?.properties?._bb);
      if (isGift) state.giftAdds += 1;
      if (!(isGift && options.dropFirstGiftAdd && state.giftAdds === 1)) state.items.push(isGift ? giftLine() : paid());
      return json({ items: body?.items ?? [] });
    }
    if (/\/cart\/change\.js/.test(String(url))) {
      state.items = state.items.filter((line) => line.key !== body?.id);
      return json(cart());
    }
    return json({});
  }) as typeof window.fetch;
  (0, eval)(script);
  return { state, calls };
}

/** The theme's own cart request, made through the page's fetch. Returns when it finished. */
async function themeCall(url: string, body: unknown, latency = 0): Promise<number> {
  const pending = window.fetch(url, { method: "POST", body: JSON.stringify(body) });
  await vi.advanceTimersByTimeAsync(latency);
  await pending;
  return Date.now();
}

const reads = (calls: Call[]) => calls.filter((call) => /\/cart\.js/.test(call.url)).length;
const giftAdds = (calls: Call[]) => calls.filter((call) => /\/cart\/add\.js/.test(call.url) && call.body?.items?.[0]?.properties?._bb);
const gifts = (calls: Call[]) => calls.filter((call) => /\/cart\/change\.js/.test(call.url));

beforeEach(() => {
  vi.useFakeTimers();
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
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
  document.body.innerHTML = "";
});

describe("adding a free gift after the theme adds a product", () => {
  async function themeAdds(latency = 0) {
    const shop = store([], { latency });
    await vi.advanceTimersByTimeAsync(2000);
    shop.calls.length = 0;
    const themeDoneAt = await themeCall("/cart/add.js", { items: [{ id: 1110, quantity: 1 }] }, latency);
    return { ...shop, themeDoneAt };
  }

  test("starts adding the gift within a fraction of a second of the theme's add finishing", async () => {
    const { calls, themeDoneAt } = await themeAdds();
    await vi.advanceTimersByTimeAsync(3000);
    const [add] = giftAdds(calls);
    expect(add).toBeDefined();
    expect(add!.at - themeDoneAt).toBeLessThanOrEqual(120);
  });

  test("adds the gift and reads the cart only twice: once to decide, once to tell the theme", async () => {
    const { calls, state } = await themeAdds();
    await vi.advanceTimersByTimeAsync(5000);
    expect(giftAdds(calls)).toHaveLength(1);
    expect(state.items.map((line) => line.key)).toEqual(["paid", "gift-key"]);
    expect(reads(calls)).toBe(2);
  });

  test("tells the theme's drawer to redraw as soon as the gift is in the cart, without waiting for another read of the cart", async () => {
    const latency = 200;
    const { calls } = await themeAdds(latency);
    let announcedAt = 0;
    document.addEventListener("bundlebee:cart-updated", () => {
      announcedAt = Date.now();
    });
    await vi.advanceTimersByTimeAsync(6000);
    const [add] = giftAdds(calls);
    expect(announcedAt).toBeGreaterThan(0);
    expect(announcedAt - (add!.at + latency)).toBeLessThanOrEqual(50);
  });

  test("the generic cart events still carry the cart as it is after the gift", async () => {
    const { calls } = await themeAdds(50);
    const seen: { name: string; count: number }[] = [];
    for (const name of ["cart:updated", "cart:refresh", "cart-drawer:refresh"]) {
      document.addEventListener(name, (event) => seen.push({ name, count: (event as CustomEvent).detail.cart.item_count }));
    }
    document.body.insertAdjacentHTML("beforeend", '<span class="cart-count-bubble"><span id="count">1</span></span>');
    await vi.advanceTimersByTimeAsync(6000);
    expect(giftAdds(calls)).toHaveLength(1);
    expect(seen).toEqual([
      { name: "cart:updated", count: 2 },
      { name: "cart:refresh", count: 2 },
      { name: "cart-drawer:refresh", count: 2 },
    ]);
    expect(document.getElementById("count")!.textContent).toBe("2");
  });

  test("still looks again, from the cart it already has, when a gift did not stay in the cart", async () => {
    const shop = store([], { dropFirstGiftAdd: true });
    await vi.advanceTimersByTimeAsync(2000);
    shop.calls.length = 0;
    await themeCall("/cart/add.js", { items: [{ id: 1110, quantity: 1 }] });
    await vi.advanceTimersByTimeAsync(6000);
    expect(giftAdds(shop.calls)).toHaveLength(2);
    expect(shop.state.items.map((line) => line.key)).toEqual(["paid", "gift-key"]);
    expect(reads(shop.calls)).toBe(3);
  });

  test("looks again from a fresh read when the cart changed again while it was working", async () => {
    const shop = store([], { latency: 100 });
    await vi.advanceTimersByTimeAsync(2000);
    shop.calls.length = 0;
    await themeCall("/cart/add.js", { items: [{ id: 1110, quantity: 1 }] }, 100);
    await vi.advanceTimersByTimeAsync(250);
    // the theme changes the cart again while the first pass is still adding the gift
    await themeCall("/cart/change.js", { id: "paid", quantity: 0 }, 100);
    await vi.advanceTimersByTimeAsync(8000);
    expect(shop.state.items).toEqual([]);
  });
});

describe("taking the gift away after the theme removes the product", () => {
  async function themeRemoves(latency = 0) {
    const shop = store([paid(), giftLine()], { latency });
    await vi.advanceTimersByTimeAsync(3000);
    shop.calls.length = 0;
    const doneAt = await themeCall("/cart/change.js", { id: "paid", quantity: 0 }, latency);
    return { ...shop, doneAt };
  }

  test("removes the gift within a fraction of a second, so it is not left showing at full price", async () => {
    const { calls, doneAt } = await themeRemoves();
    await vi.advanceTimersByTimeAsync(3000);
    const removal = gifts(calls).find((call) => (call.body as { id?: string } | undefined)?.id === "gift-key");
    expect(removal).toBeDefined();
    expect(removal!.at - doneAt).toBeLessThanOrEqual(120);
  });

  test("takes two reads of the cart at most: one to decide, one to tell the theme", async () => {
    const { calls, state } = await themeRemoves();
    await vi.advanceTimersByTimeAsync(5000);
    expect(state.items).toEqual([]);
    // the theme's own removal is one of the calls counted as a change; only reads are counted here
    expect(reads(calls)).toBe(2);
  });
});
