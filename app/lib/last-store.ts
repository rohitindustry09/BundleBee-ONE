/**
 * Remembers which store BundleBee was last opened in, inside the browser. Shopify normally opens the
 * app with the store named in the address; if an address ever arrives without it, the app can find its
 * way back in instead of showing a public page inside the admin. Only the store's own address and
 * Shopify's host value are kept, both checked on the way in and out.
 */

const KEY = "bundlebee.lastStore";
/** A remembered store is trusted for this long. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const SHOP = /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/;
/** Shopify's host value is base64url text. */
const HOST = /^[A-Za-z0-9_-]{8,400}={0,2}$/;

export interface LastStore {
  shop: string;
  host: string;
}

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const isShop = (value: unknown): value is string => typeof value === "string" && SHOP.test(value);
export const isHost = (value: unknown): value is string => typeof value === "string" && HOST.test(value);

/**
 * The browser's storage, or null when the browser refuses it. Reading the storage object itself can throw
 * inside a frame with storage blocked (Chrome in incognito, for one), so it is read here and not at the call.
 */
export function browserStorage(read: () => SimpleStorage): SimpleStorage | null {
  try {
    return read();
  } catch {
    return null;
  }
}

/** Saves the store, when both values look right. Storage that refuses (private mode) is ignored. */
export function rememberStore(storage: SimpleStorage | null, shop: string | null, host: string | null, now: number = Date.now()): void {
  if (!storage || !isShop(shop) || !isHost(host)) return;
  try {
    storage.setItem(KEY, JSON.stringify({ shop, host, at: now }));
  } catch {
    // Nothing to do: the app works the same without it.
  }
}

/** The remembered store, or null when there is none, it is old, or it does not look right. */
export function recallStore(storage: SimpleStorage | null, now: number = Date.now()): LastStore | null {
  if (!storage) return null;
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
    if (!parsed || typeof parsed !== "object") return null;
    const { shop, host, at } = parsed as Record<string, unknown>;
    if (!isShop(shop) || !isHost(host) || typeof at !== "number" || now - at > MAX_AGE_MS || at > now + 60_000) return null;
    return { shop, host };
  } catch {
    return null;
  }
}

/** The address that opens the embedded app for a store, with the values safely encoded. */
export const reopenPath = ({ shop, host }: LastStore): string => `/app?${new URLSearchParams({ embedded: "1", host, shop }).toString()}`;
