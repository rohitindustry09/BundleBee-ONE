import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const script = readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-mix.js`, "utf8");

let calls: { url: string; body: { items?: { id: number; quantity: number; properties?: Record<string, string> }[] } }[];
let fail = false;
let themeRan: { quantity: string; id: string; group: string | null }[];

const row = (product: number, variant: number) =>
  `<li class="bundlebee-fbt__item" data-product="${product}" data-count="0"><input type="hidden" data-bundlebee-mix-variant value="${variant}">` +
  `<span class="bundlebee-step"><button type="button" data-bundlebee-mix-less disabled>-</button><span data-bundlebee-mix-count>0</span><button type="button" data-bundlebee-mix-more>+</button></span></li>`;

/** A product page (product 1) with the theme's own form, and a mix of products 1, 2 and 3. */
function page() {
  document.body.innerHTML =
    '<form action="/cart/add" method="post"><input name="id" value="11"><input name="quantity" value="1"><button type="submit" id="theme-add">Add to cart</button></form>' +
    '<div data-bundlebee-mix data-choose="3" data-current="1" data-added="Added" data-failed="Could not add" data-message-more="[have] of [need] chosen. Add [more] more to save." data-message-done="Your mix qualifies for the discount.">' +
    '<div data-bundlebee-mix-card><span data-bundlebee-mix-bar></span><p data-bundlebee-mix-progress></p></div>' +
    `<ul>${row(1, 11)}${row(2, 22)}${row(3, 33)}</ul><p data-bundlebee-mix-status hidden></p></div>`;
  document.querySelector("#theme-add")!.addEventListener("click", (event) => {
    event.preventDefault();
    const form = document.querySelector("form")!;
    themeRan.push({
      quantity: (form.querySelector('[name="quantity"]') as HTMLInputElement).value,
      id: (form.querySelector('[name="id"]') as HTMLInputElement).value,
      group: (form.querySelector('[name="properties[_bb_group]"]') as HTMLInputElement | null)?.value ?? null,
    });
  });
}

function load() {
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : {} });
    if (fail && String(url).includes("/cart/add.js")) return new Response("{}", { status: 422 });
    return new Response(JSON.stringify({ items: [], item_count: 0 }), { status: 200 });
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(script);
}

const press = async (selector: string, index = 0, times = 1) => {
  for (let n = 0; n < times; n += 1) document.querySelectorAll<HTMLButtonElement>(selector)[index]!.click();
  await vi.runAllTimersAsync();
};
const counts = () => [...document.querySelectorAll("[data-bundlebee-mix-count]")].map((node) => node.textContent);
const words = () => document.querySelector("[data-bundlebee-mix-progress]")!.textContent;
const bar = () => (document.querySelector("[data-bundlebee-mix-bar]") as HTMLElement).style.width;
const addCalls = () => calls.filter((call) => call.url.includes("/cart/add.js"));

// the script puts listeners on the document each time it runs: forget them between tests
const added: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const nativeAdd = document.addEventListener.bind(document);

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  fail = false;
  themeRan = [];
  document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    added.push([type, listener, options]);
    nativeAdd(type, listener, options);
  }) as typeof document.addEventListener;
  page();
  load();
});
afterEach(() => {
  vi.useRealTimers();
  for (const [type, listener, options] of added.splice(0)) document.removeEventListener(type, listener, options);
  document.addEventListener = nativeAdd as typeof document.addEventListener;
});

describe("the mix and match stepper only changes what is chosen on the page", () => {
  test("starts at 0 for every product, minus disabled, with the words showing the way", async () => {
    await vi.runAllTimersAsync();
    expect(counts()).toEqual(["0", "0", "0"]);
    expect([...document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")].every((button) => button.disabled)).toBe(true);
    expect(words()).toBe("0 of 3 chosen. Add 3 more to save.");
    expect(bar()).toBe("0%");
  });

  test("+ and - change the number, the bar and the words, and send nothing to the cart", async () => {
    await press("[data-bundlebee-mix-more]", 1, 2);
    expect(counts()).toEqual(["0", "2", "0"]);
    expect(words()).toBe("2 of 3 chosen. Add 1 more to save.");
    expect(bar()).toBe("67%");
    await press("[data-bundlebee-mix-less]", 1);
    expect(counts()).toEqual(["0", "1", "0"]);
    expect(calls).toEqual([]);
  });

  test("the minus stops at 0", async () => {
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-less]", 0);
    expect(counts()).toEqual(["0", "0", "0"]);
    expect(document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-less]")[0]!.disabled).toBe(true);
  });

  test("a full mix says so, and one more starts the next", async () => {
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2);
    expect(words()).toBe("Your mix qualifies for the discount.");
    expect(bar()).toBe("100%");
    await press("[data-bundlebee-mix-more]", 0);
    expect(words()).toBe("1 of 3 chosen. Add 2 more to save.");
  });
});

describe("adding happens when the theme's Add to cart is pressed", () => {
  test("the other products go in first, then the theme adds this page's product with the chosen quantity, as one block", async () => {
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
    // the theme's own add: this page's product, two of it, tagged into the same block
    expect(themeRan).toEqual([{ quantity: "2", id: "11", group: [...tags][0]! }]);
    // chosen products are cleared once they are in
    expect(counts()).toEqual(["0", "0", "0"]);
  });

  test("with only other products chosen, they are added and the theme's own add is skipped", async () => {
    await press("[data-bundlebee-mix-more]", 1);
    await press("[data-bundlebee-mix-more]", 2);
    await press("#theme-add");
    expect(addCalls()[0]!.body.items!.map((item) => item.id)).toEqual([22, 33]);
    expect(themeRan).toEqual([]);
    expect(document.querySelector("[data-bundlebee-mix-status]")!.textContent).toBe("Added");
    expect(counts()).toEqual(["0", "0", "0"]);
  });

  test("with only this page's product chosen, nothing is added by BundleBee: the theme adds the chosen quantity", async () => {
    await press("[data-bundlebee-mix-more]", 0, 3);
    await press("#theme-add");
    expect(addCalls()).toEqual([]);
    expect(themeRan).toEqual([{ quantity: "3", id: "11", group: null }]);
  });

  test("with nothing chosen the theme's add is left alone", async () => {
    await press("#theme-add");
    expect(calls).toEqual([]);
    expect(themeRan).toEqual([{ quantity: "1", id: "11", group: null }]);
  });

  test("if the others cannot be added, the theme's add does not run and the shopper is told", async () => {
    fail = true;
    await press("[data-bundlebee-mix-more]", 0);
    await press("[data-bundlebee-mix-more]", 1);
    await press("#theme-add");
    expect(themeRan).toEqual([]);
    expect(document.querySelector("[data-bundlebee-mix-status]")!.textContent).toBe("Could not add");
    expect(counts()).toEqual(["1", "1", "0"]);
  });
});
