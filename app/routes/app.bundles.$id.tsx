import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { redirect, useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { BundleGroupEditor } from "../components/BundleGroupEditor";
import { bundleGroupFromOffer, checkBundleGroup, emptyBundleGroup } from "../lib/bundle-group-draft";
import type { BundleGroupDraft } from "../lib/bundle-group-draft";
import { newOfferId } from "../lib/offer-draft";
import { findBundleTemplate } from "../lib/offer-templates";
import { LIMITS } from "../lib/offers";
import type { BundleOffer } from "../lib/offers";
import { productIdsOf } from "../lib/offer-products";
import { fetchProductInfo, getOffers, saveOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const id = params.id ?? "new";
  if (id === "new") {
    const template = findBundleTemplate(new URL(request.url).searchParams.get("template"));
    const draft = emptyBundleGroup(newOfferId());
    return { draft: template ? { ...draft, kind: template.kind, value: template.value } : draft, isNew: true as const };
  }

  const config = await getOffers(admin);
  const offer = config.offers.find(
    (candidate): candidate is BundleOffer => candidate.type === "bundle" && candidate.id === id,
  );
  if (!offer) throw new Response("Bundle group not found", { status: 404 });
  const products = await fetchProductInfo(admin, productIdsOf([offer])).catch(() => ({}));
  const titles = Object.fromEntries(Object.entries(products).map(([key, product]) => [key, product.title]));
  return { draft: bundleGroupFromOffer(offer, titles), isNew: false as const };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  let draft: BundleGroupDraft;
  try {
    draft = JSON.parse(String(form.get("draft") ?? "")) as BundleGroupDraft;
  } catch {
    return { ok: false as const, problems: ["The bundle could not be read."] };
  }

  const checked = checkBundleGroup(draft);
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
  return redirect("/app/bundles");
};

export default function EditBundleGroup() {
  const { draft, isNew } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const problems = fetcher.data && !fetcher.data.ok ? fetcher.data.problems : [];

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.ok) {
      shopify.toast.show("The bundle was not saved", { isError: true });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  return (
    <BundleGroupEditor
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
