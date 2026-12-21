import { useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useLocation, useNavigation, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { ToastProvider } from "../components/ui/controls";
import { browserStorage, rememberStore } from "../lib/last-store";
import { skeletonFor } from "../components/ui/skeletons";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "", shop: session.shop };
};

/** Shows the page, or while the next one is on its way a loading screen shaped like it. */
function AppFrame() {
  const navigation = useNavigation();
  const location = useLocation();
  const shopify = useAppBridge();
  const target = navigation.state === "loading" ? navigation.location?.pathname : undefined;
  const moving = target !== undefined && target !== location.pathname;

  // A quick move shows nothing extra but Shopify's thin loading bar. A slower one fades the old page out,
  // then builds the loading screen block by block, and the page that arrives fades in.
  const [leaving, setLeaving] = useState(false);
  const [slow, setSlow] = useState(false);
  const [arriving, setArriving] = useState(false);
  useEffect(() => {
    if (!moving) {
      if (leaving) {
        setArriving(true);
        const done = window.setTimeout(() => setArriving(false), 320);
        setLeaving(false);
        setSlow(false);
        return () => window.clearTimeout(done);
      }
      return;
    }
    const fade = window.setTimeout(() => setLeaving(true), 120);
    const show = window.setTimeout(() => {
      setSlow(true);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }, 300);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(show);
    };
    // `leaving` is read only when the move ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving]);
  // Shopify's own thin loading bar at the top, alongside.
  useEffect(() => {
    shopify.loading(moving);
    return () => shopify.loading(false);
  }, [moving, shopify]);

  return (
    <div className="bx">
      <ToastProvider>
        <div className="bx-view" data-leaving={(leaving && !slow) || undefined} data-arrive={arriving || undefined}>
          {slow && moving && target ? skeletonFor(target) : <Outlet />}
        </div>
      </ToastProvider>
    </div>
  );
}

export default function App() {
  const { apiKey, shop } = useLoaderData<typeof loader>();

  // Remember the store so the app can find its way back in if it is ever opened without it in the address.
  useEffect(() => {
    rememberStore(browserStorage(() => window.localStorage), shop, new URLSearchParams(window.location.search).get("host"));
  }, [shop]);

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Hive</s-link>
        <s-link href="/app/offers">Offers</s-link>
        <s-link href="/app/templates">Honeycomb</s-link>
        <s-link href="/app/analytics">Analytics</s-link>
        <s-link href="/app/plans">Plan &amp; results</s-link>
        <s-link href="/app/guide">Help</s-link>
      </s-app-nav>
      <AppFrame />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
