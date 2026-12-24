/**
 * True when this page is shown inside another page's frame. The Shopify admin shows the app in one, so a
 * visitor in a frame is a merchant inside the admin, never a member of the public.
 */
export function isFramed(win: Pick<Window, "self" | "top">): boolean {
  try {
    return win.self !== win.top;
  } catch {
    // A browser that will not say what is above the page is guarding a different page above it: that is a frame.
    return true;
  }
}
