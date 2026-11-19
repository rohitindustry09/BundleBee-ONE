import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { ToastProvider } from "../components/ui/controls";
import { PLANS_ENABLED } from "../lib/plans";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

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
      <div className="bx">
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </div>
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
