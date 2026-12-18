import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * "Buy it now" leaves the page for the checkout, so it asks the gift script to bring the cart up to date first and waits
 * for the answer: a "bundlebee:sync-gifts" event carrying a `done` function that is called when the gifts are settled.
 */
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

const TOTE = { id: "gift", title: "Tote", variant: "99", quantity: 1, kind: "subtotal", value: 50, name: "Tote" };
const item = (productId: number, price: number) => ({ key: "k" + productId, product_id: productId, variant_id: productId * 10, quantity: 1, original_line_price: price, properties: {} });

function start(cartStatus = 200) {
  document.body.innerHTML = `<script type="application/json" data-bundlebee-gifts data-money-format="$" data-bar="false">${JSON.stringify([TOTE])}</script>`;
  const calls: string[] = [];
  window.fetch = vi.fn(async (url: string) => {
    calls.push(String(url));
    if (String(url).includes("/cart.js")) return cartStatus === 200 ? json({ item_count: 1, items: [item(222, 6000)] }) : new Response("no", { status: cartStatus });
    return json({ items: [] });
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-gifts.js`, "utf8"));
  return calls;
}

const ask = (done: () => void) => document.dispatchEvent(new CustomEvent("bundlebee:sync-gifts", { detail: { done } }));

beforeEach(() => {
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
  document.body.innerHTML = "";
});

describe("a request to bring the free gifts up to date", () => {
  test("is answered once, after the gift has been added", async () => {
    const calls = start();
    await vi.runAllTimersAsync();
    const before = calls.filter((url) => url.includes("/cart/add.js")).length;
    const done = vi.fn();
    ask(done);
    expect(done).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(done).toHaveBeenCalledTimes(1);
    expect(calls.filter((url) => url.includes("/cart/add.js")).length).toBeGreaterThan(before);
  });

  test("is answered even when the cart cannot be read, so the shopper is never left waiting", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    start(500);
    await vi.runAllTimersAsync();
    const done = vi.fn();
    ask(done);
    await vi.runAllTimersAsync();
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("two requests while one is running are both answered", async () => {
    start();
    await vi.runAllTimersAsync();
    const first = vi.fn();
    const second = vi.fn();
    ask(first);
    ask(second);
    await vi.runAllTimersAsync();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  test("a request with no answer function still brings the gifts up to date", async () => {
    const calls = start();
    await vi.runAllTimersAsync();
    const before = calls.length;
    document.dispatchEvent(new CustomEvent("bundlebee:sync-gifts"));
    await vi.runAllTimersAsync();
    expect(calls.length).toBeGreaterThan(before);
  });
});
