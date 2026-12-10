import type { ActionFunctionArgs } from "react-router";
import { MAX_BODY_BYTES, parseEvents } from "../lib/track";
import { recordEvents, withinAllowance } from "../services/track.server";
import { authenticate } from "../shopify.server";

// The storefront reports which offers were seen, used and added to the cart, through the store's own
// app proxy (/apps/bundlebee/track). The proxy signature is checked first, and the store comes only
// from the verified request, never from the body. Only anonymous daily counters are kept, so there is
// nothing about a visitor to store; a failure here is never shown to the shopper.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) return new Response(null, { status: 401 });
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!withinAllowance(session.shop)) return new Response(null, { status: 204 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return new Response(null, { status: 204 });

  try {
    await recordEvents(session.shop, parseEvents(await request.text()));
  } catch (error) {
    console.error(`Could not record offer events for ${session.shop}`, error);
  }
  return new Response(null, { status: 204 });
};
