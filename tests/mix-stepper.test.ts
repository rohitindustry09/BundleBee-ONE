import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const script = readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-mix.js`, "utf8");

type Item = { key: string; variant_id: number; product_id: number; quantity: number; properties?: Record<string, string> };
let cart: Item[];
let calls: { url: string; body: unknown }[];

const row = (variant: number) =>
  `<li class="bundlebee-fbt__item"><input type="hidden" data-bundlebee-mix-variant value="${variant}">` +
  `<span class="bundlebee-step"><button type="button" data-bundlebee-mix-less disabled>-</button><span data-bundlebee-mix-count>0</span><button type="button" data-bundlebee-mix-more>+</button></span></li>`;

function page() {
  document.body.innerHTML =
    '<div data-bundlebee-mix data-choose="3" data-pool="1,2,3" data-message-more="[have] of [need] chosen. Add [more] more to save." data-message-done="Your mix qualifies for the discount.">' +
    '<div data-bundlebee-mix-card><span data-bundlebee-mix-bar></span><p data-bundlebee-mix-progress></p></div>' +
    `<ul>${row(11)}${row(22)}${row(33)}</ul></div>`;
}

function load() {
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url: String(url), body });
    if (String(url).includes("/cart/add.js")) {
      for (const item of body.items as { id: number; quantity: number }[]) {
        const line = cart.find((entry) => entry.variant_id === item.id);
        if (line) line.quantity += item.quantity;
        else cart.push({ key: `k${item.id}`, variant_id: item.id, product_id: Math.floor(item.id / 11), quantity: item.quantity });
      }
    }
    if (String(url).includes("/cart/change.js")) {
      const line = cart.find((entry) => entry.key === body.id)!;
      line.quantity = body.quantity;
      cart = cart.filter((entry) => entry.quantity > 0);
    }
    return new Response(JSON.stringify({ items: cart, item_count: cart.reduce((sum, entry) => sum + entry.quantity, 0) }), { status: 200 });
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(script);
}

const press = async (selector: string, index: number) => {
  document.querySelectorAll<HTMLButtonElement>(selector)[index]!.click();
  await vi.runAllTimersAsync();
};
const counts = () => [...document.querySelectorAll("[data-bundlebee-mix-count]")].map((node) => node.textContent);
const words = () => document.querySelector("[data-bundlebee-mix-progress]")!.textContent;
const bar = () => (document.querySelector("[data-bundlebee-mix-bar]") as HTMLElement).style.width;

beforeEach(() => {
  vi.useFakeTimers();
  cart = [];
  calls = [];
  page();
});
afterEach(() => vi.useRealTimers());

describe("the mix and match stepper", () => {
  test("starts at 0 for every product, with the minus disabled and the words showing the way", async () => {
    load();
    await vi.runAllTimersAsync();
    expect(counts()).toEqual(["0", "0", "0"]);
    expect([...document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")].every((button) => button.disabled)).toBe(true);
    expect(words()).toBe("0 of 3 chosen. Add 3 more to save.");
    expect(bar()).toBe("0%");
  });

  test("+ is all a shopper needs: it adds one to the cart and the number, the bar and the words follow", async () => {
    load();
    await vi.runAllTimersAsync();
    await press("[data-bundlebee-mix-more]", 0);
    expect(calls.find((call) => call.url.includes("/cart/add.js"))!.body).toEqual({ items: [{ id: 11, quantity: 1 }] });
    expect(counts()).toEqual(["1", "0", "0"]);
    expect(words()).toBe("1 of 3 chosen. Add 2 more to save.");
    expect(bar()).toBe("33%");
    expect(document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")[0]!.disabled).toBe(false);
  });

  test("a full mix lights up as done, and one more starts the next mix", async () => {
    load();
    await vi.runAllTimersAsync();
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2);
    expect(words()).toBe("Your mix qualifies for the discount.");
    expect(bar()).toBe("100%");
    expect(document.querySelector("[data-bundlebee-mix-card]")!.classList.contains("is-done")).toBe(true);
    await press("[data-bundlebee-mix-more]", 0);
    expect(counts()).toEqual(["2", "1", "1"]);
    expect(words()).toBe("1 of 3 chosen. Add 2 more to save.");
  });

  test("− takes one away from the cart", async () => {
    load();
    await vi.runAllTimersAsync();
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 1);
    expect(counts()).toEqual(["0", "2", "0"]);
    await press("[data-bundlebee-mix-less]", 1);
    expect(calls.filter((call) => call.url.includes("/cart/change.js")).at(-1)!.body).toEqual({ id: "k22", quantity: 1 });
    expect(counts()).toEqual(["0", "1", "0"]);
    await press("[data-bundlebee-mix-less]", 1);
    expect(counts()).toEqual(["0", "0", "0"]);
    expect(document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")[1]!.disabled).toBe(true);
  });

  test("a free gift in the cart does not count toward the mix", async () => {
    cart = [{ key: "g", variant_id: 33, product_id: 3, quantity: 1, properties: { _bb: "gift1" } }];
    load();
    await vi.runAllTimersAsync();
    expect(counts()).toEqual(["0", "0", "0"]);
  });
});
