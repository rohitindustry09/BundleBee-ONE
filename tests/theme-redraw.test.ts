import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

/**
 * After BundleBee changes the cart (another size of a pack, a free gift) the theme's cart drawer is redrawn once, from the
 * drawer's own section, and only after the theme's own cart requests are done, so that it shows the cart as it finally is.
 */
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

const OLD =
  '<div id="shopify-section-cart-drawer" class="shopify-section"><cart-drawer class="drawer"><div id="CartDrawer"><div class="drawer__inner"><p>old</p></div></div></cart-drawer></div>';
const NEW =
  '<div id="shopify-section-cart-drawer" class="shopify-section"><cart-drawer class="drawer"><div id="CartDrawer"><div class="drawer__inner"><p>new</p></div></div></cart-drawer></div>';

function load() {
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-theme.js`, "utf8"));
}

const announce = () => document.dispatchEvent(new CustomEvent("bundlebee:cart-updated", { detail: {} }));
const drawerText = () => document.querySelector(".drawer__inner")!.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = OLD;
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

describe("redrawing the theme's cart drawer", () => {
  test("waits while the theme's own add is still on its way, so the redraw is the last word", async () => {
    const urls: string[] = [];
    let finishAdd = () => {};
    window.fetch = vi.fn((url: string) => {
      urls.push(String(url));
      if (String(url).includes("/cart/add")) return new Promise<Response>((resolve) => (finishAdd = () => resolve(json({}))));
      return Promise.resolve(json({ "cart-drawer": NEW }));
    }) as typeof window.fetch;
    load();
    void window.fetch("/cart/add", { method: "POST" });
    announce();
    await vi.advanceTimersByTimeAsync(3000);
    expect(urls).toEqual(["/cart/add"]);
    expect(drawerText()).toBe("old");
    finishAdd();
    await vi.advanceTimersByTimeAsync(1000);
    expect(urls).toEqual(["/cart/add", "/?sections=cart-drawer"]);
    expect(drawerText()).toBe("new");
  });

  test("several announcements in a row make one redraw", async () => {
    const urls: string[] = [];
    window.fetch = vi.fn(async (url: string) => {
      urls.push(String(url));
      return json({ "cart-drawer": NEW });
    }) as typeof window.fetch;
    load();
    announce();
    announce();
    await vi.advanceTimersByTimeAsync(100);
    announce();
    await vi.advanceTimersByTimeAsync(2000);
    expect(urls).toEqual(["/?sections=cart-drawer"]);
  });

  test("a cart request that never finishes does not stop the redraw for ever", async () => {
    const urls: string[] = [];
    window.fetch = vi.fn((url: string) => {
      urls.push(String(url));
      if (String(url).includes("/cart/change")) return new Promise<Response>(() => {});
      return Promise.resolve(json({ "cart-drawer": NEW }));
    }) as typeof window.fetch;
    load();
    void window.fetch("/cart/change", { method: "POST" });
    announce();
    await vi.advanceTimersByTimeAsync(12000);
    expect(urls).toContain("/?sections=cart-drawer");
    expect(drawerText()).toBe("new");
  });

  test("a theme whose drawer lives in a group section (an id with two dashes and a double underscore) is redrawn through that id", async () => {
    const id = "sections--16821549924565__cart-drawer";
    document.body.innerHTML = `<div id="shopify-section-${id}" class="shopify-section"><div id="CartDrawer" class="cart-drawer"><p>old</p></div></div>`;
    const urls: string[] = [];
    window.fetch = vi.fn(async (url: string) => {
      urls.push(String(url));
      return json({ [id]: `<div id="shopify-section-${id}" class="shopify-section"><div id="CartDrawer" class="cart-drawer"><p>new</p></div></div>` });
    }) as typeof window.fetch;
    load();
    announce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(urls).toEqual([`/?sections=${id}`]);
    expect(document.querySelector("#CartDrawer")!.textContent).toBe("new");
  });

  test("a theme with no cart drawer at all (the cart is a page, or a popup the theme draws itself) is left exactly as it is", async () => {
    document.body.innerHTML = '<main><p>product</p></main><div class="cart-notification"><p>added</p></div>';
    const fetchMock = vi.fn(async () => json({}));
    window.fetch = fetchMock as typeof window.fetch;
    load();
    announce();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toContain("<p>added</p>");
  });

  test("a request that is not about the cart does not hold the redraw back", async () => {
    const urls: string[] = [];
    window.fetch = vi.fn((url: string) => {
      urls.push(String(url));
      if (String(url).includes("/recommendations")) return new Promise<Response>(() => {});
      return Promise.resolve(json({ "cart-drawer": NEW }));
    }) as typeof window.fetch;
    load();
    void window.fetch("/recommendations/products.json");
    announce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(drawerText()).toBe("new");
  });
});

describe("a drawer that is a dialog (Horizon and other newer themes)", () => {
  const section = (dialogAttrs: string, text: string) =>
    `<div id="shopify-section-cart-drawer-section" class="shopify-section"><theme-drawer id="cart-drawer"><dialog class="theme-drawer__dialog" ${dialogAttrs}><p>${text}</p></dialog></theme-drawer></div>`;
  const fetchSection = (html: string) =>
    (window.fetch = vi.fn(async () => json({ "cart-drawer-section": html })) as typeof window.fetch);

  test("an open drawer stays open: only what is inside it is redrawn, the dialog itself is kept", async () => {
    document.body.innerHTML = section("open", "old");
    const dialog = document.querySelector("dialog")!;
    fetchSection(section("", "new"));
    load();
    announce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(document.querySelector("dialog")).toBe(dialog);
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toBe("new");
  });

  test("a closed drawer stays closed", async () => {
    document.body.innerHTML = section("", "old");
    fetchSection(section("", "new"));
    load();
    announce();
    await vi.advanceTimersByTimeAsync(1000);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.open).toBe(false);
    expect(dialog.textContent).toBe("new");
  });

  test("the theme's own listeners on the drawer survive the redraw", async () => {
    document.body.innerHTML = section("open", "old");
    const dialog = document.querySelector("dialog")!;
    const onClose = vi.fn();
    dialog.addEventListener("close", onClose);
    fetchSection(section("", "new"));
    load();
    announce();
    await vi.advanceTimersByTimeAsync(1000);
    dialog.dispatchEvent(new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("how soon the drawer is redrawn", () => {
  test("starts within a fraction of a second once the theme has nothing else on its way", async () => {
    const urls: string[] = [];
    window.fetch = vi.fn(async (url: string) => {
      urls.push(String(url));
      return json({ "cart-drawer": NEW });
    }) as typeof window.fetch;
    load();
    announce();
    await vi.advanceTimersByTimeAsync(150);
    expect(urls).toEqual(["/?sections=cart-drawer"]);
  });
});
