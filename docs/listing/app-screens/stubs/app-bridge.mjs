// Stands in for Shopify's App Bridge: every call does nothing, which is all a still picture needs.
const quiet = new Proxy(() => undefined, { get: () => quiet, apply: () => undefined });
export const useAppBridge = () => quiet;
