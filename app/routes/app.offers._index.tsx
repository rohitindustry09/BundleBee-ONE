import { useMemo, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { newOfferId } from "../lib/offer-form";
import { TYPE_LABEL } from "../lib/offer-templates";
import { LIMITS, tierLabel } from "../lib/offers";
import type { Offer, OfferType } from "../lib/offers";
import { offerWarnings } from "../lib/offer-health";
import { fetchProductInfo, getOffers, saveOffers, storefrontProductIds } from "../services/offers.server";
import { planProblem } from "../services/store-status.server";
import { authenticate } from "../shopify.server";

type TypeFilter = "all" | OfferType;
type StatusFilter = "all" | "active" | "paused";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const config = await getOffers(admin);
  const type = new URL(request.url).searchParams.get("type");
  const known = type !== null && type in TYPE_LABEL;
  // Products that are gone or out of stock quietly shrink or hide an offer: say so next to it.
  const info = await fetchProductInfo(admin, storefrontProductIds(config.offers.filter((offer) => offer.enabled))).catch(() => null);
  const warnings: Record<string, string[]> = {};
  if (info) {
    for (const offer of config.offers) {
      const found = offerWarnings(offer, info);
      if (found.length > 0) warnings[offer.id] = found;
    }
  }
  return { offers: config.offers, warnings, initialType: (known ? type : "all") as TypeFilter };
};

/** Applies one bulk or single change to the saved offers. */
function applyIntent(offers: Offer[], intent: string, ids: string[]): Offer[] | null {
  const chosen = new Set(ids);
  switch (intent) {
    case "delete":
      return offers.filter((offer) => !chosen.has(offer.id));
    case "activate":
      return offers.map((offer) => (chosen.has(offer.id) ? { ...offer, enabled: true } : offer));
    case "pause":
      return offers.map((offer) => (chosen.has(offer.id) ? { ...offer, enabled: false } : offer));
    case "duplicate": {
      const copies = offers
        .filter((offer) => chosen.has(offer.id))
        .map((offer) => ({ ...offer, id: newOfferId(), title: `Copy of ${offer.title}`.slice(0, LIMITS.title), enabled: false }));
      return [...offers, ...copies].slice(0, LIMITS.offers);
    }
    default:
      return null;
  }
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const ids = form.getAll("id").map(String);
  const intent = String(form.get("intent") ?? "");
  const config = await getOffers(admin);

  const offers = applyIntent(config.offers, intent, ids);
  if (!offers) return { ok: false as const, message: "Unknown action." };
  const blocked = await planProblem(admin, config.offers, offers);
  if (blocked) return { ok: false as const, message: blocked };
  try {
    await saveOffers(admin, { v: 1, offers });
    return { ok: true as const, intent, count: ids.length };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Could not save." };
  }
};

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function discountWords(kind: string, value: number): string {
  if (kind === "percent") return `${value}% off`;
  if (kind === "amount") return `${value} off`;
  if (kind === "fixed_price") return `for ${value}`;
  return "no discount";
}

function summary(offer: Offer): string {
  switch (offer.type) {
    case "quantity":
      return `${count(offer.productIds.length, "product")} · ${offer.tiers.map((tier) => tierLabel(tier)).join(", ")}`;
    case "bundle":
      return `Main product + ${offer.items.length - 1} more · ${discountWords(offer.kind, offer.value)}`;
    case "bogo":
      return `Buy ${offer.buyQuantity}, get ${offer.getQuantity} · ${offer.reward.kind === "free" ? "free" : discountWords(offer.reward.kind, offer.reward.value)}`;
    case "mix_match":
      return `Any ${offer.choose} of ${count(offer.productIds.length, "product")} · ${discountWords(offer.kind, offer.value)}`;
    case "fbt":
      return `Main product + ${offer.productIds.length} suggested · ${discountWords(offer.kind, offer.value)}`;
    case "gift":
      if (offer.trigger.kind === "subtotal") return `Free gift over ${offer.trigger.value}`;
      return offer.trigger.value > 1 ? `Free gift with ${count(offer.trigger.value, "item")}` : "Free gift with any purchase";
    case "checkbox_upsell":
      return `Checkbox on ${count(offer.hostProductIds.length, "product")} · ${offer.reward.kind === "free" ? "free" : discountWords(offer.reward.kind, offer.reward.value)}`;
  }
}

