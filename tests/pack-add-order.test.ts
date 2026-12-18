import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * A 2-pack with two different sizes has two kinds of add: the theme's own (the first size, from its form) and BundleBee's
 * (the other sizes). The theme draws its cart drawer from the answer to its own add, so BundleBee's sizes go into the cart
 * FIRST, and the press then carries on exactly as the theme would have handled it: the drawer is drawn once, with everything
 * in it, and there is nothing to redraw afterwards. A press is never held for ever, and never lost.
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

/** Loads core. BundleBee's own add ends when the test says so (or fails, or never ends). */
function load(extras: "manual" | "never" = "manual") {
  const log: string[] = [];
  let finishExtras: (ok?: boolean) => void = () => {};
  window.fetch = vi.fn((url: string) => {
    const address = String(url);
    if (address.includes("/cart/add.js")) {
      log.push("extras-sent");
      if (extras === "never") return new Promise<Response>(() => {});
      return new Promise<Response>((resolve) => {
        finishExtras = (ok = true) => {
          log.push(ok ? "extras-done" : "extras-failed");
          resolve(ok ? json({ items: [] }) : new Response("{}", { status: 422 }));
        };
      });
    }
    return Promise.resolve(json({ items: [], item_count: 0 }));
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  delete (window as unknown as Record<string, unknown>).__bbPending;
  (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8"));
  return { log, finishExtras: (ok = true) => finishExtras(ok) };
}

const form = () => document.querySelector("form")!;
const button = () => document.querySelector<HTMLButtonElement>("form button")!;
const pending = () => (window as unknown as Record<string, number>).__bbPending ?? 0;
const tag = () => document.querySelector<HTMLInputElement>('form [name="properties[_bb_group]"]');

/** The theme's own add: it sends a request when its form is submitted, and says what it saw. */
function themeSubmits(log: string[]) {
  form().addEventListener("submit", (event) => {
    event.preventDefault();
    log.push(`theme-sent:${document.querySelector<HTMLInputElement>('form [name="id"]')!.value}:${tag() ? "tagged" : "untagged"}`);
  });
}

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

describe("the other sizes of a pack are added before the theme's own add", () => {
  test("a theme that submits its form: the other sizes go first, and the theme's add starts once they are in", async () => {
    page();
    const { log, finishExtras } = load();
    themeSubmits(log);
    button().click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(log).toEqual(["extras-sent"]);
    finishExtras();
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual(["extras-sent", "extras-done", `theme-sent:${S}:tagged`]);
  });

  test("a theme that adds from the button click and never submits is carried on the same way", async () => {
    page();
    const { log, finishExtras } = load();
    button().addEventListener("click", (event) => {
      event.preventDefault();
      log.push("theme-sent");
    });
    button().click();
    await vi.advanceTimersByTimeAsync(500);
    expect(log).toEqual(["extras-sent"]);
    finishExtras();
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual(["extras-sent", "extras-done", "theme-sent"]);
  });

  test("pressing Enter in the form, a submit with no click, goes the same way", async () => {
    page();
    const { log, finishExtras } = load();
    themeSubmits(log);
    form().requestSubmit();
    await vi.advanceTimersByTimeAsync(500);
    expect(log).toEqual(["extras-sent"]);
    finishExtras();
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual(["extras-sent", "extras-done", `theme-sent:${S}:tagged`]);
  });

  test("the press is not carried out twice: the theme's own add runs once", async () => {
    page();
    const { log, finishExtras } = load();
    themeSubmits(log);
    button().click();
    finishExtras();
    await vi.advanceTimersByTimeAsync(0);
    finishExtras();
    await vi.advanceTimersByTimeAsync(3000);
    expect(log.filter((entry) => entry.startsWith("theme-sent"))).toHaveLength(1);
  });

  test("a second press while the first is still being added does nothing", async () => {
    page();
    const { log, finishExtras } = load();
    themeSubmits(log);
    button().click();
    button().click();
    await vi.advanceTimersByTimeAsync(500);
    expect(log).toEqual(["extras-sent"]);
    finishExtras();
    await vi.advanceTimersByTimeAsync(0);
    expect(log.filter((entry) => entry.startsWith("theme-sent"))).toHaveLength(1);
    expect(log.filter((entry) => entry === "extras-sent")).toHaveLength(1);
  });

  test("a press after the first one is done is a new add, with its own extras", async () => {
    page();
    const { log, finishExtras } = load();
    themeSubmits(log);
    button().click();
    finishExtras();
    await vi.advanceTimersByTimeAsync(2000);
    button().click();
    finishExtras();
    await vi.advanceTimersByTimeAsync(2000);
    expect(log.filter((entry) => entry === "extras-sent")).toHaveLength(2);
    expect(log.filter((entry) => entry.startsWith("theme-sent"))).toHaveLength(2);
  });

  test("when the other sizes cannot be added, the theme's own add still goes, without the pack tag", async () => {
    page();
    const { log, finishExtras } = load();
    themeSubmits(log);
    button().click();
    finishExtras(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual(["extras-sent", "extras-failed", `theme-sent:${S}:untagged`]);
    expect(pending()).toBe(1);
    await vi.advanceTimersByTimeAsync(1600);
    expect(pending()).toBe(0);
  });

  test("an add that never answers does not hold Add to cart for ever", async () => {
    page();
    const { log } = load("never");
    themeSubmits(log);
    button().click();
    await vi.advanceTimersByTimeAsync(9000);
    button().click();
    await vi.advanceTimersByTimeAsync(500);
    expect(log.filter((entry) => entry === "extras-sent")).toHaveLength(2);
  });

  test("a press with nothing to add besides the theme's own item is not touched", async () => {
    document.body.innerHTML =
      '<form action="/cart/add" method="post"><input name="id" value="11"><input name="quantity" value="1"><button type="submit">Add to cart</button></form>';
    const { log } = load();
    themeSubmits(log);
    button().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual([`theme-sent:${S}:untagged`]);
    expect(pending()).toBe(0);
  });
});

describe("the cart script is told the pack is still being added", () => {
  test("from the press until the theme's own add has started, and for a moment after", async () => {
    page();
    const { finishExtras, log } = load();
    themeSubmits(log);
    expect(pending()).toBe(0);
    button().click();
    expect(pending()).toBe(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(pending()).toBe(1);
    finishExtras();
    await vi.advanceTimersByTimeAsync(0);
    expect(log.some((entry) => entry.startsWith("theme-sent"))).toBe(true);
    expect(pending()).toBe(1);
    await vi.advanceTimersByTimeAsync(1600);
    expect(pending()).toBe(0);
  });
});
