import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const script = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundlebee-cart.js"), "utf8");

type Line = { key: string; handle: string; quantity?: number; properties?: Record<string, string> };
const line = (key: string, handle: string, group?: string, quantity = 1): Line => ({ key, handle, quantity, properties: group ? { _bb_group: group } : {} });

let cart: { items: Line[]; item_count: number };
let updates: Record<string, number>[];

function run() {
  delete (window as unknown as Record<string, unknown>).__bb_cart;
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes("/cart/update.js")) {
      const body = JSON.parse(String(init?.body));
      updates.push(body.updates);
      cart = {
        items: cart.items
          .filter((item) => body.updates[item.key] !== 0)
          .map((item) => (body.updates[item.key] ? { ...item, quantity: body.updates[item.key] } : item)),
        item_count: 0,
      };
    }
    return new Response(JSON.stringify({ ...cart, item_count: cart.items.length }), { status: 200 });
  }) as typeof window.fetch;
  new Function(script)();
  document.dispatchEvent(new Event("DOMContentLoaded"));
}

const flush = async () => {
  await vi.advanceTimersByTimeAsync(600);
};

beforeEach(() => {
  vi.useFakeTimers();
  updates = [];
  window.localStorage.setItem("bb_g", "1");
  document.head.innerHTML = '<script data-bundlebee-cart data-label="Set"></script>';
  // a fresh <body> each time, so the observers of earlier runs are left behind
  document.documentElement.replaceChild(document.createElement("body"), document.body);
  document.body.innerHTML =
    '<table><tr class="cart-item" id="CartItem-1"><td><a href="/products/ring">Ring</a></td></tr>' +
    '<tr class="cart-item" id="CartItem-2"><td><a href="/products/pendant">Pendant</a></td></tr>' +
    '<tr class="cart-item" id="CartItem-3"><td><a href="/products/chain">Chain</a></td></tr></table>';
});

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("cart lines added together", () => {
  test("are drawn as one block, with a label on the first line only", async () => {
    cart = { items: [line("a", "ring", "x1-2"), line("b", "pendant", "x1-2"), line("c", "chain")], item_count: 3 };
    run();
    await flush();
    const rows = [...document.querySelectorAll(".cart-item")];
    expect(rows.map((row) => row.classList.contains("bb-g"))).toEqual([true, true, false]);
    expect(document.querySelectorAll(".bb-g-tag")).toHaveLength(1);
    expect(rows[0].querySelector(".bb-g-tag")!.textContent).toContain("Set");
  });

  test("lines that were not added together are left alone", async () => {
    cart = { items: [line("a", "ring"), line("b", "pendant"), line("c", "chain")], item_count: 3 };
    run();
    await flush();
    expect(document.querySelectorAll(".bb-g")).toHaveLength(0);
  });

  test("when one is removed in the theme, the rest of its block is removed too", async () => {
    // the theme already removed the ring: only one of the two tagged lines is left
    cart = { items: [line("b", "pendant", "x1-2"), line("c", "chain")], item_count: 2 };
    run();
    await flush();
    expect(updates).toEqual([{ b: 0 }]);
  });

  test("a whole block is left in the cart", async () => {
    cart = { items: [line("a", "ring", "x1-2"), line("b", "pendant", "x1-2")], item_count: 2 };
    run();
    await flush();
    expect(updates).toEqual([]);
  });

  test("a change the theme makes through fetch is noticed", async () => {
    cart = { items: [line("a", "ring", "x1-2"), line("b", "pendant", "x1-2")], item_count: 2 };
    run();
    await flush();
    cart = { items: [line("b", "pendant", "x1-2")], item_count: 1 };
    await window.fetch("/cart/change.js", { method: "POST", body: "{}" });
    await flush();
    expect(updates).toEqual([{ b: 0 }]);
  });

  test("changing one line's quantity changes the rest of its block by the same factor", async () => {
    cart = { items: [line("a", "ring", "x1-2", 1), line("b", "pendant", "x1-2", 2)], item_count: 3 };
    run();
    await flush();
    expect(updates).toEqual([]);
    // the shopper raises the ring from 1 to 3 in the theme
    cart = { items: [line("a", "ring", "x1-2", 3), line("b", "pendant", "x1-2", 2)], item_count: 5 };
    await window.fetch("/cart/change.js", { method: "POST", body: "{}" });
    await flush();
    expect(updates).toEqual([{ b: 6 }]);
    expect(cart.items.map((item) => item.quantity)).toEqual([3, 6]);
  });

  test("nothing is rescaled when the change is not on a block", async () => {
    cart = { items: [line("a", "ring", undefined, 1), line("c", "chain", undefined, 1)], item_count: 2 };
    run();
    await flush();
    cart = { items: [line("a", "ring", undefined, 4), line("c", "chain", undefined, 1)], item_count: 5 };
    await window.fetch("/cart/change.js", { method: "POST", body: "{}" });
    await flush();
    expect(updates).toEqual([]);
  });
});

