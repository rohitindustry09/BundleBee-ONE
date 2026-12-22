/**
 * Draws the app's real pages, with sample offers, as still HTML for the App Store listing images.
 *
 * It renders the app's own route components (the ones Shopify shows in the admin) with the app's own stylesheet. Only the data is
 * made up: the loaders are replaced by sample values, and the server-only modules by empty stand-ins (see vite.config.mjs).
 *
 *   npx vite-node -c docs/listing/app-screens/vite.config.mjs docs/listing/app-screens/render.tsx
 *   then docs/listing/app-screens/shoot.sh turns each page into a 1600 x 900 picture.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";
import { ToastProvider } from "../../../app/components/ui/controls";
import { addOrder, feeForOrder } from "../../../app/lib/billing-fee";
import type { PeriodState } from "../../../app/lib/billing-fee";
import { blankInput, checkInput } from "../../../app/lib/offer-form";
import type { OfferInput, PickedProduct } from "../../../app/lib/offer-form";
import { iconOf } from "../../../app/lib/offer-icons";
import { blockPill, embedPill } from "../../../app/lib/theme-pill";
import { findTemplate, TYPE_LABEL } from "../../../app/lib/offer-templates";
import type { Offer } from "../../../app/lib/offers";
import { setupProgress, setupSteps } from "../../../app/lib/setup-steps";
import Editor from "../../../app/routes/app.offers.$id";
import Analytics from "../../../app/routes/app.analytics";
import Help from "../../../app/routes/app.guide";
import Offers from "../../../app/routes/app.offers._index";
import Home from "../../../app/routes/app._index";
import Templates from "../../../app/routes/app.templates";

const OUT = path.resolve(import.meta.dirname, "out");
const P = (n: number) => `gid://shopify/Product/${n}`;
const PHOTO = "https://bundlebee-deals-store.myshopify.com/cdn/shop/files/63387e40-e357-40ec-b873-a5f914f83f1e.png?v=1797849146&width=240";

/** A saved offer made the way the app makes one: from a template's starting values, checked by the app's own rules. */
function offer(templateId: string, title: string, over: OfferInput, enabled = true): Offer {
  const template = findTemplate(templateId);
  if (!template) throw new Error(`No template ${templateId}`);
  const result = checkInput({ ...blankInput(template.type, template.input), title, enabled, ...over });
  if (!("offer" in result)) throw new Error(`${title}: ${result.problems.join(" ")}`);
  return result.offer;
}

const OFFERS: Offer[] = [
  offer("volume", "Buy more, save more", { productIds: [P(1)] }),
  offer("bogo1", "Buy 1, get 1 free", { buyProductIds: [P(2)], getProductIds: [P(2)] }),
  offer("fbt", "Complete the outfit", { mainProductId: P(1), productIds: [P(3)] }),
  offer("free-gift", "Free tote bag over 2 items", { giftProductId: P(9) }),
  offer("mix-3", "Pick any 3 and save", { productIds: [P(1), P(2), P(3), P(4)] }),
  offer("checkbox", "Add a gift box", { hostProductIds: [P(1)], productId: P(5) }, false),
];

const STEPS = setupSteps({ enabledCount: 5, discountState: "ACTIVE", themeReadable: true, embed: "added", embedLink: "https://admin.shopify.com" });
const HOME = {
  fees: null,
  free: null,
  widget: "enabled" as const,
  discount: { state: "ACTIVE" as const, hasErrors: false },
  needAttention: 0,
  strays: 0,
  storeDiscounts: [],
  recent: [...OFFERS].reverse().map((item) => ({ id: item.id, title: item.title, type: TYPE_LABEL[item.type], icon: iconOf(item), enabled: item.enabled, warned: false })),
  totalOffers: OFFERS.length,
  activeOffers: OFFERS.filter((item) => item.enabled).length,
  steps: STEPS,
  progress: setupProgress(STEPS),
  themesReadable: true,
  embedLink: null,
};

const TEE: PickedProduct = { id: P(1), title: "Classic Cotton Crew Neck T-Shirt", image: PHOTO } as PickedProduct;
const editorInput = blankInput("quantity", { ...findTemplate("volume")!.input, id: "oquantitydemo", title: "Buy more, save more", productIds: [P(1)] });

/**
 * Sample orders and shopper counts for the Analytics page: 60 days, made up, with fees worked out by the app's own fee rules.
 * Nothing here belongs to a real store.
 */
