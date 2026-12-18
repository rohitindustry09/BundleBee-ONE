import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * A 2-pack where the shopper picks a different size for each unit (#1 M, #2 S) while the page itself shows S. The first
 * unit goes through the theme's own form, so the form's variant is set to M, and the rest are added by BundleBee.
 * Themes differ in how the Add to cart press reaches the cart, and every one of them must end with M and S in it.
 */
const M = 12;
const S = 11;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

function page(formExtra = "") {
  document.body.innerHTML =
    `<form action="/cart/add" method="post"><input name="id" value="${S}"><input name="quantity" value="1">${formExtra}<button type="submit">Add to cart</button></form>` +
    '<div class="bundlebee-offer" data-bundlebee-quantity-offer><label class="bundlebee-offer__option">' +
    '<input type="radio" class="bundlebee-offer__radio" data-bundlebee-quantity="2" checked>' +
    `<select data-bundlebee-unit><option value="${M}" selected>M</option></select>` +
    `<select data-bundlebee-unit><option value="${S}" selected>S</option></select>` +
    "</label></div>";
}

function load() {
  const adds: { items: { id: number; quantity: number; properties?: Record<string, string> }[] }[] = [];
  window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes("/cart.js")) return json({ items: [], item_count: 0 });
    if (String(url).includes("/cart/add.js")) adds.push(JSON.parse(String(init?.body)));
    return json({ items: [] });
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8"));
  return adds;
}

const form = () => document.querySelector("form")!;
const button = () => document.querySelector<HTMLButtonElement>("form button")!;
const idField = () => document.querySelector<HTMLInputElement>('form [name="id"]')!;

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

describe("two different sizes in one pack", () => {
  test("a theme that submits the form: the theme adds M, BundleBee adds S, once", async () => {
    page();
    const adds = load();
    let themeSent = "";
    form().addEventListener("submit", (event) => {
      event.preventDefault();
      themeSent = idField().value;
    });
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(themeSent).toBe(String(M));
    expect(adds).toHaveLength(1);
    expect(adds[0]!.items).toMatchObject([{ id: S, quantity: 1 }]);
  });

  test("a theme that adds straight from the button click and never submits the form still gets S added", async () => {
    page();
    const adds = load();
    let themeSent = "";
    button().addEventListener("click", (event) => {
      event.preventDefault();
      themeSent = idField().value;
    });
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(themeSent).toBe(String(M));
    expect(adds).toHaveLength(1);
    expect(adds[0]!.items).toMatchObject([{ id: S, quantity: 1 }]);
  });

  test("the extra line carries the same bundle tag as the theme's own line, so the discount sees one pack", async () => {
    page();
    const adds = load();
    button().addEventListener("click", (event) => event.preventDefault());
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    const tag = adds[0]!.items[0]!.properties?._bb_group;
    expect(tag).toMatch(/-2$/);
    expect(document.querySelector<HTMLInputElement>('form [name="properties[_bb_group]"]')?.value).toBe(tag);
  });

  test("pressing Enter in the form, a submit with no click, adds S once", async () => {
    page();
    const adds = load();
    form().addEventListener("submit", (event) => event.preventDefault());
    form().requestSubmit();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(1);
    expect(adds[0]!.items).toMatchObject([{ id: S, quantity: 1 }]);
  });

  test("a press the browser refuses because the form is incomplete adds nothing", async () => {
    page('<input name="note" required>');
    const adds = load();
    form().addEventListener("submit", (event) => event.preventDefault());
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toEqual([]);
  });

  test("a disabled button adds nothing", async () => {
    page();
    const adds = load();
    button().disabled = true;
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toEqual([]);
  });

  test("two presses in a row add S twice, once each", async () => {
    page();
    const adds = load();
    button().addEventListener("click", (event) => event.preventDefault());
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    button().click();
    await vi.advanceTimersByTimeAsync(200);
    expect(adds).toHaveLength(2);
  });
});
