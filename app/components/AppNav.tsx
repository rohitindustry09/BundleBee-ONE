/**
 * The app's menu in the Shopify admin's sidebar.
 *
 * The app's name in that sidebar opens the app's "home" page. Unless the menu names one, Shopify's home is the
 * app's root, "/", which is the public page, and it moves an already-open app there without loading a new
 * page. The first link below names /app (Hive) as home. Shopify hides a home link from the menu, so Hive is
 * listed a second time to keep it in the menu.
 */
/** Shopify documents `rel="home"` on the menu's links, but the installed type definitions do not list `rel` yet. */
const HOME_LINK: { rel: string } = { rel: "home" };

export function AppNav() {
  return (
    <s-app-nav>
      <s-link href="/app" {...HOME_LINK}>
        Hive
      </s-link>
      <s-link href="/app">Hive</s-link>
      <s-link href="/app/offers">Offers</s-link>
      <s-link href="/app/templates">Honeycomb</s-link>
      <s-link href="/app/analytics">Analytics</s-link>
      <s-link href="/app/plans">Plan &amp; results</s-link>
      <s-link href="/app/guide">Help</s-link>
    </s-app-nav>
  );
}
