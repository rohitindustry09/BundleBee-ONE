import { useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useRouteError } from "react-router";
import { SProgress } from "../components/ui/controls";
import { Badge, Button, Card, ConfirmDialog, Notice, Page, stagger } from "../components/ui/ui";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { FeesCard } from "../components/FeesCard";
import { FreePlanBanner } from "../components/FreePlanBanner";
import { useLiveRefresh } from "../components/useLiveRefresh";
import { OverviewSection } from "../components/OverviewSection";
import { Icon, IconTile } from "../components/ui/icons";
import db from "../db.server";
import { periodKeyFor } from "../lib/billing-period";
import { periodSummary } from "../lib/billing-report";
import { freePlan } from "../lib/free-plan";
import { iconOf } from "../lib/offer-icons";
import { TYPE_LABEL } from "../lib/offer-templates";
import { setupProgress, setupSteps } from "../lib/setup-steps";
import { embedEditorLink } from "../lib/theme-links";
import { offerWarnings, overlapWarnings } from "../lib/offer-health";
import { deleteAutomaticDiscount, fetchProductInfo, findStrayDiscounts, getDiscountIds, getOffersAndDiscountIds, listActiveDiscounts, removeStrayDiscounts, storefrontProductIds } from "../services/offers.server";
import { syncBilling } from "../services/billing-status.server";
import { getDiscountsStatus } from "../services/store-status.server";
import { listThemes } from "../services/themes.server";
import { logAndUse } from "../lib/fallback";
import { authenticate } from "../shopify.server";

/** How often the setup status re-checks the store while the page is open and visible. */
const REFRESH_MS = 30_000;