describe("a pack that is still being added", () => {
  const pending = (count: number) => ((window as unknown as Record<string, unknown>).__bbPending = count);
  const busyAdds = (count: number) => ((window as unknown as Record<string, unknown>).__bbBusy = count);

  afterEach(() => {
    pending(0);
    busyAdds(0);
  });

  test("is not taken apart while its other sizes are still on their way", async () => {
    pending(1);
    cart = { items: [line("a", "ring", "x1-2"), line("c", "chain")], item_count: 2 };
    run();
    await flush();
    expect(updates).toEqual([]);
    cart = { items: [line("a", "ring", "x1-2"), line("b", "pendant", "x1-2"), line("c", "chain")], item_count: 3 };
    pending(0);
    await window.fetch("/cart/add.js", { method: "POST", body: "{}" });
    await flush();
    expect(updates).toEqual([]);
    expect(cart.items.map((item) => item.key)).toEqual(["a", "b", "c"]);
  });

  test("is not taken apart while the theme's own add is still on its way", async () => {
    busyAdds(1);
    cart = { items: [line("a", "ring", "x1-2")], item_count: 1 };
    run();
    await flush();
    expect(updates).toEqual([]);
  });

  test("a pack whose other sizes never arrived is removed once nothing more is on its way", async () => {
    pending(1);
    cart = { items: [line("a", "ring", "x1-2"), line("c", "chain")], item_count: 2 };
    run();
    await flush();
    expect(updates).toEqual([]);
    pending(0);
    await window.fetch("/cart/add.js", { method: "POST", body: "{}" });
    await flush();
    expect(updates).toEqual([{ a: 0 }]);
  });

  test("is not held for ever when an add never reports back", async () => {
    pending(1);
    cart = { items: [line("a", "ring", "x1-2")], item_count: 1 };
    run();
    await vi.advanceTimersByTimeAsync(15000);
    expect(updates).toEqual([{ a: 0 }]);
  });
});

describe("cart lines in other themes' markup", () => {
  const row = (handle: string, line: number) =>
    `<div class="cart-row" data-test-row="${handle}"><a class="media" href="/products/${handle}?variant=${line}0"><img alt=""></a>` +
    `<div class="details"><a class="cart-item__name" href="/products/${handle}?variant=${line}0">${handle}</a><span class="cart-item__price">$1</span></div>` +
    `<input type="number" name="updates[]" value="1"><a href="/cart/change?line=${line}&quantity=0" class="remove">Remove</a></div>`;

  test("a block of div rows with no keys or ids is found by each row's product link and controls", async () => {
    document.body.innerHTML = `<div class="cart-items">${row("ring", 1)}${row("pendant", 2)}${row("chain", 3)}</div>`;
    cart = { items: [line("a", "ring", "x1-2"), line("b", "pendant", "x1-2"), line("c", "chain")], item_count: 3 };
    run();
    await flush();
    const rows = [...document.querySelectorAll<HTMLElement>("[data-test-row]")];
    expect(rows.map((item) => item.classList.contains("bb-g"))).toEqual([true, true, false]);
    // the whole row is marked, not an inner piece of it such as the name
    expect(document.querySelector(".cart-item__name")!.classList.contains("bb-g")).toBe(false);
    expect(document.querySelectorAll(".bb-g-tag")).toHaveLength(1);
    expect(rows[0]!.firstElementChild!.classList.contains("bb-g-tag")).toBe(true);
  });

  test("two lines of the same product are told apart by their own rows", async () => {
    document.body.innerHTML = `<div class="cart-items">${row("ring", 1)}${row("ring", 2)}${row("chain", 3)}</div>`;
    cart = { items: [line("a", "ring", "x1-2"), line("b", "ring", "x1-2"), line("c", "chain")], item_count: 3 };
    run();
    await flush();
    expect([...document.querySelectorAll<HTMLElement>("[data-test-row]")].map((item) => item.classList.contains("bb-g"))).toEqual([true, true, false]);
  });
});

