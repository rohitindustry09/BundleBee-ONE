import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRouteError } from "react-router";
import { GiftBarCard } from "../components/GiftBarCard";
import { IconTile } from "../components/ui/icons";
import { SInput, SSelect, STabs, SToggle, useToast } from "../components/ui/controls";
import { Badge, Button, Card, ConfirmDialog, Empty, Notice, Page, stagger } from "../components/ui/ui";
import { DEFAULT_GIFT_BAR } from "../lib/gift-bar";
import { iconOf } from "../lib/offer-icons";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { newOfferId } from "../lib/offer-form";
import { TYPE_LABEL } from "../lib/offer-templates";
import { LIMITS } from "../lib/offers";
import type { Offer, OfferType } from "../lib/offers";
import { offerWarnings, overlapWarnings } from "../lib/offer-health";
import { moneyIn, summary } from "../lib/offer-summary";
import { validCurrency } from "../lib/currency";
import { shopCurrency } from "../services/billing-status.server";
import { getGiftBar, saveGiftBar } from "../services/gift-bar.server";
import { fetchProductInfo, getOffers, saveOffers, storefrontProductIds } from "../services/offers.server";
import { logAndUse } from "../lib/fallback";
import { authenticate } from "../shopify.server";

type TypeFilter = "all" | OfferType;
type StatusFilter = "all" | "active" | "paused";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const [config, currency, giftBar] = await Promise.all([
    getOffers(admin),
    shopCurrency(admin),
    // The gift bar's look is a nicety: if it cannot be read, the page still works and shows the standard one.
    getGiftBar(admin).catch(logAndUse("Could not read the gift bar settings", DEFAULT_GIFT_BAR)),
  ]);
  const query = new URL(request.url).searchParams;
  const type = query.get("type");
  const known = type !== null && type in TYPE_LABEL;
  // Products that are gone or out of stock quietly shrink or hide an offer: say so next to it.
  const info = await fetchProductInfo(admin, storefrontProductIds(config.offers.filter((offer) => offer.enabled))).catch(logAndUse("Could not check the offers' products", null));
  const warnings: Record<string, string[]> = {};
  const overlaps = overlapWarnings(config.offers);
  for (const offer of config.offers) {
    const found = [...(info ? offerWarnings(offer, info) : []), ...(overlaps[offer.id] ?? [])];
    if (found.length > 0) warnings[offer.id] = found;
  }
  return {
    offers: config.offers,
    warnings,
    initialType: (known ? type : "all") as TypeFilter,
    currency: validCurrency(currency),
    giftBar,
    hasGifts: config.offers.some((offer) => offer.type === "gift"),
    // An offer's Design step sends the merchant here to change the bar, with the panel already open.
    giftBarOpen: query.get("gift-bar") === "open",
  };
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

/** Saves the gift bar's look from the card's form. Anything unusable in it is replaced by the standard look, never trusted. */
async function saveGiftBarFrom(admin: Parameters<typeof saveGiftBar>[0], form: FormData) {
  try {
    const giftBar = await saveGiftBar(admin, {
      on: form.get("on") !== "false",
      position: form.get("position"),
      shape: form.get("shape"),
      background: form.get("background"),
      text: form.get("text"),
      done: form.get("done"),
    });
    return { ok: true as const, intent: "gift-bar", giftBar };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Could not save." };
  }
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "gift-bar") return saveGiftBarFrom(admin, form);
  const ids = form.getAll("id").map(String);
  const config = await getOffers(admin);

  const offers = applyIntent(config.offers, intent, ids);
  if (!offers) return { ok: false as const, message: "Unknown action." };
  try {
    await saveOffers(admin, { v: 1, offers });
    return { ok: true as const, intent, count: ids.length };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Could not save." };
  }
};

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type ViewMode = "list" | "cards" | "compact";
const VIEW_KEY = "bundlebee.offers.view";

interface Job {
  intent: string;
  ids: string[];
}