/** "Remove the extras": deletes leftover BundleBee discounts that stack on the real one. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "delete-discount") {
    const result = await deleteAutomaticDiscount(admin, String(form.get("id") ?? ""), await getDiscountIds(admin));
    return { removed: result.ok ? 1 : 0, message: result.ok ? "" : result.message };
  }
  if (intent !== "cleanup") return { removed: 0, message: "" };
  return { removed: await removeStrayDiscounts(admin, await getDiscountIds(admin)), message: "" };
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  // Each call to Shopify takes a few hundred milliseconds from the server, so every call that needs nothing from another
  // starts at once and the page waits for the slowest, not for the sum. The themes and the plan are not needed to start
  // the discount calls, so they run alongside them. Reading the plan from Shopify first means an approval, or a new
  // month, brings paused offers back as soon as the app opens.
  const themesRead = listThemes(admin);
  const planSynced = syncBilling(admin, session.shop, { fresh: new URL(request.url).searchParams.has("plan_handle") }).catch(logAndUse(`Could not read the plan for ${session.shop}`, null));
  const { config, discountIds } = await getOffersAndDiscountIds(admin);
  const enabled = config.offers.filter((offer) => offer.enabled);
  // These four need the discount ids and the enabled offers, and nothing from each other.
  const [discount, strayList, storeDiscounts, info] = await Promise.all([
    getDiscountsStatus(admin, discountIds),
    findStrayDiscounts(admin, discountIds),
    listActiveDiscounts(admin, discountIds),
    // Offers with a product that is gone or out of stock quietly show less: count them for a banner.
    fetchProductInfo(admin, storefrontProductIds(enabled)).catch(logAndUse("Could not check the offers' products", null)),
  ]);
  const [themes] = await Promise.all([themesRead, planSynced]);
  const strays = strayList.length;

  const live = themes?.find((theme) => theme.live) ?? null;
  // eslint-disable-next-line no-undef
  const apiKey = process.env.SHOPIFY_API_KEY || "";

  const embedLink = embedEditorLink(session.shop, apiKey);
  const embed = live?.embed ?? null;

  const steps = setupSteps({
    enabledCount: enabled.length,
    discountState: discount.state,
    themeReadable: themes !== null,
    embed,
    embedLink,
  });

  const overlaps = overlapWarnings(config.offers);
  const needAttention = enabled.filter((offer) => (info ? offerWarnings(offer, info).length > 0 : false) || (overlaps[offer.id]?.length ?? 0) > 0).length;

  const recent = config.offers.slice(-6).reverse().map((offer) => ({
    id: offer.id,
    title: offer.title,
    type: TYPE_LABEL[offer.type],
    icon: iconOf(offer),
    enabled: offer.enabled,
    warned: (info ? offerWarnings(offer, info).length > 0 : false) || (overlaps[offer.id]?.length ?? 0) > 0,
  }));

  // What the plan has cost so far comes from our own records, so it shows even if Shopify is slow.
  const billing = await db.billingShop.findUnique({ where: { shop: session.shop } });
  // A store without an approved plan is on the free plan: its 10 free orders are counted by calendar month.
  const onFreePlan = !billing || billing.status === "pending" || billing.status === "inactive";
  const freeUsage = onFreePlan ? await db.billingUsage.findUnique({ where: { shop_periodKey: { shop: session.shop, periodKey: periodKeyFor(null, new Date()) } } }) : null;
  const periodKey = periodKeyFor(billing?.periodStart ?? null, new Date());
  const usage = billing?.status === "active" ? await db.billingUsage.findUnique({ where: { shop_periodKey: { shop: session.shop, periodKey } } }) : null;
  const fees = billing?.status === "active" ? periodSummary(usage) : null;

  return {
    fees,
    free: onFreePlan ? freePlan(freeUsage?.orders ?? 0) : null,
    widget: themes === null || embed === null ? ("unknown" as const) : embed === "added" ? ("enabled" as const) : ("disabled" as const),
    discount,
    needAttention,
    strays,
    storeDiscounts,
    recent,
    totalOffers: config.offers.length,
    activeOffers: enabled.length,
    steps,
    progress: setupProgress(steps),
    themesReadable: themes !== null,
    // Offers are on but the one theme switch is not: the single thing to fix.
    embedLink: enabled.length > 0 && themes !== null && embed !== "added" ? embedLink : null,
  };
};

const DISCOUNT_BADGE = {
  ACTIVE: { tone: "ok", label: "Discount live" },
  SCHEDULED: { tone: "warn", label: "Discount scheduled" },
  EXPIRED: { tone: "bad", label: "Discount expired" },
  MISSING: { tone: "plain", label: "Discount not created yet" },
} as const;

function RefreshButton() {
  const revalidator = useLiveRefresh(REFRESH_MS);
  return (
    <Button variant="ghost" small loading={revalidator.state === "loading"} onClick={() => revalidator.revalidate()}>
      Refresh
    </Button>
  );
}

function StoreDiscounts({ discounts }: { discounts: { id: string; title: string; how: "automatic" | "code"; ours: boolean; madeBy: string | null }[] }) {
  const fetcher = useFetcher<typeof action>();
  const [asking, setAsking] = useState<{ id: string; title: string } | null>(null);
  return (
    <Card index={3}>
      <h2>Discounts active in your store</h2>
      <p className="bx-muted" style={{ margin: "0 0 12px" }}>
        BundleBee should be the only one discounting these products. If a cart comes out cheaper than an offer says, look for another discount here. Another app&apos;s discount keeps working at checkout even after its widgets are turned off in your theme, until you turn it off in that app or deactivate it in Shopify Discounts.
      </p>
      {fetcher.data?.message && (
        <div style={{ marginBottom: 12 }}>
          <Notice tone="warn" title="That discount could not be removed here">
            {fetcher.data.message}
          </Notice>
        </div>
      )}
      <div className="bx-stack" style={{ gap: 8 }}>
        {discounts.map((discount) => (
          <div key={discount.id} className="bx-spread">
            <span className="bx-row">
              <strong>{discount.title}</strong>
              <Badge tone={discount.ours ? "ok" : discount.madeBy ? "warn" : "plain"} dot={false}>
                {discount.ours ? "BundleBee" : discount.madeBy ? `Made by ${discount.madeBy}` : discount.how === "automatic" ? "Automatic" : "Discount code"}
              </Badge>
            </span>
            {!discount.ours && discount.madeBy && (
              <Button variant="ghost" to={`shopify://admin/discounts/${discount.id.split("/").pop()}`}>
                Open in Shopify
              </Button>
            )}
            {!discount.ours && !discount.madeBy && discount.how === "automatic" && (
              <Button variant="ghost" disabled={fetcher.state !== "idle"} onClick={() => setAsking({ id: discount.id, title: discount.title })}>
                Delete
              </Button>
            )}
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={asking !== null}
        title="Delete this discount?"
        confirm="Delete discount"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) {
            const form = new FormData();
            form.set("intent", "delete-discount");
            form.set("id", asking.id);
            fetcher.submit(form, { method: "POST" });
          }
          setAsking(null);
        }}
      >
        {asking ? `"${asking.title}"` : "This discount"} will stop applying to orders right away. It will also be removed from your Shopify Discounts page.
      </ConfirmDialog>
    </Card>
  );
}

function StrayDiscounts({ count }: { count: number }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <Notice
      tone="bad"
      title={`${count} extra BundleBee ${count === 1 ? "discount is" : "discounts are"} stacking on your offers`}
      action={
        <Button
          variant="primary"
          loading={fetcher.state !== "idle"}
          onClick={() => {
            const form = new FormData();
            form.set("intent", "cleanup");
            fetcher.submit(form, { method: "POST" });
          }}
        >
          Remove the extras
        </Button>
      }
    >
      Old copies of your offers are still running at checkout, even ones you paused. That is why a deal like buy 1 get 1 free can make everything free. Removing them is safe: the offers you see here keep working.
    </Notice>
  );
}

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const discountBadge = DISCOUNT_BADGE[data.discount.state];
  const allDone = data.progress.done === data.progress.total;

  return (
    <Page title="Hive" subtitle="Your offers and your store at a glance" actions={<RefreshButton />}>
      <section className="bx-hero">
        <div className="bx-hero-main">
          <div className="bx-row" style={{ gap: 8 }}>
            <span className={`bx-live${allDone ? "" : " bx-live--setup"}`}>
              <i aria-hidden="true" />
              {allDone ? "Live" : "Setup in progress"}
            </span>
            <Badge tone={discountBadge.tone}>{discountBadge.label}</Badge>
          </div>
          <h1>{allDone ? "Your hive is buzzing" : "Finish setting up your hive"}</h1>
          <p>
            {allDone
              ? "Everything is set up. Create another offer, or see how shoppers use the ones you have."
              : `${data.progress.done} of ${data.progress.total} steps done. Your offers show on product pages and apply at checkout once these are finished.`}
          </p>
          <div className="bx-actions">
            <Button variant="primary" to="/app/templates">
              Create offer
            </Button>
            <Button to="/app/offers">All offers</Button>
          </div>
        </div>
        <dl className="bx-hero-facts">
          <div>
            <dt>Active offers</dt>
            <dd>{data.activeOffers}</dd>
          </div>
          <div>
            <dt>Total offers</dt>
            <dd>{data.totalOffers}</dd>
          </div>
          <div>
            <dt>Need attention</dt>
            <dd className={data.needAttention > 0 ? "is-warn" : undefined}>{data.needAttention}</dd>
          </div>
        </dl>
      </section>

      {data.free && <FreePlanBanner plan={data.free} />}
      <OverviewSection widget={data.widget} />

      {data.fees && <FeesCard period={data.fees} />}

      {data.strays > 0 && <StrayDiscounts count={data.strays} />}
      {data.discount.hasErrors && (
        <Notice tone="bad" title="Shopify reported an error running your discount">
          Your offers may not be applying at checkout. Open an offer and save it again to rebuild the discount; if this keeps happening, check Discounts in your Shopify admin.
        </Notice>
      )}
      {!data.themesReadable && (
        <Notice tone="warn" title="Approve the theme permission">
          BundleBee checks whether it is switched on in your theme. Reopen the app and approve the updated permissions to turn this on.
        </Notice>
      )}
      {data.embedLink && (
        <Notice
          tone="warn"
          title="Your offers are not showing on your product pages yet"
          action={
            <Button variant="primary" href={data.embedLink}>
              Turn on BundleBee
            </Button>
          }
        >
          Turn on BundleBee in your theme. It is one switch, and offers appear on their own.
        </Notice>
      )}
      {data.needAttention > 0 && (
        <Notice
          tone="warn"
          title={`${data.needAttention} ${data.needAttention === 1 ? "offer needs" : "offers need"} attention`}
          action={
            <Button to="/app/offers" small>
              See which
            </Button>
          }
        >
          A product in {data.needAttention === 1 ? "it is" : "them is"} out of stock or deleted, or it overlaps another offer, so {data.needAttention === 1 ? "it does" : "they do"} less than you set up.
        </Notice>
      )}
      {data.storeDiscounts.length > 0 && <StoreDiscounts discounts={data.storeDiscounts} />}

      <div className="bx-bento">
      {data.recent.length > 0 && (
        <Card index={1} className={allDone ? "bx-span-12" : "bx-span-7"}>
          <div className="bx-spread" style={{ marginBottom: 14 }}>
            <h2>Your offers</h2>
            <Button variant="ghost" small to="/app/offers">
              {data.totalOffers > data.recent.length ? `See all ${data.totalOffers}` : "Manage"} →
            </Button>
          </div>
          <div className="bx-offers bx-offers--rows">
            {data.recent.map((offer, index) => (
              <div key={offer.id} className={`bx-offer${offer.enabled ? "" : " bx-offer--off"}`} style={stagger(index)}>
                <IconTile name={offer.icon} />
                <div className="bx-offer-main">
                  <Link className="bx-offer-title" to={`/app/offers/${offer.id}`}>
                    {offer.title}
                  </Link>
                  <span className="bx-offer-sum">{offer.type}</span>
                </div>
                <Badge tone={offer.warned ? "warn" : offer.enabled ? "ok" : "plain"}>{offer.warned ? "Needs attention" : offer.enabled ? "Active" : "Paused"}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!allDone && (
        <Card index={2} className={data.recent.length > 0 ? "bx-span-5" : "bx-span-12"}>
          <h2>Setup</h2>
          <p className="bx-muted" style={{ margin: "0 0 14px" }}>
            {data.progress.done} of {data.progress.total} steps done
          </p>
          <div style={{ margin: "-6px 0 8px" }}>
            <SProgress value={data.progress.total ? data.progress.done / data.progress.total : 0} label="Setup progress" doneLabel="All set" />
          </div>
          <ol className="bx-steps">
            {data.steps.map((step, index) => (
              <li key={step.id} className={`bx-step${step.status === "done" ? " bx-step--done" : ""}`} style={stagger(index)}>
                <span className="bx-step-mark" aria-hidden="true">
                  {step.status === "done" ? <Icon name="check" size={14} /> : index + 1}
                </span>
                <div className="bx-step-body">
                  <div className="bx-step-title">{step.title}</div>
                  <div className="bx-step-detail">{step.detail}</div>
                </div>
                {step.status !== "done" &&
                  (step.external ? (
                    <Button href={step.href} small>
                      {step.action}
                    </Button>
                  ) : (
                    <Button to={step.href} small>
                      {step.action}
                    </Button>
                  ))}
              </li>
            ))}
          </ol>
        </Card>
      )}

      </div>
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
