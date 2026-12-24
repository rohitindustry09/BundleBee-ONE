import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { redirect, useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { OfferForm } from "../components/OfferForm";
import { validCurrency } from "../lib/currency";
import { blankInput, checkInput, inputFromOffer, pickedFromInfo } from "../lib/offer-form";
import type { FormState, OfferInput, PickedProduct } from "../lib/offer-form";
import { findTemplate } from "../lib/offer-templates";
import { LIMITS } from "../lib/offers";
import type { OfferType } from "../lib/offers";
import { productIdsOf } from "../lib/offer-products";
import { fetchCollectionInfo, fetchProductInfo, getOffers, saveOffers } from "../services/offers.server";
import { shopCurrency } from "../services/billing-status.server";
import { authenticate } from "../shopify.server";

const TYPES: readonly OfferType[] = ["quantity", "bundle", "bogo", "mix_match", "fbt", "gift", "checkbox_upsell"];
const typeOf = (value: unknown): OfferType => TYPES.find((type) => type === value) ?? "quantity";

/** Names and pictures for the products an offer names, so the form can show cards instead of ids. */
async function productsFor(admin: Parameters<typeof fetchProductInfo>[0], ids: string[], collectionIds: string[] = []): Promise<Record<string, PickedProduct>> {
  const [found, collections] = await Promise.all([
    ids.length > 0 ? fetchProductInfo(admin, ids).catch(() => ({})) : Promise.resolve({}),
    fetchCollectionInfo(admin, collectionIds).catch(() => ({})),
  ]);
  return {
    ...collections,
    ...Object.fromEntries(Object.values(found).map((product) => [product.id, pickedFromInfo(product)])),
  };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  const id = params.id ?? "new";
  // Amounts are typed in the store's currency, so the form and its preview name it. Dollars when Shopify cannot say.
  const currency = validCurrency(await shopCurrency(admin));

  if (id === "new") {
    const query = new URL(request.url).searchParams;
    const template = findTemplate(query.get("template"));
    const type = template ? template.type : typeOf(query.get("type"));
    const state: FormState = { input: blankInput(type, template?.input), products: {} };
    return { type, state, isNew: true as const, currency, shop };
  }

  const config = await getOffers(admin);
  const offer = config.offers.find((candidate) => candidate.id === id);
  if (!offer) throw new Response("Offer not found", { status: 404 });
  const input = inputFromOffer(offer);
  const state: FormState = { input, products: await productsFor(
        admin,
        [...productIdsOf([offer]), ...(offer.type === "gift" ? offer.showOn.productIds : [])],
        offer.type === "gift" ? offer.showOn.collectionIds : [],
      ),
    };
  return { type: offer.type, state, isNew: false as const, currency, shop };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();

  let input: OfferInput;
  try {
    input = JSON.parse(String(form.get("draft") ?? "")) as OfferInput;
  } catch {
    return { ok: false as const, problems: ["The offer could not be read."] };
  }
  const checked = checkInput(input);
  if (!("offer" in checked)) return { ok: false as const, problems: checked.problems };

  const config = await getOffers(admin);
  const id = params.id === "new" ? checked.offer.id : (params.id ?? checked.offer.id);
  const offer = { ...checked.offer, id };
  const exists = config.offers.some((candidate) => candidate.id === id);
  if (!exists && config.offers.length >= LIMITS.offers) {
    return { ok: false as const, problems: [`You can have up to ${LIMITS.offers} offers.`] };
  }
  const offers = exists ? config.offers.map((candidate) => (candidate.id === id ? offer : candidate)) : [...config.offers, offer];

  try {
    await saveOffers(admin, { v: 2, offers });
  } catch (error) {
    return { ok: false as const, problems: [error instanceof Error ? error.message : "Could not save."] };
  }
  return redirect("/app/offers");
};

export default function EditOffer() {
  const { type, state, isNew, currency, shop } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const problems = fetcher.data && !fetcher.data.ok ? fetcher.data.problems : [];

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.ok) {
      shopify.toast.show("The offer was not saved", { isError: true });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  return (
    <OfferForm
      key={String(state.input.id)}
      type={type}
      initial={state}
      isNew={isNew}
      currency={currency}
      shop={shop}
      saving={fetcher.state !== "idle"}
      serverProblems={problems}
      onSave={(input) => fetcher.submit({ draft: JSON.stringify(input) }, { method: "POST" })}
    />
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
