import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const script = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundlebee-track.js"), "utf8");

const documentListeners: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
const addToDocument = document.addEventListener.bind(document);

let sent: unknown[][] = [];
let visible: Array<() => void> = [];

function sentEvents(): [string, string][] {
  return sent.flatMap((call) => (JSON.parse(call[1] as string) as { e: [string, string][] }).e);
}

function run(html: string, { observer = true } = {}) {
  document.body.innerHTML = `<script data-bundlebee-track data-url="/apps/bundlebee/track"></script>${html}`;
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  if (observer) {
    (window as unknown as Record<string, unknown>).IntersectionObserver = class {
      private readonly callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe(target: Element) {
        visible.push(() => this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
      }
      disconnect() {}
    };
  } else {
    delete (window as unknown as Record<string, unknown>).IntersectionObserver;
  }
  (0, eval)(script);
}

const offer = (id: string, inner = "") => `<div class="bundlebee-offer bundlebee-design--cards bundlebee-look-${id}" data-bundlebee-quantity-offer>${inner}</div>`;
const form = `<form action="/cart/add" method="post"><button type="submit" id="buy">Add to cart</button></form>`;

beforeEach(() => {
  sent = [];
  visible = [];
  document.body.innerHTML = "";
  vi.useFakeTimers();
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: (url: string, blob: Blob) => {
      // jsdom's Blob cannot be read synchronously, so the body travels as the text it was made from.
      sent.push([url, (blob as unknown as { __text: string }).__text]);
      return true;
    },
  });
  const RealBlob = globalThis.Blob;
  vi.stubGlobal(
    "Blob",
    class extends RealBlob {
      __text: string;
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        this.__text = String(parts[0]);
      }
    },
  );
  document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    documentListeners.push([type, listener, options]);
    addToDocument(type, listener, options);
  }) as typeof document.addEventListener;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const [type, listener, options] of documentListeners.splice(0)) document.removeEventListener(type, listener, options);
  document.addEventListener = addToDocument as typeof document.addEventListener;
});

describe("offer tracking in the page", () => {
  test("counts a view once the offer is on screen, and sends it to the store's own address", () => {
    run(offer("o1a"));
    vi.advanceTimersByTime(1600);
    expect(sentEvents()).toEqual([]);
    visible.forEach((show) => show());
    vi.advanceTimersByTime(1600);
    expect(sent[0]?.[0]).toBe("/apps/bundlebee/track");
    expect(sentEvents()).toEqual([["o1a", "v"]]);
  });

  test("counts each thing once per page, however often it happens", () => {
    run(offer("o1a", `<input type="radio" id="r">`));
    visible.forEach((show) => show());
    visible.forEach((show) => show());
    for (let i = 0; i < 3; i += 1) document.getElementById("r")!.dispatchEvent(new Event("change", { bubbles: true }));
    vi.advanceTimersByTime(1600);
    expect(sentEvents()).toEqual([
      ["o1a", "v"],
      ["o1a", "i"],
    ]);
  });

  test("counts an interaction, and a view with it, even if the offer was never seen to scroll in", () => {
    run(offer("o1a", `<button type="button" id="b">pick</button>`));
    document.getElementById("b")!.click();
    vi.advanceTimersByTime(1600);
    expect(sentEvents()).toEqual([
      ["o1a", "v"],
      ["o1a", "i"],
    ]);
  });

  test("counts an add to cart for an offer the shopper used, not for one they ignored", () => {
    run(`${offer("o1a", `<button type="button" id="b">pick</button>`)}${offer("o2b")}${form}`, { observer: false });
    for (const card of document.querySelectorAll<HTMLElement>(".bundlebee-offer")) Object.defineProperty(card, "offsetParent", { value: document.body });
    document.getElementById("b")!.click();
    document.getElementById("buy")!.click();
    vi.advanceTimersByTime(3000);
    const events = sentEvents().map(([id, code]) => `${id}:${code}`);
    expect(events).toContain("o1a:a");
    expect(events).not.toContain("o2b:a");
  });

  test("counts an add to cart for an offer whose quantity row is selected", () => {
    run(`${offer("o1a", `<input type="radio" data-bundlebee-quantity="2" checked>`)}${form}`, { observer: false });
    Object.defineProperty(document.querySelector(".bundlebee-offer")!, "offsetParent", { value: document.body });
    document.getElementById("buy")!.click();
    vi.advanceTimersByTime(3000);
    expect(sentEvents()).toContainEqual(["o1a", "a"]);
  });

  describe("an add to cart is counted only once Shopify accepts it", () => {
    const used = () => `${offer("o1a", `<button type="button" id="b">pick</button>`)}${form}`;
    const prepare = (answer: { ok: boolean }) => {
      vi.stubGlobal("fetch", vi.fn(async () => answer));
      run(used(), { observer: false });
      Object.defineProperty(document.querySelector(".bundlebee-offer")!, "offsetParent", { value: document.body });
      document.getElementById("b")!.click();
      document.getElementById("buy")!.click();
    };
    const added = () => sentEvents().some(([id, code]) => id === "o1a" && code === "a");

    test("counts it when the theme's request to /cart/add succeeds", async () => {
      prepare({ ok: true });
      await window.fetch("/cart/add.js", { method: "POST" });
      await Promise.resolve();
      vi.advanceTimersByTime(3000);
      expect(added()).toBe(true);
    });

    test("does not count it when Shopify refuses the add", async () => {
      prepare({ ok: false });
      await window.fetch("/cart/add.js", { method: "POST" });
      await Promise.resolve();
      vi.advanceTimersByTime(3000);
      expect(added()).toBe(false);
    });

    test("counts it shortly after the click when the page cannot watch the add", () => {
      prepare({ ok: true });
      vi.advanceTimersByTime(3000);
      expect(added()).toBe(true);
    });

    test("ignores a request to another address and still counts the add after the wait", async () => {
      prepare({ ok: false });
      await window.fetch("/cart/change.js", { method: "POST" });
      vi.advanceTimersByTime(3000);
      expect(added()).toBe(true);
    });
  });

  test("ignores elements that are not an offer or have no id, and does nothing without any offer", () => {
    run(`<div class="bundlebee-offer">no id</div><button id="b">x</button>`);
    visible.forEach((show) => show());
    document.getElementById("b")!.click();
    vi.advanceTimersByTime(3000);
    expect(sent).toEqual([]);
  });

  test("sends what is waiting when the page is hidden", () => {
    run(offer("o1a"));
    visible.forEach((show) => show());
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(sentEvents()).toEqual([["o1a", "v"]]);
  });
});