const ANALYTICS_NOW = new Date("2026-12-22T09:00:00Z");
const DAY_MS = 86_400_000;
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function analyticsData() {
  const random = seeded(20261222);
  const live = OFFERS.filter((item) => item.enabled);
  const weight = [1, 0.8, 0.55, 0.45, 0.6];
  const worth = [[2400, 7200], [1800, 4000], [3000, 6000], [4500, 9000], [3600, 8000]]; // each offer's bundle value, in cents
  const day = (back: number) => new Date(ANALYTICS_NOW.getTime() - back * DAY_MS).toISOString().slice(0, 10);
  const traffic: { offerId: string; day: string; views: number; interacts: number; adds: number }[] = [];
  const events: { orderId: string; createdAt: string; bundleCents: number; orderCents: number; feeCents: number; creditedCents: number; byOffer: string; currency: string; rateToUsd: number }[] = [];
  let period: PeriodState = { salesCents: 0, feeCents: 0, orders: 0 };
  let orderNo = 5000;
  for (let back = 59; back >= 0; back--) {
    const growth = 0.75 + 0.5 * ((59 - back) / 59);
    live.forEach((item, i) => {
      const views = Math.round(70 * (weight[i] ?? 0.5) * growth * (0.75 + random() * 0.5));
      traffic.push({ offerId: item.id, day: day(back), views, interacts: Math.round(views * (0.26 + random() * 0.1)), adds: Math.round(views * (0.07 + random() * 0.05)) });
    });
    if (back === 29) period = { salesCents: 0, feeCents: 0, orders: 0 };
    const count = Math.round(growth * (2.4 + random() * 3));
    for (let n = 0; n < count; n++) {
      const pick = Math.min(live.length - 1, Math.floor(random() * live.length));
      const lines: Record<string, number> = {};
      const add = (index: number) => {
        const [low, high] = worth[index] ?? [2400, 6000];
        lines[live[index]!.id] = Math.round((low! + random() * (high! - low!)) / 10) * 10;
      };
      add(pick);
      if (random() < 0.25) add((pick + 1) % live.length);
      const bundleCents = Object.values(lines).reduce((sum, cents) => sum + cents, 0);
      const fee = feeForOrder(period, bundleCents);
      period = addOrder(period, bundleCents, fee);
      events.push({
        orderId: `gid://shopify/Order/${orderNo++}`,
        createdAt: new Date(ANALYTICS_NOW.getTime() - back * DAY_MS - Math.floor(random() * DAY_MS * 0.85)).toISOString(),
        bundleCents,
        orderCents: bundleCents + Math.round(random() * 6000),
        feeCents: fee.feeCents,
        creditedCents: 0,
        byOffer: JSON.stringify(lines),
        currency: "USD",
        rateToUsd: 1,
      });
    }
  }
  return { now: ANALYTICS_NOW.toISOString(), truncated: false, traffic, events, offers: live.map((item) => ({ id: item.id, title: item.title, type: item.type })), currency: "USD" };
}

/** Turns one route into a finished page: the app's wrapper, its stylesheet, Shopify's fonts and Polaris. `css` is added after the app's own. */
async function draw(name: string, url: string, Page: ComponentType, data: unknown, zoom = 1, css = "") {
  const routes = [
    {
      path: url,
      loader: () => data,
      Component: () => (
        <div className="bx">
          <ToastProvider>
            <div className="bx-view">
              <Page />
            </div>
          </ToastProvider>
        </div>
      ),
    },
  ];
  const handler = createStaticHandler(routes);
  const context = await handler.query(new Request(`http://app.local${url}`));
  if (context instanceof Response) throw new Error(`${name}: unexpected response ${context.status}`);
  const body = renderToString(<StaticRouterProvider router={createStaticRouter(handler.dataRoutes, context)} context={context} hydrate={false} />);
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title>
<link rel="stylesheet" href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="../../../../app/styles/ui.css">
<script src="https://cdn.shopify.com/shopifycloud/polaris.js"></script>
<style>html,body{margin:0;background:#f1f1f1;overflow:hidden}html{zoom:${zoom}}ui-save-bar{display:none!important}${css}</style>
<script>if(location.hash==="#card")document.documentElement.style.zoom="1"</script>
</head><body>${body}</body></html>`;
  writeFileSync(path.join(OUT, `${name}.html`), html);
  console.log(`wrote ${name}.html`);
}

mkdirSync(OUT, { recursive: true });
const fbtInput = blankInput("fbt", { ...findTemplate("fbt")!.input, id: "ofbtdemo", title: "Complete the outfit", mainProductId: P(1), productIds: [P(3)] });
const FBT_PRODUCTS = {
  [P(1)]: TEE,
  [P(3)]: { id: P(3), title: "Urban Oversized Drop-Shoulder T-Shirt", image: "https://cdn.shopify.com/s/files/1/1015/9108/9441/files/Golden-HourLakesidePortrait.png?v=1797849485&width=240" } as PickedProduct,
};

// The zoom only fits more of a long page into the picture; the page itself is untouched.
await draw("home", "/app", Home, HOME, 0.8);
await draw("offers", "/app/offers", Offers, { offers: OFFERS, warnings: {}, initialType: "all", currency: "USD" }, 0.92);
await draw("templates", "/app/templates", Templates, {}, 0.78);
await draw("editor", "/app/offers/oquantitydemo", Editor, { type: "quantity", state: { input: editorInput, products: { [P(1)]: TEE } }, isNew: false, currency: "USD" }, 0.82);
await draw("editor-fbt", "/app/offers/ofbtdemo", Editor, { type: "fbt", state: { input: fbtInput, products: FBT_PRODUCTS }, isNew: false, currency: "USD" }, 0.82);
// Listing images must not show pricing, so the Fees tile (what the app charged) is hidden in this picture; every other tile is the app's own.
const NO_FEES = '.bx-an-card[title^="What BundleBee charged"]{display:none}';
await draw("analytics", "/app/analytics", Analytics, analyticsData(), 0.76, NO_FEES);
// The same page, cropped to its lower half: the metrics card and the recent orders list are left out, the funnel and tables stay.
await draw("analytics-deals", "/app/analytics", Analytics, analyticsData(), 0.87, `${NO_FEES}.bx-card[style*="--i:0"],.bx-card[style*="--i:1"]{display:none}`);
// The Help page with both theme steps done. No support address is given, so no address appears in the picture.
await draw("help", "/app/guide", Help, { embed: embedPill("added"), block: blockPill("added"), embedLink: "https://admin.shopify.com", blockLink: "https://admin.shopify.com", supportEmail: "" }, 0.85);
