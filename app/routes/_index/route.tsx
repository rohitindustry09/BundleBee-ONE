import type { LoaderFunctionArgs } from "react-router";
import { redirect, useLoaderData } from "react-router";

import { FrontPage } from "../../components/FrontPage";
import { Reconnect } from "../../components/Reconnect";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  // Shopify opens the app at this address with the shop named: carry on into the app.
  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  // A browser says when a page is being loaded inside a frame. The Shopify admin shows the app in one, so
  // a visitor in a frame is a merchant inside the admin and never gets the public page.
  const destination = request.headers.get("sec-fetch-dest");
  return { framed: destination === "iframe" || destination === "frame" };
};

export default function Index() {
  const { framed } = useLoaderData<typeof loader>();
  return framed ? <Reconnect /> : <FrontPage />;
}
