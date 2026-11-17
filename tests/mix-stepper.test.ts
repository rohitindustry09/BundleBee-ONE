import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const script = readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-mix.js`, "utf8");

type Item = { key: string; variant_id: number; product_id: number; quantity: number; properties?: Record<string, string> };
type Call = { url: string; body: { items?: { id: number; quantity: number; properties?: Record<string, string> }[] } };

let cart: Item[];
let calls: Call[];
let fail = false;
let themeRan: { quantity: string; id: string; group: string | null }[];

const row = (product: number, variant: number) =>
  `<li class="bundlebee-fbt__item" data-product="${product}" data-count="0"><input type="hidden" data-bundlebee-mix-variant value="${variant}">` +
  `<span data-bundlebee-mix-incart hidden></span>` +
  `<span class="bundlebee-step"><button type="button" data-bundlebee-mix-less disabled>-</button><span data-bundlebee-mix-count>0</span><button type="button" data-bundlebee-mix-more>+</button></span></li>`;

const addToMockCart = (variant: number, quantity: number) => {
  const line = cart.find((entry) => entry.variant_id === variant);
  if (line) line.quantity += quantity;
  else cart.push({ key: `k${variant}`, variant_id: variant, product_id: variant / 11, quantity });
};

/** A product page (product 1) with the theme's own form, and a mix of products 1, 2 and 3. */
function page() {
  document.body.innerHTML =
    '<form action="/cart/add" method="post"><input name="id" value="11"><input name="quantity" value="1"><button type="submit" id="theme-add">Add to cart</button></form>' +
    '<div data-bundlebee-mix data-choose="3" data-pool="1,2,3" data-current="1" data-added="Added" data-failed="Could not add" data-incart="In your cart: [count]" data-message-more="[have] of [need] in your mix. Add [more] more to save." data-message-done="Your mix qualifies for the discount.">' +
    '<div data-bundlebee-mix-card><span data-bundlebee-mix-bar></span><p data-bundlebee-mix-progress></p></div>' +
    `<ul>${row(1, 11)}${row(2, 22)}${row(3, 33)}</ul><p data-bundlebee-mix-status hidden></p></div>`;
  // the theme's own add: it puts this page's product in the cart, as the real one would
  document.querySelector("#theme-add")!.addEventListener("click", (event) => {
    event.preventDefault();
    const form = document.querySelector("form")!;
    const ran = {
      quantity: (form.querySelector('[name="quantity"]') as HTMLInputElement).value,
      id: (form.querySelector('[name="id"]') as HTMLInputElement).value,
      group: (form.querySelector('[name="properties[_bb_group]"]') as HTMLInputElement | null)?.value ?? null,
    };
    themeRan.push(ran);
    addToMockCart(Number(ran.id), Number(ran.quantity));
  });
}

function load() {
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ url: String(url), body });
    if (String(url).includes("/cart/add.js")) {
      if (fail) return new Response("{}", { status: 422 });
      for (const item of body.items as { id: number; quantity: number }[]) addToMockCart(item.id, item.quantity);
    }
    return new Response(JSON.stringify({ items: cart, item_count: cart.reduce((sum, entry) => sum + entry.quantity, 0) }), { status: 200 });
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(script);
}

const settle = () => vi.advanceTimersByTimeAsync(1500);
const press = async (selector: string, index = 0, times = 1) => {
  for (let n = 0; n < times; n += 1) document.querySelectorAll<HTMLButtonElement>(selector)[index]!.click();
  await settle();
};
const counts = () => [...document.querySelectorAll("[data-bundlebee-mix-count]")].map((node) => node.textContent);
const inCart = () => [...document.querySelectorAll<HTMLElement>("[data-bundlebee-mix-incart]")].map((node) => (node.hidden ? "" : node.textContent));
const words = () => document.querySelector("[data-bundlebee-mix-progress]")!.textContent;
const bar = () => (document.querySelector("[data-bundlebee-mix-bar]") as HTMLElement).style.width;
const addCalls = () => calls.filter((call) => call.url.includes("/cart/add.js"));

// the script puts listeners on the document each time it runs: forget them between tests
const added: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const nativeAdd = document.addEventListener.bind(document);

function start(existing: Item[] = []) {
  cart = existing;
  page();
  load();
  return settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  fail = false;
  themeRan = [];
  document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    added.push([type, listener, options]);
    nativeAdd(type, listener, options);
  }) as typeof document.addEventListener;
});
afterEach(() => {
  vi.useRealTimers();
  for (const [type, listener, options] of added.splice(0)) document.removeEventListener(type, listener, options);
  document.addEventListener = nativeAdd as typeof document.addEventListener;
});

describe("the mix and match stepper only changes what is chosen on the page", () => {
  test("starts at 0 for every product, minus disabled, with the words showing the way", async () => {
    await start();
    expect(counts()).toEqual(["0", "0", "0"]);
    expect([...document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")].every((button) => button.disabled)).toBe(true);
    expect(words()).toBe("0 of 3 in your mix. Add 3 more to save.");
    expect(bar()).toBe("0%");
    expect(inCart()).toEqual(["", "", ""]);
  });

  test("+ and - change the number, the bar and the words, and send nothing to the cart", async () => {
    await start();
    calls = [];
    await press("[data-bundlebee-mix-more]", 1, 2);
    expect(counts()).toEqual(["0", "2", "0"]);
    expect(words()).toBe("2 of 3 in your mix. Add 1 more to save.");
    expect(bar()).toBe("67%");
    await press("[data-bundlebee-mix-less]", 1);
    expect(counts()).toEqual(["0", "1", "0"]);
    expect(addCalls()).toEqual([]);
  });

  test("the minus stops at 0", async () => {
    await start();
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-less]", 0);
    expect(counts()).toEqual(["0", "0", "0"]);
    expect(document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")[0]!.disabled).toBe(true);
  });

  test("a full mix says so, and one more starts the next", async () => {
    await start();
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2);
    expect(words()).toBe("Your mix qualifies for the discount.");
    expect(bar()).toBe("100%");
    await press("[data-bundlebee-mix-more]", 0);
    expect(words()).toBe("1 of 3 in your mix. Add 2 more to save.");
  });
});

describe("what is already in the cart counts toward the mix", () => {
  test("the bar starts where the cart is, and each row says how many of it are in the cart", async () => {
    await start([{ key: "a", variant_id: 22, product_id: 2, quantity: 1 }]);
    expect(inCart()).toEqual(["", "In your cart: 1", ""]);
    expect(words()).toBe("1 of 3 in your mix. Add 2 more to save.");
    expect(bar()).toBe("33%");
    // what is chosen now adds to what is already there
    await press("[data-bundlebee-mix-more]", 0);
    expect(words()).toBe("2 of 3 in your mix. Add 1 more to save.");
  });

  test("a free gift in the cart does not count", async () => {
    await start([{ key: "g", variant_id: 33, product_id: 3, quantity: 1, properties: { _bb: "gift1" } }]);
    expect(inCart()).toEqual(["", "", ""]);
    expect(words()).toBe("0 of 3 in your mix. Add 3 more to save.");
  });

  test("after the mix is added the bar does not start over: it shows what is in the cart", async () => {
    await start();
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2);
    await press("#theme-add");
    expect(counts()).toEqual(["0", "0", "0"]);
    expect(inCart()).toEqual(["In your cart: 1", "In your cart: 1", "In your cart: 1"]);
    expect(words()).toBe("Your mix qualifies for the discount.");
    expect(bar()).toBe("100%");
  });
});

describe("adding happens when the theme's Add to cart is pressed", () => {
  test("the other products go in first, then the theme adds this page's product with the chosen quantity, as one block", async () => {
    await start();
    await press("[data-bundlebee-mix-more]", 0, 2);
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2, 2);
    await press("#theme-add");
    expect(addCalls()).toHaveLength(1);
    const items = addCalls()[0]!.body.items!;
    expect(items.map((item) => [item.id, item.quantity])).toEqual([[22, 1], [33, 2]]);
    const tags = new Set(items.map((item) => item.properties?._bb_group));
    expect(tags.size).toBe(1);
    expect([...tags][0]).toMatch(/-3$/);
    expect(themeRan).toEqual([{ quantity: "2", id: "11", group: [...tags][0]! }]);
  });

  test("with only other products chosen, they are added and the theme's own add is skipped", async () => {
    await start();
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2);
    await press("#theme-add");
    expect(addCalls()[0]!.body.items!.map((item) => item.id)).toEqual([22, 33]);
    expect(themeRan).toEqual([]);
    expect(document.querySelector("[data-bundlebee-mix-status]")!.textContent).toBe("Added");
    expect(inCart()).toEqual(["", "In your cart: 1", "In your cart: 1"]);
  });

  test("with only this page's product chosen, nothing is added by BundleBee: the theme adds the chosen quantity", async () => {
    await start();
    await press("[data-bundlebee-mix-more]", 0, 3);
    await press("#theme-add");
    expect(addCalls()).toEqual([]);
    expect(themeRan).toEqual([{ quantity: "3", id: "11", group: null }]);
  });

  test("with nothing chosen the theme's add is left alone", async () => {
    await start();
    await press("#theme-add");
    expect(addCalls()).toEqual([]);
    expect(themeRan).toEqual([{ quantity: "1", id: "11", group: null }]);
  });

  test("if the others cannot be added, the theme's add does not run and the shopper is told", async () => {
    await start();
    fail = true;
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-more]", 1);
    await press("#theme-add");
    expect(themeRan).toEqual([]);
    expect(document.querySelector("[data-bundlebee-mix-status]")!.textContent).toBe("Could not add");
    expect(counts()).toEqual(["1", "1", "0"]);
  });
});
