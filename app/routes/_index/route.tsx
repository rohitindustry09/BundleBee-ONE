import type { ClientLoaderFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect, useLoaderData } from "react-router";

import { FrontPage } from "../../components/FrontPage";
import { Reconnect } from "../../components/Reconnect";
import { isFramed } from "../../lib/frame";

interface HomeData {
  framed: boolean;
}

/** Answers a page load (the address typed or opened in a window, or the app opened in a frame). */
export const loader = async ({ request }: LoaderFunctionArgs): Promise<HomeData> => {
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

/**
 * Answers a move to this page inside a page that is already open, which sends no page load and so no header
 * for the check above. The Shopify admin makes exactly this move when the app's name in its sidebar is
 * clicked while the app is open. Inside the admin the visitor is a merchant: with the app running, carry
 * them to Hive; without it, never show the public page.
 */
export const clientLoader = async ({ serverLoader }: ClientLoaderFunctionArgs): Promise<HomeData> => {
  if (!isFramed(window)) return serverLoader<typeof loader>();
  if ("shopify" in window) throw redirect("/app");
  return { framed: true };
};

export default function Index() {
  const { framed } = useLoaderData<HomeData>();
  return framed ? <Reconnect /> : <FrontPage />;
}
