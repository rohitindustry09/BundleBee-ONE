const OFF_VALUES = new Set(["false", "0", "no", "off"]);

/**
 * Whether development (partner test) stores are always free. On unless the DEV_STORES_FREE setting is explicitly turned off
 * (false, 0, no or off), so a missing or empty setting keeps the safe default of free development stores.
 */
export function devStoresFree(env: Record<string, string | undefined> = process.env): boolean {
  const value = (env.DEV_STORES_FREE ?? "").trim().toLowerCase();
  return !OFF_VALUES.has(value);
}
