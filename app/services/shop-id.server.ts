import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

/** The store's global id (gid://shopify/Shop/…), which Shopify's Partner API and App Events API ask for instead of the domain. */
export async function shopGid(admin: AdminGraphql): Promise<string> {
  const data = await gql<{ shop: { id: string } }>(admin, `#graphql\n    query BundleBeeShopId { shop { id } }`);
  return data.shop.id;
}
