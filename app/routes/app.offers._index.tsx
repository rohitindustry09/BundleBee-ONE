import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { productIdsOf } from "../lib/offer-products";
import { tierLabel } from "../lib/offers";
import type { Offer } from "../lib/offers";
import { fetchProductInfo, getOffers, saveOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const config = await getOffers(admin);
  const products = await fetchProductInfo(admin, productIdsOf(config.offers)).catch(() => ({}));
  const titles = Object.fromEntries(Object.entries(products).map(([id, product]) => [id, product.title]));
  return { offers: config.offers, titles };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const intent = String(form.get("intent") ?? "");
  const config = await getOffers(admin);

  let offers: Offer[] = config.offers;
  if (intent === "delete") offers = offers.filter((offer) => offer.id !== id);
  else if (intent === "toggle") offers = offers.map((offer) => (offer.id === id ? { ...offer, enabled: !offer.enabled } : offer));
  else return { ok: false as const, message: "Unknown action." };

  try {
    await saveOffers(admin, { v: 1, offers });
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Could not save." };
  }
};

function summary(offer: Offer, titles: Record<string, string>): string {
  if (offer.type === "quantity") {
    const tiers = offer.tiers.map((tier) => tierLabel(tier)).join(", ");
    return `${offer.productIds.length} product${offer.productIds.length === 1 ? "" : "s"}: ${tiers}`;
  }
  const names = offer.items.map((item) => `${item.quantity > 1 ? `${item.quantity} × ` : ""}${titles[item.productId] ?? "A product"}`);
  const discount = offer.kind === "percent" ? `${offer.value}% off` : `${offer.value} off each bundle`;
  return `${names.join(" + ")}: ${discount}`;
}

export default function Offers() {
  const { offers, titles } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  const error = fetcher.data && !fetcher.data.ok ? fetcher.data.message : null;

  return (
    <s-page heading="Offers">
      <s-button slot="primary-action" variant="primary" href="/app/offers/new">
        Create offer
      </s-button>

      {error && <s-banner tone="critical" heading="Could not save">{error}</s-banner>}

      {offers.length === 0 ? (
        <s-section>
          <s-stack gap="base">
            <s-heading>No offers yet</s-heading>
            <s-paragraph>
              Make a quantity break (&quot;buy 3, save 15%&quot;) or a bundle (&quot;buy these together, save 10%&quot;).
              The discount is applied in the cart and at checkout.
            </s-paragraph>
            <s-stack direction="inline">
              <s-button variant="primary" href="/app/offers/new">Create your first offer</s-button>
            </s-stack>
          </s-stack>
        </s-section>
      ) : (
        <s-section padding="none">
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Offer</s-table-header>
              <s-table-header>Type</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Actions</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {offers.map((offer) => (
                <s-table-row key={offer.id}>
                  <s-table-cell>
                    <s-stack gap="small-200">
                      <s-link href={`/app/offers/${offer.id}`}>{offer.title}</s-link>
                      <s-text color="subdued">{summary(offer, titles)}</s-text>
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>{offer.type === "quantity" ? "Quantity break" : "Bundle"}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone={offer.enabled ? "success" : "neutral"}>{offer.enabled ? "On" : "Off"}</s-badge>
                  </s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small-200">
                      <s-button
                        disabled={busy}
                        onClick={() => fetcher.submit({ intent: "toggle", id: offer.id }, { method: "POST" })}
                      >
                        {offer.enabled ? "Turn off" : "Turn on"}
                      </s-button>
                      <s-button
                        tone="critical"
                        disabled={busy}
                        onClick={() => fetcher.submit({ intent: "delete", id: offer.id }, { method: "POST" })}
                      >
                        Delete
                      </s-button>
                    </s-stack>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-section>
      )}
    </s-page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
