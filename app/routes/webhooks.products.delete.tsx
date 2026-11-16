import type { ActionFunctionArgs } from "react-router";
import { handleProductDeleted } from "../services/offers.server";
import { authenticate } from "../shopify.server";

/** A product was deleted: offers that named it are trimmed, or paused if they cannot work without it. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, payload, topic, shop } = await authenticate.webhook(request);
  const number = typeof payload.id === "number" || typeof payload.id === "string" ? String(payload.id) : null;
  if (!admin || !number || !/^\d+$/.test(number)) return new Response();

  try {
    // Pruning a product that is already gone changes nothing, so a repeated webhook is harmless.
    await handleProductDeleted(admin, `gid://shopify/Product/${number}`);
  } catch (error) {
    console.error(`Could not update offers after product ${number} was deleted for ${shop} (${topic})`, error);
    return new Response(undefined, { status: 500 });
  }
  return new Response();
};
