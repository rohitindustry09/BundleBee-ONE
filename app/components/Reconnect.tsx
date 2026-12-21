import { useEffect, useState } from "react";
import { browserStorage, recallStore, reopenPath } from "../lib/last-store";
import styles from "./FrontPage.module.css";

/**
 * Shown instead of the public page when the app is opened inside the Shopify admin without its store
 * in the address. It carries the merchant straight back in when this browser remembers the store,
 * and otherwise says what to do. The public page never appears inside the admin.
 */
export function Reconnect() {
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const store = recallStore(browserStorage(() => window.localStorage));
    if (store) {
      window.location.replace(reopenPath(store));
      return;
    }
    setStuck(true);
  }, []);

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true" />
          <h1 className={styles.heading}>BundleBee</h1>
        </div>
        {stuck ? (
          <>
            <p className={styles.lead}>BundleBee needs to reconnect to your store.</p>
            <p className={styles.hint}>Go to Apps in your Shopify admin and choose BundleBee again.</p>
          </>
        ) : (
          <p className={styles.lead} role="status">
            Opening BundleBee…
          </p>
        )}
      </div>
    </main>
  );
}