export default function Offers() {
  const { offers, warnings, initialType } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  const error = fetcher.data && !fetcher.data.ok ? fetcher.data.message : null;

  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>(initialType);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<string[]>([]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return offers.filter(
      (offer) =>
        (type === "all" || offer.type === type) &&
        (status === "all" || (status === "active") === offer.enabled) &&
        (!needle || offer.title.toLowerCase().includes(needle)),
    );
  }, [offers, query, type, status]);

  const run = (intent: string, ids: string[]) => {
    const form = new FormData();
    form.set("intent", intent);
    ids.forEach((id) => form.append("id", id));
    fetcher.submit(form, { method: "POST" });
    setSelected([]);
  };

  const toggle = (id: string, on: boolean) => setSelected((current) => (on ? [...current, id] : current.filter((item) => item !== id)));
  const allVisibleSelected = visible.length > 0 && visible.every((offer) => selected.includes(offer.id));

  if (offers.length === 0) {
    return (
      <s-page heading="Offers">
        <s-button slot="primary-action" variant="primary" href="/app/templates">
          Create offer
        </s-button>
        <s-section>
          <s-empty-state heading="Create your first offer" >
            <s-paragraph>
              Start from a template: quantity breaks (&quot;buy 3, save 15%&quot;) or a bundle (&quot;complete the
              set&quot;). Discounts apply in the cart and at checkout.
            </s-paragraph>
            <s-button slot="primary-action" variant="primary" href="/app/templates">
              Browse templates
            </s-button>
          </s-empty-state>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Offers">
      <s-button slot="primary-action" variant="primary" href="/app/templates">
        Create offer
      </s-button>

      {error && <s-banner tone="critical" heading="Could not save">{error}</s-banner>}

      <s-section padding="none">
        <s-table loading={busy}>
          <s-stack slot="filters" direction="inline" gap="small-200" alignItems="center">
              <s-search-field
                label="Search offers"
                labelAccessibilityVisibility="exclusive"
                placeholder="Search offers"
                value={query}
                onInput={(event) => setQuery(event.currentTarget.value)}
              />
              <s-select
                label="Type"
                labelAccessibilityVisibility="exclusive"
                value={type}
                onChange={(event) => setType(event.currentTarget.value as TypeFilter)}
              >
                <s-option value="all">All types</s-option>
                {Object.entries(TYPE_LABEL).map(([value, label]) => (
                  <s-option key={value} value={value}>
                    {label}
                  </s-option>
                ))}
              </s-select>
              <s-select
                label="Status"
                labelAccessibilityVisibility="exclusive"
                value={status}
                onChange={(event) => setStatus(event.currentTarget.value as StatusFilter)}
              >
                <s-option value="all">All statuses</s-option>
                <s-option value="active">Active</s-option>
                <s-option value="paused">Paused</s-option>
              </s-select>
            </s-stack>
          <s-table-header-row>
            <s-table-header>
              <s-checkbox
                label="Select all offers"
                labelAccessibilityVisibility="exclusive"
                checked={allVisibleSelected}
                onChange={(event) => setSelected(event.currentTarget.checked ? visible.map((offer) => offer.id) : [])}
              />
            </s-table-header>
            <s-table-header listSlot="primary">Offer</s-table-header>
            <s-table-header>Type</s-table-header>
            <s-table-header>Status</s-table-header>
            <s-table-header>Actions</s-table-header>
          </s-table-header-row>
          <s-table-body>
            {visible.map((offer) => (
              <s-table-row key={offer.id}>
                <s-table-cell>
                  <s-checkbox
                    label={`Select ${offer.title}`}
                    labelAccessibilityVisibility="exclusive"
                    checked={selected.includes(offer.id)}
                    onChange={(event) => toggle(offer.id, event.currentTarget.checked)}
                  />
                </s-table-cell>
                <s-table-cell>
                  <s-stack gap="small-300">
                    <s-link href={`/app/offers/${offer.id}`}>{offer.title}</s-link>
                    <s-text color="subdued">{summary(offer)}</s-text>
                    {warnings[offer.id]?.map((warning) => (
                      <s-text key={warning} tone="warning">
                        ⚠ {warning}
                      </s-text>
                    ))}
                  </s-stack>
                </s-table-cell>
                <s-table-cell>
                  <s-badge>{TYPE_LABEL[offer.type]}</s-badge>
                </s-table-cell>
                <s-table-cell>
                  <s-badge tone={offer.enabled ? "success" : "neutral"}>{offer.enabled ? "Active" : "Paused"}</s-badge>
                </s-table-cell>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200">
                    <s-button variant="tertiary" disabled={busy} onClick={() => run(offer.enabled ? "pause" : "activate", [offer.id])}>
                      {offer.enabled ? "Pause" : "Activate"}
                    </s-button>
                    <s-button variant="tertiary" disabled={busy} onClick={() => run("duplicate", [offer.id])}>
                      Duplicate
                    </s-button>
                    <s-button
                      variant="tertiary"
                      tone="critical"
                      disabled={busy}
                      commandFor="delete-offers"
                      command="--show"
                      onClick={() => setToDelete([offer.id])}
                    >
                      Delete
                    </s-button>
                  </s-stack>
                </s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
        {visible.length === 0 && (
          <s-box padding="large">
            <s-text color="subdued">No offers match these filters.</s-text>
          </s-box>
        )}
      </s-section>

      {selected.length > 0 && (
        <s-section>
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-text type="strong">{selected.length} selected</s-text>
            <s-button disabled={busy} onClick={() => run("activate", selected)}>
              Activate
            </s-button>
            <s-button disabled={busy} onClick={() => run("pause", selected)}>
              Pause
            </s-button>
            <s-button tone="critical" disabled={busy} commandFor="delete-offers" command="--show" onClick={() => setToDelete(selected)}>
              Delete
            </s-button>
          </s-stack>
        </s-section>
      )}

      <s-modal id="delete-offers" heading={toDelete.length > 1 ? `Delete ${toDelete.length} offers?` : "Delete this offer?"}>
        <s-text>
          {toDelete.length > 1 ? "These offers" : "This offer"} will stop applying in your store right away. This
          can&apos;t be undone.
        </s-text>
        <s-button slot="secondary-actions" commandFor="delete-offers" command="--hide">
          Cancel
        </s-button>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor="delete-offers"
          command="--hide"
          onClick={() => run("delete", toDelete)}
        >
          Delete
        </s-button>
      </s-modal>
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
