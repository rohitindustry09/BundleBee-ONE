import type { PartnerSubscription } from "../lib/plan-from-subscription";
import { summariseSubscription } from "../lib/subscription-summary";

const API_VERSION = "2026-07";
/** How long a confirmed subscription is remembered: Partner API calls are limited to four a second, and a cancellation shows up when this runs out. */
const CACHE_MS = 5 * 60_000;

const QUERY = `query BundleBeePlan($appId: ID!, $shopId: ID!) {
  activeSubscription(appId: $appId, shopId: $shopId) {
    billingPeriod
    cancelAtEndOfCycle
    currentBillingCycle { startTime endTime }
    items { handle price { __typename active ... on FlatRatePrice { amount } } }
  }
}`;

type Env = Record<string, string | undefined>;

export interface PartnerOptions {
  fetchFn?: typeof fetch;
  now?: () => number;
  env?: Env;
}

interface Remembered {
  subscription: PartnerSubscription;
  at: number;
}
const remembered = new Map<string, Remembered>();
/** The last way each shop's answer was written to the log, so a line is written only when the answer changes. */
const lastLogged = new Map<string, string>();

function noteAnswer(shopGid: string, subscription: PartnerSubscription | null): void {
  const summary = summariseSubscription(subscription);
  if (lastLogged.get(shopGid) === summary) return;
  lastLogged.set(shopGid, summary);
  console.warn(`Partner API plan answer for ${shopGid}: ${summary}`);
}

const SETTINGS = ["SHOPIFY_PARTNER_ORG_ID", "SHOPIFY_PARTNER_API_ACCESS_TOKEN", "SHOPIFY_APP_GID"] as const;

/** A setting as the owner meant it: spaces, line breaks and one pair of quote marks pasted around the value are dropped. */
function setting(env: Env, name: (typeof SETTINGS)[number]): string {
  const value = (env[name] ?? "").trim();
  const quoted = value.length >= 2 && (value.startsWith('"') || value.startsWith("'")) && value.endsWith(value[0]);
  return (quoted ? value.slice(1, -1) : value).trim();
}

/**
 * The plan query takes ids written gid://shopify/..., and refuses gid://partners/... ("Use 'shopify' instead"). Only the
 * Explorer's own app(id:) lookup wants the partners form, so an id set that way is turned back here.
 */
function shopifyGid(id: string): string {
  return id.replace(/^gid:\/\/partners\//, "gid://shopify/");
}

/** Whether the three Partner API settings are all there. Without them the app treats every store as being on the free plan. */
export function partnerConfigured(env: Env = process.env): boolean {
  return SETTINGS.every((name) => Boolean(setting(env, name)));
}

/** Forgets what was kept for a shop, so the next read asks Shopify. Called when Shopify reports a plan change. */
export function forgetSubscription(shopGid: string): void {
  remembered.delete(shopGid);
}

/** Forgets every shop (used by the tests). */
export function clearSubscriptionCache(): void {
  remembered.clear();
  lastLogged.clear();
}

/**
 * The shop's active plan subscription from Shopify's Partner API, or null when it has none (the free plan). A failed or
 * throttled request throws instead of answering null, so a paying store is never mistaken for a free one. Only a
 * confirmed subscription is kept, never a 'none' answer, so a plan approved a moment ago shows up at once.
 */
export async function fetchActiveSubscription(shopGid: string, options: PartnerOptions = {}): Promise<PartnerSubscription | null> {
  const { fetchFn = fetch, now = Date.now, env = process.env } = options;
  const missing = SETTINGS.filter((name) => !setting(env, name));
  if (missing.length > 0) throw new Error(`The Partner API is not set up: ${missing.join(", ")} missing.`);

  const kept = remembered.get(shopGid);
  if (kept && now() - kept.at < CACHE_MS) return kept.subscription;

  let body: { data?: { activeSubscription: PartnerSubscription | null }; errors?: { message?: string }[] };
  try {
    const response = await fetchFn(`https://partners.shopify.com/${setting(env, "SHOPIFY_PARTNER_ORG_ID")}/api/${API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": setting(env, "SHOPIFY_PARTNER_API_ACCESS_TOKEN") },
      body: JSON.stringify({ query: QUERY, variables: { appId: shopifyGid(setting(env, "SHOPIFY_APP_GID")), shopId: shopifyGid(shopGid) } }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    body = (await response.json()) as typeof body;
  } catch (error) {
    // The message is rebuilt from the cause's name and status only, never its text: that text could hold the access token.
    const status = error instanceof Error && /^status \d+$/.test(error.message) ? error.message : "no answer";
    throw new Error(`Partner API request failed (${status}).`);
  }
  if (body.errors?.length) throw new Error(`Partner API request failed: ${body.errors.map((e) => e.message ?? "error").join("; ")}`);

  const subscription = body.data?.activeSubscription ?? null;
  noteAnswer(shopGid, subscription);
  if (subscription) remembered.set(shopGid, { subscription, at: now() });
  else remembered.delete(shopGid);
  return subscription;
}
