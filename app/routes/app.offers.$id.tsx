import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { redirect, useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { OfferEditor } from "../components/OfferEditor";
import { checkDraft, draftFromOffer, emptyDraft, newOfferId } from "../lib/offer-draft";
import type { OfferDraft } from "../lib/offer-draft";
import { LIMITS } from "../lib/offers";
import { findQuantityTemplate } from "../lib/offer-templates";
import { productIdsOf } from "../lib/offer-products";
import { fetchProductInfo, getOffers, saveOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const id = params.id ?? "new";
  if (id === "new") {
    const template = findQuantityTemplate(new URL(request.url).searchParams.get("template"));
    const draft = emptyDraft(newOfferId());
    return { draft: template ? { ...draft, tiers: template.tiers } : draft, isNew: true as const };
  }

  const config = await getOffers(admin);
  const offer = config.offers.find((candidate) => candidate.id === id);
  if (!offer) throw new Response("Offer not found", { status: 404 });
  const products = await fetchProductInfo(admin, productIdsOf([offer])).catch(() => ({}));
  const titles = Object.fromEntries(Object.entries(products).map(([key, product]) => [key, product.title]));
  return { draft: draftFromOffer(offer, titles), isNew: false as const };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  let draft: OfferDraft;
  try {
    draft = JSON.parse(String(form.get("draft") ?? "")) as OfferDraft;
  } catch {
    return { ok: false as const, problems: ["The offer could not be read."] };
  }

  const checked = checkDraft(draft);
  if (!checked.offer) return { ok: false as const, problems: checked.problems };

  const config = await getOffers(admin);
  const id = params.id === "new" ? checked.offer.id : (params.id ?? checked.offer.id);
  const offer = { ...checked.offer, id };
  const exists = config.offers.some((candidate) => candidate.id === id);
  if (!exists && config.offers.length >= LIMITS.offers) {
    return { ok: false as const, problems: [`You can have up to ${LIMITS.offers} offers.`] };
  }
  const offers = exists ? config.offers.map((candidate) => (candidate.id === id ? offer : candidate)) : [...config.offers, offer];

  try {
    await saveOffers(admin, { v: 1, offers });
  } catch (error) {
    return { ok: false as const, problems: [error instanceof Error ? error.message : "Could not save."] };
  }
  return redirect("/app/offers");
};

export default function EditOffer() {
  const { draft, isNew } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const problems = fetcher.data && !fetcher.data.ok ? fetcher.data.problems : [];

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.ok) {
      shopify.toast.show("The offer was not saved", { isError: true });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  return (
    <OfferEditor
      key={draft.id}
      initial={draft}
      isNew={isNew}
      saving={fetcher.state !== "idle"}
      serverProblems={problems}
      onSave={(next) => fetcher.submit({ draft: JSON.stringify(next) }, { method: "POST" })}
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
