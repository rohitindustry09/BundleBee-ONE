import { useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useLocation, useNavigation, useRouteError } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { ToastProvider } from "../components/ui/controls";
import { skeletonFor } from "../components/ui/skeletons";
import { PLANS_ENABLED } from "../lib/plans";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

/** Shows the page, or while the next one is on its way a loading screen shaped like it. */
function AppFrame() {
  const navigation = useNavigation();
  const location = useLocation();
  const shopify = useAppBridge();
  const target = navigation.state === "loading" ? navigation.location?.pathname : undefined;
  const moving = target !== undefined && target !== location.pathname;

  // A quick move shows nothing extra but Shopify's thin loading bar; only a slow page gets a loading screen.
  const [slow, setSlow] = useState(false);
  // The page that arrives after a loading screen appears at once: it should not play its entrance on top of the one already shown.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    if (!moving) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSlow(true);
      setArrived(true);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [moving]);
  useEffect(() => {
    if (!arrived || moving) return;
    const timer = window.setTimeout(() => setArrived(false), 900);
    return () => window.clearTimeout(timer);
  }, [arrived, moving]);

  // Shopify's own thin loading bar at the top, alongside.
  useEffect(() => {
    shopify.loading(moving);
    return () => shopify.loading(false);
  }, [moving, shopify]);

  return (
    <div className="bx">
      <ToastProvider>
        <div className="bx-view" data-instant={arrived || undefined}>
          {slow && moving && target ? skeletonFor(target) : <Outlet />}
        </div>
      </ToastProvider>
    </div>
  );
}

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app">Hive</s-link>
        <s-link href="/app/offers">Offers</s-link>
        <s-link href="/app/templates">Honeycomb</s-link>
        {PLANS_ENABLED && <s-link href="/app/plans">Plans</s-link>}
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