export default function Offers() {
  const { offers, warnings, initialType, currency, giftBar, hasGifts, giftBarOpen } = useLoaderData<typeof loader>();
  const money = moneyIn(currency);
  const fetcher = useFetcher<typeof action>();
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
  const [view, setView] = useState<ViewMode>("list");
  // Read before the first paint, so the page does not draw as a list and then switch to the layout you chose.
  useIsoLayoutEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      if (saved === "list" || saved === "cards" || saved === "compact") setView(saved);
    } catch {
      // storage can be unavailable; the list view is fine
    }
  }, []);
  const chooseView = (next: ViewMode) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // not remembered, still shown
    }
  };

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return offers.filter(
      (offer) =>
        (type === "all" || offer.type === type) &&
        (status === "all" || (status === "active") === offer.enabled) &&
        (!needle || offer.title.toLowerCase().includes(needle)),
    );
  }, [offers, query, type, status]);

  // Changes go out one after another, so several offers can be flipped quickly and the rest of the page stays usable.
  const [queue, setQueue] = useState<Job[]>([]);
  const [working, setWorking] = useState<Job | null>(null);
  const inFlight = useRef(false);
  const run = (intent: string, ids: string[]) => setQueue((jobs) => [...jobs, { intent, ids }]);

  useEffect(() => {
    if (fetcher.state !== "idle") {
      inFlight.current = true;
      return;
    }
    if (inFlight.current) {
      inFlight.current = false;
      setWorking(null);
      return;
    }
    if (working || queue.length === 0) return;
    const [next, ...rest] = queue;
    setWorking(next);
    setQueue(rest);
    const form = new FormData();
    form.set("intent", next.intent);
    next.ids.forEach((id) => form.append("id", id));
    fetcher.submit(form, { method: "POST" });
  }, [fetcher, fetcher.state, queue, working]);

  // An offer being saved shows its new state at once, and its row shows that it is loading.
  const jobs = working ? [working, ...queue] : queue;
  const loading = (offer: Offer) => jobs.some((job) => job.ids.includes(offer.id));
  const stateOf = (offer: Offer) => {
    const last = jobs.filter((job) => job.ids.includes(offer.id) && (job.intent === "activate" || job.intent === "pause")).at(-1);
    return last ? last.intent === "activate" : offer.enabled;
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

      <GiftBarCard settings={giftBar} currency={currency} hasGifts={hasGifts} startOpen={giftBarOpen} />

      <div className="bx-toolbar">
        <SInput label="Search offers" placeholder="Search offers" value={query} onChange={setQuery} />
        <SSelect
          label="Type"
          value={type}
          onChange={setType}
          options={[{ value: "all", label: "All types" }, ...Object.entries(TYPE_LABEL).map(([value, label]) => ({ value: value as TypeFilter, label }))]}
        />
        <div className="bx-toolbar-end">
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
          <STabs
            label="Layout"
            value={view}
            onChange={chooseView}
            options={[
              { value: "list", label: "List" },
              { value: "cards", label: "Cards" },
              { value: "compact", label: "Compact" },
            ]}
          />
        </div>
      </div>

      <div className={`bx-offers bx-offers--${view}`}>
        {visible.map((offer, index) => {
          const on = stateOf(offer);
          const saving = loading(offer);
          return (
            <article key={offer.id} className={`bx-offer${on ? "" : " bx-offer--off"}`} data-loading={saving} style={stagger(Math.min(index, 10))}>
              <IconTile name={iconOf(offer)} />
              <div className="bx-offer-main">
                <Link className="bx-offer-title" to={`/app/offers/${offer.id}`}>
                  {offer.title}
                </Link>
                <span className="bx-offer-sum">
                  {TYPE_LABEL[offer.type]} · {summary(offer, money)}
                </span>
                {warnings[offer.id]?.map((warning) => (
                  <div className="bx-offer-warn" key={warning}>
                    {warning}
                  </div>
                ))}
              </div>
              <Badge tone={warnings[offer.id] ? "warn" : on ? "ok" : "plain"}>{warnings[offer.id] ? "Needs attention" : on ? "Active" : "Paused"}</Badge>
              <div className="bx-offer-actions">
                <Button variant="ghost" small to={`/app/offers/${offer.id}`}>
                  Edit
                </Button>
                <Button variant="ghost" small disabled={saving} onClick={() => run("duplicate", [offer.id])}>
                  Duplicate
                </Button>
                <Button variant="ghost" small disabled={saving} onClick={() => setToDelete(offer)}>
                  Delete
                </Button>
              </div>
              <SToggle checked={on} disabled={saving} label={`${on ? "Pause" : "Activate"} ${offer.title}`} onChange={(next) => run(next ? "activate" : "pause", [offer.id])} />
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
