import { authenticate } from "../shopify.server";

type WebhookContext = Awaited<ReturnType<typeof authenticate.webhook>>;

/**
 * Checks a webhook. A Response thrown by the library (a bad signature, answered 401) is passed on.
 * Any other failure, such as a token that could not be refreshed, is logged and answered with
 * success so Shopify does not keep retrying.
 */
export async function authenticateWebhookSafely(
  request: Request,
): Promise<WebhookContext | Response> {
  try {
    return await authenticate.webhook(request);
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("Could not check the webhook", error);
    return new Response();
  }
}
