import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * "Frequently bought together" and "mix and match" add the other products first, and the theme adds this page's own
 * product just after. For that moment the cart holds a set with one line missing, which the cart script would take
 * apart if the theme happened to announce a cart change then. So both tell the cart script that the set is still being
 * added (window.__bbPending) from the press until the theme's own add has started, and never for ever: a failed add
 * lets go at once.
 */
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const asset = (file: string) => readFileSync(`${__dirname}/../extensions/bundle-picker/assets/${file}`, "utf8");

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

let finishAdd: (ok: boolean) => void;
let themeAdds: number;

const pending = () => (window as unknown as Record<string, number>).__bbPending ?? 0;

/** The theme's own form and Add to cart button, which only counts the presses it receives. */
const themeForm =
  '<form action="/cart/add" method="post"><input name="id" value="10"><input name="quantity" value="1"><button type="submit" id="theme-add">Add to cart</button></form>';

function load(file: string) {
  window.fetch = vi.fn((url: string) => {
    if (String(url).includes("/cart/add.js")) {
      return new Promise<Response>((resolve) => {
        finishAdd = (ok) => resolve(ok ? json({ items: [] }) : new Response("{}", { status: 422 }));
      });
    }
    return Promise.resolve(json({ items: [], item_count: 0 }));
  }) as typeof window.fetch;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  delete (window as unknown as Record<string, unknown>).__bbPending;
  (0, eval)(asset(file));
  document.querySelector("#theme-add")!.addEventListener("click", (event) => {
    event.preventDefault();
    themeAdds += 1;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  themeAdds = 0;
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

describe("frequently bought together", () => {
  function page() {
    document.body.innerHTML =
      themeForm +
      '<div data-bundlebee-fbt data-kind="percent" data-value="10" data-set-size="2" data-money-format="${{amount}}">' +
      '<div data-bundlebee-fbt-item data-main><input type="hidden" data-bundlebee-fbt-variant value="10" data-price="1000"></div>' +
      '<div data-bundlebee-fbt-item><input type="checkbox" data-bundlebee-fbt-toggle checked><input type="hidden" data-bundlebee-fbt-variant value="20" data-price="1000"></div>' +
      "<p data-bundlebee-fbt-status hidden></p></div>";
  }

  test("is marked as being added from the press, and still for a moment after the theme's own add has started", async () => {
    page();
    load("bundlebee-fbt.js");
    document.querySelector<HTMLButtonElement>("#theme-add")!.click();
    expect(pending()).toBe(1);

    finishAdd(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(themeAdds).toBe(1);
    expect(pending()).toBe(1);

    await vi.advanceTimersByTimeAsync(1600);
    expect(pending()).toBe(0);
  });

  test("lets go at once when the other products could not be added", async () => {
    page();
    load("bundlebee-fbt.js");
    document.querySelector<HTMLButtonElement>("#theme-add")!.click();
    expect(pending()).toBe(1);

    finishAdd(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(themeAdds).toBe(0);
    expect(pending()).toBe(0);
  });

  test("a press with nothing else ticked marks nothing", async () => {
    page();
    document.querySelector<HTMLInputElement>("[data-bundlebee-fbt-toggle]")!.checked = false;
    load("bundlebee-fbt.js");
    document.querySelector<HTMLButtonElement>("#theme-add")!.click();
    await vi.advanceTimersByTimeAsync(1600);
    expect(pending()).toBe(0);
    expect(themeAdds).toBe(1);
  });
});

describe("mix and match", () => {
  const row = (product: number, variant: number) =>
    `<li data-product="${product}" data-count="0"><input type="hidden" data-bundlebee-mix-variant value="${variant}">` +
    '<button type="button" data-bundlebee-mix-less disabled>-</button><span data-bundlebee-mix-count>0</span><button type="button" data-bundlebee-mix-more>+</button></li>';

  function page() {
    document.body.innerHTML =
      themeForm +
      '<div data-bundlebee-mix data-choose="3" data-pool="1,2,3" data-current="1" data-added="Added" data-failed="Could not add" data-message-more="" data-message-done="">' +
      '<div data-bundlebee-mix-card><span data-bundlebee-mix-bar></span><p data-bundlebee-mix-progress></p></div>' +
      `<ul>${row(1, 10)}${row(2, 20)}${row(3, 30)}</ul><p data-bundlebee-mix-status hidden></p></div>`;
  }

  const more = (index: number) => document.querySelectorAll<HTMLButtonElement>("[data-bundlebee-mix-more]")[index]!.click();

  test("this page's product and another: marked from the press, and for a moment after the theme's own add has started", async () => {
    page();
    load("bundlebee-mix.js");
    more(0);
    more(1);
    document.querySelector<HTMLButtonElement>("#theme-add")!.click();
    expect(pending()).toBe(1);

    finishAdd(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(themeAdds).toBe(1);
    expect(pending()).toBe(1);

    await vi.advanceTimersByTimeAsync(1600);
    expect(pending()).toBe(0);
  });

  test("only other products: marked while they are added, then let go, since the theme adds nothing", async () => {
    page();
    load("bundlebee-mix.js");
    more(1);
    document.querySelector<HTMLButtonElement>("#theme-add")!.click();
    expect(pending()).toBe(1);

    finishAdd(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(themeAdds).toBe(0);
    expect(pending()).toBe(0);
  });

  test("lets go at once when the products could not be added", async () => {
    page();
    load("bundlebee-mix.js");
    more(1);
    document.querySelector<HTMLButtonElement>("#theme-add")!.click();
    expect(pending()).toBe(1);

    finishAdd(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(pending()).toBe(0);
  });
});
