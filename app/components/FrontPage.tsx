import styles from "./FrontPage.module.css";

/**
 * The public page of the app: what it does and where to open it. Shopify does not allow an app to
 * ask for the store's address, so there is no sign-in form: the app is opened from Apps in the
 * Shopify admin, which is where Shopify sends a store when it installs the app.
 */
export function FrontPage() {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true" />
          <h1 className={styles.heading}>BundleBee</h1>
        </div>
        <p className={styles.lead}>
          Sell more per order with bundle offers on your product pages: quantity breaks, mix and match, free gifts and
          more, with the discount applied at checkout.
        </p>
        <p className={styles.hint}>To open BundleBee, go to Apps in your Shopify admin and choose BundleBee.</p>
        <ul className={styles.list}>
          <li>
            <strong>Seven kinds of offer</strong>
            Quantity breaks, fixed bundles, buy X get Y, mix and match, frequently bought together, free gifts and add-ons.
          </li>
          <li>
            <strong>Pay only when bundles sell</strong>
            Free to install, and the first 10 bundle orders each month are free. You never pay more than $49 a month.
          </li>
          <li>
            <strong>Your data stays yours</strong>
            Offers live in your own store. BundleBee keeps order totals for billing and anonymous daily counts, never customer details.
          </li>
        </ul>
        <nav className={styles.legal} aria-label="Legal pages">
          <a href="/privacy">Privacy policy</a>
          <a href="/terms">Terms of use</a>
        </nav>
      </div>
    </main>
  );
}
