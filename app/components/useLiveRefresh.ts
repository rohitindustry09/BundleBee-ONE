import { useEffect } from "react";
import { useRevalidator } from "react-router";

/**
 * Re-reads the page's data every `ms` while the tab is visible, and the moment the merchant comes
 * back to it (for example from the theme editor), so what it shows is always current.
 */
export function useLiveRefresh(ms: number) {
  const revalidator = useRevalidator();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") revalidator.revalidate();
    };
    const timer = window.setInterval(refresh, ms);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
    // Only revalidate is used, and its identity changes between idle and loading: do not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms]);
  return revalidator;
}
