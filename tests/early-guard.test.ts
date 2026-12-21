import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { buildEarly } from "../scripts/build-storefront.mjs";
import { readFileSync } from "node:fs";

const early = buildEarly().replace(/^<script[^>]*>/, "").replace(/<\/script>\s*$/, "");
const core = readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8");
type Early = { release: () => void };
const guard = () => (window as unknown as { __bbEarly?: Early }).__bbEarly;
const documentListeners: Array<[string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined]> = [];
const addToDocument = document.addEventListener.bind(document);

let themeAdds = 0;
function page() {
  document.body.innerHTML =
    '<form action="/cart/add" method="post"><input name="id" value="11"><input name="quantity" value="1"><button type="submit" id="add">Add to cart</button></form>' +
    '<form action="/search" method="get"><button type="submit" id="search">Search</button></form>' +
    '<button type="button" id="plain">Plain</button>';
  themeAdds = 0;
  document.querySelector("#add")!.addEventListener("click", (event) => {
    event.preventDefault();
    themeAdds += 1;
  });
}
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const load = (code: string) => (0, eval)(code);

beforeEach(() => {
  vi.useFakeTimers();
  document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    documentListeners.push([type, listener, options]);
    addToDocument(type, listener, options);
  }) as typeof document.addEventListener;
  delete (window as unknown as Record<string, unknown>).__bbEarly;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  page();
});
afterEach(() => {
  vi.useRealTimers();
  for (const [type, listener, options] of documentListeners.splice(0)) document.removeEventListener(type, listener, options);
  document.addEventListener = addToDocument as typeof document.addEventListener;
  document.body.innerHTML = "";
});

describe("an Add to cart pressed before BundleBee's script is ready", () => {
  test("is held, so the theme does not add just one size on its own", () => {
    load(early);
    press("#add");
    expect(themeAdds).toBe(0);
  });

  test("is carried out once, when the script is ready", () => {
    load(early);
    press("#add");
    guard()!.release();
    expect(themeAdds).toBe(1);
    guard()!.release();
    expect(themeAdds).toBe(1);
  });

  test("is carried out by the main script when it starts, ahead of anything else it adds", async () => {
    load(early);
    press("#add");
    load(core);
    expect(themeAdds).toBe(1);
  });

  test("is never held for ever: it goes through on its own after a few seconds", async () => {
    load(early);
    press("#add");
    await vi.advanceTimersByTimeAsync(3000);
    expect(themeAdds).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(themeAdds).toBe(1);
  });

  test("Enter in the form, a submit with no click, is held and carried out the same way", () => {
    load(early);
    const form = document.querySelector<HTMLFormElement>('form[action="/cart/add"]')!;
    let submitted = 0;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitted += 1;
    });
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(submitted).toBe(0);
    guard()!.release();
    expect(submitted).toBe(1);
  });
});

describe("the early guard leaves everything else alone", () => {
  test("other forms and buttons that do not add to the cart are not held", () => {
    load(early);
    let searched = 0;
    document.querySelector("#search")!.addEventListener("click", (event) => {
      event.preventDefault();
      searched += 1;
    });
    press("#search");
    expect(searched).toBe(1);
    press("#plain");
    expect(themeAdds).toBe(0);
  });

  test("after it lets go, later presses go straight to the theme", () => {
    load(early);
    guard()!.release();
    press("#add");
    expect(themeAdds).toBe(1);
  });

  test("with no press held, letting go does nothing", () => {
    load(early);
    guard()!.release();
    expect(themeAdds).toBe(0);
  });

  test("the main script starting on a page without the guard works as before", () => {
    load(core);
    press("#add");
    expect(themeAdds).toBe(1);
  });
});
