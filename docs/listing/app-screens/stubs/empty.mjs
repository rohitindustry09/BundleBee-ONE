// Stands in for a server-only module (database, Shopify session, API calls) when the pages are drawn for the listing.
export default {};
export const boundary = { error: () => null, headers: () => ({}) };
