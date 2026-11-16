import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { redirect, useFetcher, useLoaderData, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { BundleWizard } from "../components/BundleWizard";
import { QuantityWizard } from "../components/QuantityWizard";
import { bundleGroupFromOffer, checkBundleGroup, emptyBundleGroup } from "../lib/bundle-group-draft";
import type { BundleGroupDraft } from "../lib/bundle-group-draft";
import { checkDraft, draftFromOffer, emptyDraft, newOfferId } from "../lib/offer-draft";
import type { OfferDraft } from "../lib/offer-draft";
import { productIdsOf } from "../lib/offer-products";
import { findBundleTemplate, findQuantityTemplate } from "../lib/offer-templates";
import { LIMITS } from "../lib/offers";
import type { BundleOffer, Offer } from "../lib/offers";
import { fetchProductInfo, getOffers, saveOffers } from "../services/offers.server";
import { authenticate } from "../shopify.server";

type OfferKind = "quantity" | "bundle";

const kindOf = (value: unknown): OfferKind => (value === "bundle" ? "bundle" : "quantity");

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const id = params.id ?? "new";

  if (id === "new") {
    const query = new URL(request.url).searchParams;
    const template = query.get("template");
    if (kindOf(query.get("type")) === "bundle") {
      const found = findBundleTemplate(template);
      const draft = emptyBundleGroup(newOfferId());
      return {
        kind: "bundle" as const,
        draft: found ? { ...draft, kind: found.kind, value: found.value } : draft,
        isNew: true as const,
      };
    }
    const found = findQuantityTemplate(template);
    const draft = emptyDraft(newOfferId());
    return { kind: "quantity" as const, draft: found ? { ...draft, tiers: found.tiers } : draft, isNew: true as const };
  }

  const config = await getOffers(admin);
  const offer = config.offers.find((candidate) => candidate.id === id);
  if (!offer) throw new Response("Offer not found", { status: 404 });
  const products = await fetchProductInfo(admin, productIdsOf([offer])).catch(() => ({}));
  if (offer.type === "bundle") {
    return { kind: "bundle" as const, draft: bundleGroupFromOffer(offer as BundleOffer, products), isNew: false as const };
  }
  return { kind: "quantity" as const, draft: draftFromOffer(offer, products), isNew: false as const };
};

/** Checks the submitted draft for its type; the offer to save, or what to fix. */
function readOffer(kind: OfferKind, raw: string): { offer: Offer } | { problems: string[] } {
  try {
    const parsed: unknown = JSON.parse(raw);
    const checked = kind === "bundle" ? checkBundleGroup(parsed as BundleGroupDraft) : checkDraft(parsed as OfferDraft);
    return checked.offer ? { offer: checked.offer } : { problems: checked.problems };
  } catch {
    return { problems: ["The offer could not be read."] };
  }
}

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const read = readOffer(kindOf(form.get("kind")), String(form.get("draft") ?? ""));
  if (!("offer" in read)) return { ok: false as const, problems: read.problems };

  const config = await getOffers(admin);
  const id = params.id === "new" ? read.offer.id : (params.id ?? read.offer.id);
  const offer = { ...read.offer, id };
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
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const problems = fetcher.data && !fetcher.data.ok ? fetcher.data.problems : [];

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.ok) {
      shopify.toast.show("The offer was not saved", { isError: true });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  const saving = fetcher.state !== "idle";
  const save = (draft: OfferDraft | BundleGroupDraft) =>
    fetcher.submit({ kind: data.kind, draft: JSON.stringify(draft) }, { method: "POST" });

  return data.kind === "bundle" ? (
    <BundleWizard key={data.draft.id} initial={data.draft} isNew={data.isNew} saving={saving} serverProblems={problems} onSave={save} />
  ) : (
    <QuantityWizard key={data.draft.id} initial={data.draft} isNew={data.isNew} saving={saving} serverProblems={problems} onSave={save} />
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
