import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * "Buy it now" goes to the checkout without the cart, so the other sizes of a pack and the free gift would be left behind.
 * On a page with BundleBee offers or gifts, everything goes into the cart first and the checkout starts from there.
 */
const M = 12;
const S = 11;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

type Item = { id: number; quantity: number; properties: Record<string, string> };

function page(options: { offer?: boolean; gifts?: boolean; formExtra?: string; payType?: string } = {}) {
  document.body.innerHTML =
    `<form action="/cart/add" method="post"><input name="id" value="${S}"><input name="quantity" value="1">${options.formExtra ?? ""}` +
    '<button type="submit" name="add">Add to cart</button>' +
    `<button type="${options.payType ?? "button"}" class="shopify-payment-button__button shopify-payment-button__button--unbranded">Buy it now</button></form>` +
    (options.offer
      ? '<div class="bundlebee-offer" data-bundlebee-quantity-offer><label class="bundlebee-offer__option">' +
        '<input type="radio" class="bundlebee-offer__radio" data-bundlebee-quantity="2" checked>' +
        `<select data-bundlebee-unit><option value="${M}" selected>M</option></select>` +
        `<select data-bundlebee-unit><option value="${S}" selected>S</option></select></label></div>`
      : "") +
    (options.gifts ? '<script type="application/json" data-bundlebee-gifts>[]</script>' : "");
}

