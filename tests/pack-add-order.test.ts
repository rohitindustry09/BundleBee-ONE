import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * Shopify's cart can lose an item when two adds reach it at the same moment. A 2-pack with two different sizes has two
 * adds: the theme's own (the first size, from its form) and BundleBee's (the other sizes). So BundleBee sends its add only
 * once the theme's own add has finished, and never waits for ever.
 */
const M = 12;
const S = 11;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

function page() {
  document.body.innerHTML =
    `<form action="/cart/add" method="post"><input name="id" value="${S}"><input name="quantity" value="1"><button type="submit">Add to cart</button></form>` +
    '<div class="bundlebee-offer" data-bundlebee-quantity-offer><label class="bundlebee-offer__option">' +
    '<input type="radio" class="bundlebee-offer__radio" data-bundlebee-quantity="2" checked>' +
    `<select data-bundlebee-unit><option value="${S}" selected>S</option></select>` +
    `<select data-bundlebee-unit><option value="${M}" selected>M</option></select>` +
    "</label></div>";
}

/** Loads the theme script and then core, as the app embed does. The theme's own add finishes when the test says so. */
function load(themeAddNeverEnds = false) {
  const log: string[] = [];
  let finishTheme = () => {};
  window.fetch = vi.fn((url: string) => {
    const address = String(url);
    if (address.includes("/cart/add.js")) {
      log.push("extras-sent");
      return Promise.resolve(json({ items: [] }));
    }
    if (address.includes("/cart/add")) {
      log.push("theme-sent");
      if (themeAddNeverEnds) return new Promise<Response>(() => {});
      return new Promise<Response>((resolve) => {
        finishTheme = () => {
          log.push("theme-done");
          resolve(json({ items: [] }));
        };
      });
    }
    return Promise.resolve(json({ items: [], item_count: 0 }));
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  for (const file of ["bundlebee-theme.js", "bundlebee-core.js"]) {
    (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/${file}`, "utf8"));
  }
  return { log, finishTheme: () => finishTheme() };
}

const form = () => document.querySelector("form")!;
const button = () => document.querySelector<HTMLButtonElement>("form button")!;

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

describe("the other sizes of a pack are added after the theme's own add", () => {
  test("a theme that submits its form and adds with a request: BundleBee waits for that request to finish", async () => {
    page();
    const { log, finishTheme } = load();
    form().addEventListener("submit", (event) => {
      event.preventDefault();
      void window.fetch("/cart/add", { method: "POST" });
    });
    button().click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(log).toEqual(["theme-sent"]);
    finishTheme();
    await vi.advanceTimersByTimeAsync(300);
    expect(log).toEqual(["theme-sent", "theme-done", "extras-sent"]);
  });

  test("a theme that adds from the button click and never submits is waited for too", async () => {
    page();
    const { log, finishTheme } = load();
    button().addEventListener("click", (event) => {
      event.preventDefault();
      void window.fetch("/cart/add", { method: "POST" });
    });
    button().click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(log).toEqual(["theme-sent"]);
    finishTheme();
    await vi.advanceTimersByTimeAsync(300);
    expect(log).toEqual(["theme-sent", "theme-done", "extras-sent"]);
  });

  test("the cart script is told a pack is still being added, from the press until its other sizes are in", async () => {
    page();
    const { finishTheme } = load();
    const pending = () => (window as unknown as Record<string, number>).__bbPending ?? 0;
    form().addEventListener("submit", (event) => {
      event.preventDefault();
      void window.fetch("/cart/add", { method: "POST" });
    });
    expect(pending()).toBe(0);
    button().click();
    expect(pending()).toBe(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(pending()).toBe(1);
    finishTheme();
    await vi.advanceTimersByTimeAsync(400);
    expect(pending()).toBe(0);
  });

  test("a press with nothing to add besides the theme's own item marks nothing as pending", async () => {
    document.body.innerHTML =
      '<form action="/cart/add" method="post"><input name="id" value="11"><input name="quantity" value="1"><button type="submit">Add to cart</button></form>';
    load();
    form().addEventListener("submit", (event) => event.preventDefault());
    button().click();
    await vi.advanceTimersByTimeAsync(500);
    expect((window as unknown as Record<string, number>).__bbPending ?? 0).toBe(0);
  });

  test("a theme whose add never finishes does not hold the other sizes back for ever", async () => {
    page();
    const { log } = load(true);
    form().addEventListener("submit", (event) => {
      event.preventDefault();
      void window.fetch("/cart/add", { method: "POST" });
    });
    button().click();
    await vi.advanceTimersByTimeAsync(3000);
    expect(log).toEqual(["theme-sent"]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(log).toEqual(["theme-sent", "extras-sent"]);
  });

  test("a theme that sends the form to the cart page itself, with no request, gets the other sizes straight away", async () => {
    page();
    const { log } = load();
    form().addEventListener("submit", (event) => event.preventDefault());
    button().click();
    await vi.advanceTimersByTimeAsync(300);
    expect(log).toEqual(["extras-sent"]);
  });

  test("pressing Add to cart twice quickly still sends the other sizes once per press, each after the theme's add", async () => {
    page();
    const { log, finishTheme } = load();
    form().addEventListener("submit", (event) => {
      event.preventDefault();
      void window.fetch("/cart/add", { method: "POST" });
    });
    button().click();
    await vi.advanceTimersByTimeAsync(500);
    finishTheme();
    await vi.advanceTimersByTimeAsync(300);
    button().click();
    await vi.advanceTimersByTimeAsync(500);
    finishTheme();
    await vi.advanceTimersByTimeAsync(300);
    expect(log.filter((entry) => entry === "extras-sent")).toHaveLength(2);
    expect(log.indexOf("extras-sent")).toBeGreaterThan(log.indexOf("theme-done"));
  });
});
