import type { BillingEvent } from "../lib/billing-events";

const TOKEN_URL = "https://api.shopify.com/auth/access_token";
const EVENTS_URL = "https://api.shopify.com/app/2026-10/events";
const USER_AGENT = "BundleBee/1.0";
/** Shopify's tokens last 60 minutes; a new one is asked for after 55 so none is used on its last legs. */
const TOKEN_MS = 55 * 60_000;

type Env = Record<string, string | undefined>;

export interface EventsOptions {
  fetchFn?: typeof fetch;
  now?: () => number;
  env?: Env;
}

let token: { value: string; at: number } | null = null;

/** Forgets the saved token (used by the tests). */
export function clearTokenCache(): void {
  token = null;
}

async function getToken(fetchFn: typeof fetch, now: number, env: Env): Promise<string> {
  if (token && now - token.at < TOKEN_MS) return token.value;
  const missing = ["SHOPIFY_API_KEY", "SHOPIFY_API_SECRET"].filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`The app's credentials are not set: ${missing.join(", ")} missing.`);
  const response = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({ client_id: env.SHOPIFY_API_KEY, client_secret: env.SHOPIFY_API_SECRET, grant_type: "client_credentials" }),
  });
  // The reply is never quoted: an error body could echo the secret back.
  if (!response.ok) throw new Error(`Could not get an App Events token (status ${response.status}).`);
  const body = (await response.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("Could not get an App Events token (no token in the reply).");
  token = { value: body.access_token, at: now };
  return body.access_token;
}

function post(fetchFn: typeof fetch, bearer: string, event: BillingEvent): Promise<Response> {
  return fetchFn(EVENTS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearer}`, "User-Agent": USER_AGENT },
    body: JSON.stringify(event),
  });
}

/**
 * Reports one billing event to Shopify's App Events API and returns its key. Shopify answers 202 even when it later
 * rejects the event, so the Dev Dashboard's billing log is where a rejected one shows. An old token is replaced once.
 */
export async function sendBillingEvent(event: BillingEvent, options: EventsOptions = {}): Promise<string> {
  const { fetchFn = fetch, now = Date.now, env = process.env } = options;
  let response = await post(fetchFn, await getToken(fetchFn, now(), env), event);
  if (response.status === 401) {
    clearTokenCache();
    response = await post(fetchFn, await getToken(fetchFn, now(), env), event);
  }
  if (!response.ok) throw new Error(`Shopify refused the billing event (status ${response.status}).`);
  return event.idempotency_key;
}
