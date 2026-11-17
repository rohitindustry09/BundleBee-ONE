import { useEffect, useMemo, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRouteError } from "react-router";
import { IconTile } from "../components/ui/icons";
import { SInput, STabs, SToggle, useToast } from "../components/ui/sakuga";
import { Badge, Button, Card, ConfirmDialog, Empty, Notice, Page, stagger } from "../components/ui/ui";
import { iconOf } from "../lib/offer-icons";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { newOfferId } from "../lib/offer-form";
import { TYPE_LABEL } from "../lib/offer-templates";
import { LIMITS, tierLabel } from "../lib/offers";
import type { Offer, OfferType } from "../lib/offers";
import { offerWarnings, overlapWarnings } from "../lib/offer-health";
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
  const overlaps = overlapWarnings(config.offers);
  for (const offer of config.offers) {
    const found = [...(info ? offerWarnings(offer, info) : []), ...(overlaps[offer.id] ?? [])];
    if (found.length > 0) warnings[offer.id] = found;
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
  const toast = useToast();
  const told = useRef<unknown>(null);
  useEffect(() => {
    const data = fetcher.data;
    if (!data || !data.ok || told.current === data) return;
    told.current = data;
    const words: Record<string, string> = { activate: "Offer turned on", pause: "Offer paused", delete: "Offer deleted", duplicate: "Offer duplicated" };
    toast.show(words[data.intent] ?? "Saved");
  }, [fetcher.data, toast]);

  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>(initialType);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [toDelete, setToDelete] = useState<Offer | null>(null);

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
  };

  // An offer flipped in this session shows its new state at once, before the save comes back.
  const pending = busy ? String(fetcher.formData?.get("intent") ?? "") : "";
  const pendingIds = busy ? fetcher.formData?.getAll("id").map(String) ?? [] : [];
  const stateOf = (offer: Offer) => {
    if (!pendingIds.includes(offer.id)) return offer.enabled;
    if (pending === "activate") return true;
    if (pending === "pause") return false;
    return offer.enabled;
  };

  if (offers.length === 0) {
    return (
      <Page title="Offers" actions={<Button variant="primary" to="/app/templates">Create offer</Button>}>
        <Card>
          <Empty
            icon="percent"
            title="Create your first offer"
            action={
              <Button variant="primary" to="/app/templates">
                Browse templates
              </Button>
            }
          >
            Start from a template: quantity breaks (&quot;buy 3, save 15%&quot;), a bundle (&quot;complete the set&quot;) or a free gift. Discounts apply in the cart and at checkout.
          </Empty>
        </Card>
      </Page>
    );
  }

  return (
    <Page
      title="Offers"
      subtitle={`${offers.filter((offer) => offer.enabled).length} active of ${offers.length}`}
      actions={
        <Button variant="primary" to="/app/templates">
          Create offer
        </Button>
      }
    >
      {error && (
        <Notice tone="bad" title="Could not save">
          {error}
        </Notice>
      )}

      <div className="bx-spread">
        <div className="bx-row">
          <SInput label="Search offers" placeholder="Search offers" value={query} onChange={setQuery} />
          <select className="bx-input" aria-label="Type" value={type} onChange={(event) => setType(event.currentTarget.value as TypeFilter)} style={{ minWidth: 0 }}>
            <option value="all">All types</option>
            {Object.entries(TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <STabs
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: "All" },
            { value: "active", label: "Active" },
            { value: "paused", label: "Paused" },
          ]}
        />
      </div>

      <div className="bx-stack" style={{ gap: 12 }}>
        {visible.map((offer, index) => {
          const on = stateOf(offer);
          return (
            <article key={offer.id} className={`bx-offer${on ? "" : " bx-offer--off"}`} style={stagger(Math.min(index, 10))}>
              <IconTile name={iconOf(offer)} />
              <div className="bx-offer-main">
                <Link className="bx-offer-title" to={`/app/offers/${offer.id}`}>
                  {offer.title}
                </Link>
                <span className="bx-offer-sum">
                  {TYPE_LABEL[offer.type]} · {summary(offer)}
                </span>
                {warnings[offer.id]?.map((warning) => (
                  <div className="bx-offer-warn" key={warning}>
                    ⚠ {warning}
                  </div>
                ))}
              </div>
              <Badge tone={warnings[offer.id] ? "warn" : on ? "ok" : "plain"}>{warnings[offer.id] ? "Needs attention" : on ? "Active" : "Paused"}</Badge>
              <div className="bx-offer-actions">
                <Button variant="ghost" small disabled={busy} to={`/app/offers/${offer.id}`}>
                  Edit
                </Button>
                <Button variant="ghost" small disabled={busy} onClick={() => run("duplicate", [offer.id])}>
                  Duplicate
                </Button>
                <Button variant="ghost" small disabled={busy} onClick={() => setToDelete(offer)}>
                  Delete
                </Button>
              </div>
              <SToggle checked={on} disabled={busy} label={`${on ? "Pause" : "Activate"} ${offer.title}`} onChange={(next) => run(next ? "activate" : "pause", [offer.id])} />
            </article>
          );
        })}
        {visible.length === 0 && (
          <Card>
            <Empty icon="search" title="No offers match">
              Try a different search or clear the filters.
            </Empty>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this offer?"
        confirm="Delete offer"
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) run("delete", [toDelete.id]);
          setToDelete(null);
        }}
      >
        {toDelete ? `"${toDelete.title}"` : "This offer"} will stop applying in your store right away. This can&apos;t be undone.
      </ConfirmDialog>
    </Page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
