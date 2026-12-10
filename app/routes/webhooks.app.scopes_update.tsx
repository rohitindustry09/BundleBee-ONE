import type { ActionFunctionArgs } from "react-router";
import { authenticateWebhookSafely } from "../services/webhook-auth.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const checked = await authenticateWebhookSafely(request);
  if (checked instanceof Response) return checked;
  const { payload, session, topic, shop } = checked;
  console.log(`Received ${topic} webhook for ${shop}`);

  const current = Array.isArray(payload.current) ? (payload.current as string[]) : [];
  if (session) {
    // Only a record of the scopes: the next sign-in writes them again, so a failure here is logged
    // and answered with success rather than making Shopify retry.
    await db.session
      .update({ where: { id: session.id }, data: { scope: current.toString() } })
      .catch((error: unknown) => console.error(`Could not save the scopes for ${shop}`, error));
  }
  return new Response();
};
