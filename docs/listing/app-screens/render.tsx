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
import { blankInput, checkInput } from "../../../app/lib/offer-form";
import type { OfferInput, PickedProduct } from "../../../app/lib/offer-form";
import { iconOf } from "../../../app/lib/offer-icons";
import { findTemplate, TYPE_LABEL } from "../../../app/lib/offer-templates";
import type { Offer } from "../../../app/lib/offers";
import { setupProgress, setupSteps } from "../../../app/lib/setup-steps";
import Editor from "../../../app/routes/app.offers.$id";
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

/** Turns one route into a finished page: the app's wrapper, its stylesheet, Shopify's fonts and Polaris. */
async function draw(name: string, url: string, Page: ComponentType, data: unknown, zoom = 1) {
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
<style>html,body{margin:0;background:#f1f1f1;overflow:hidden}html{zoom:${zoom}}ui-save-bar{display:none!important}</style>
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