function load(addStatus = 200) {
  const adds: { items: Item[] }[] = [];
  const leaving: string[] = [];
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes("/cart.js")) return json({ items: [], item_count: 0 });
    if (String(url).includes("/cart/add.js")) {
      adds.push(JSON.parse(String(init?.body)));
      return addStatus === 200 ? json({ items: [] }) : json({ description: "Sold out" }, addStatus);
    }
    return json({});
  }) as typeof window.fetch;
  document.addEventListener("bundlebee:checkout", (event) => {
    event.preventDefault();
    leaving.push((event as CustomEvent<{ url: string }>).detail.url);
  });
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  // the same order the app embed loads them in: this script first, so it steps in before the others
  (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-buy.js`, "utf8"));
  (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8"));
  return { adds, leaving };
}

const buyNow = () => document.querySelector<HTMLButtonElement>(".shopify-payment-button__button")!;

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

describe("Buy it now on a page with BundleBee offers or gifts", () => {
  test("puts every size of the pack in the cart, in one request, and goes to the checkout from there", async () => {
    page({ offer: true, formExtra: '<input name="properties[Note]" value="Hi">' });
    const { adds, leaving } = load();
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(1);
    const [first, second] = adds[0]!.items as [Item, Item];
    expect(first).toMatchObject({ id: M, quantity: 1, properties: { Note: "Hi" } });
    expect(second).toMatchObject({ id: S, quantity: 1 });
    // no private tag is added: the lines are the product's own, so Shopify merges them with the same variant as usual
    expect(first.properties._bb_group).toBeUndefined();
    expect(second.properties?._bb_group).toBeUndefined();
    expect(leaving).toEqual(["/checkout"]);
  });

  test("the theme's own Buy it now never runs, so nothing is added twice", async () => {
    page({ offer: true });
    const { adds } = load();
    let themeRan = false;
    buyNow().addEventListener("click", () => (themeRan = true));
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(themeRan).toBe(false);
    expect(adds).toHaveLength(1);
  });

  test("a Buy it now that is a submit button is still added only once", async () => {
    page({ offer: true, payType: "submit" });
    const { adds, leaving } = load();
    document.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault());
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(1);
    expect(leaving).toEqual(["/checkout"]);
  });

  test("waits for the free gift to be added before it leaves", async () => {
    page({ offer: true, gifts: true });
    const { leaving } = load();
    document.addEventListener("bundlebee:sync-gifts", (event) => {
      window.setTimeout(() => (event as CustomEvent<{ done: () => void }>).detail.done(), 500);
    });
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(leaving).toEqual([]);
    await vi.advanceTimersByTimeAsync(600);
    expect(leaving).toEqual(["/checkout"]);
  });

  test("does not wait for ever if the gift script never answers", async () => {
    page({ gifts: true });
    const { leaving } = load();
    buyNow().click();
    await vi.advanceTimersByTimeAsync(3500);
    expect(leaving).toEqual(["/checkout"]);
  });

  test("a page with only a gift adds the product as the form has it, with its quantity", async () => {
    page({ gifts: true });
    document.querySelector<HTMLInputElement>('[name="quantity"]')!.value = "3";
    const { adds } = load();
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds[0]!.items).toEqual([{ id: S, quantity: 3, properties: {} }]);
  });

  test("an incomplete form adds nothing and goes nowhere", async () => {
    page({ offer: true, formExtra: '<input name="note" required>' });
    const { adds, leaving } = load();
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toEqual([]);
    expect(leaving).toEqual([]);
  });

  test("two quick presses add once", async () => {
    page({ offer: true });
    const { adds } = load();
    buyNow().click();
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(1);
  });

  test("when the cart refuses (sold out), the theme's own Buy it now takes over", async () => {
    page({ offer: true });
    const { leaving } = load(422);
    let themeClicks = 0;
    buyNow().addEventListener("click", () => (themeClicks += 1));
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(themeClicks).toBe(1);
    expect(leaving).toEqual([]);
  });
});

describe("themes with their own Buy now button", () => {
  test("a Buy now button that submits the product form to the checkout is carried through the cart too", async () => {
    page({ offer: true });
    document.querySelector(".shopify-payment-button__button")!.remove();
    document.querySelector("form")!.insertAdjacentHTML("beforeend", '<button type="submit" name="checkout" id="theme-buy">Buy now</button>');
    const { adds, leaving } = load();
    document.querySelector<HTMLButtonElement>("#theme-buy")!.click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(1);
    expect(adds[0]!.items).toHaveLength(2);
    expect(leaving).toEqual(["/checkout"]);
  });

  test("the cart's and the drawer's own Check out button, which belong to another form, are never taken over", async () => {
    page({ offer: true, gifts: true });
    document.body.insertAdjacentHTML(
      "beforeend",
      '<form action="/cart" id="CartDrawer-Form" method="post"></form><button type="submit" name="checkout" form="CartDrawer-Form" id="drawer-checkout">Check out</button>',
    );
    const { adds, leaving } = load();
    document.querySelector("#CartDrawer-Form")!.addEventListener("submit", (event) => event.preventDefault());
    let themeRan = false;
    document.querySelector("#drawer-checkout")!.addEventListener("click", () => (themeRan = true));
    document.querySelector<HTMLButtonElement>("#drawer-checkout")!.click();
    await vi.advanceTimersByTimeAsync(200);
    expect(themeRan).toBe(true);
    expect(adds).toEqual([]);
    expect(leaving).toEqual([]);
  });

  test("a button a theme marks with data-bundlebee-buy-now is carried through the cart", async () => {
    page({ offer: true });
    document.querySelector(".shopify-payment-button__button")!.remove();
    document.querySelector("form")!.insertAdjacentHTML("beforeend", '<button type="button" data-bundlebee-buy-now id="marked">Buy</button>');
    const { adds, leaving } = load();
    document.querySelector<HTMLButtonElement>("#marked")!.click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(1);
    expect(leaving).toEqual(["/checkout"]);
  });
});

describe("Buy it now where BundleBee has nothing to add", () => {
  test("is left entirely to the theme", async () => {
    page();
    const { adds, leaving } = load();
    let themeRan = false;
    buyNow().addEventListener("click", () => (themeRan = true));
    buyNow().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(themeRan).toBe(true);
    expect(adds).toEqual([]);
    expect(leaving).toEqual([]);
  });
});
