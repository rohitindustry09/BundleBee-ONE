import { productIdsOf } from "../lib/offer-products";
import type { ProductInfo } from "../lib/offer-products";
import { cleanOffers } from "../lib/offers";
import type { OffersConfig } from "../lib/offers";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

/** Where the offers are kept for the store front's theme block (readable as app.metafields.bundlebee.offers). */
const NAMESPACE = "bundlebee";
const OFFERS_KEY = "offers";
/** The id of the one discount BundleBee makes in the store, so the next save updates it. */
const DISCOUNT_KEY = "discount_id";
/** What the theme block needs about the products in the offers (names, pictures, a variant to add). */
const PRODUCTS_KEY = "products";
/** The discount's own copy of the offers, in the app's reserved namespace: this is what the Function reads. */
const FUNCTION_NAMESPACE = "$app";
const FUNCTION_HANDLE = "bundle-discount";
const DISCOUNT_TITLE = "BundleBee offers";

interface Installation {
  id: string;
  offers: { value: string } | null;
  discount: { value: string } | null;
}

async function readInstallation(admin: AdminGraphql): Promise<Installation> {
  const data = await gql<{ currentAppInstallation: Installation }>(
    admin,
    `#graphql
    query BundleBeeOffers($namespace: String!) {
      currentAppInstallation {
        id
        offers: metafield(namespace: $namespace, key: "offers") { value }
        discount: metafield(namespace: $namespace, key: "discount_id") { value }
      }
    }`,
    { namespace: NAMESPACE },
  );
  return data.currentAppInstallation;
}

/** The id of BundleBee's one discount in this store, or null before the first save. */
export async function getDiscountId(admin: AdminGraphql): Promise<string | null> {
  const installation = await readInstallation(admin);
  return installation.discount?.value ?? null;
}

/** The saved offers; an empty set when nothing is saved or what is saved is damaged. */
export async function getOffers(admin: AdminGraphql): Promise<OffersConfig> {
  const installation = await readInstallation(admin);
  return cleanOffers(installation.offers?.value ?? null);
}

const SET_METAFIELDS = `#graphql
  mutation BundleBeeSetMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id }
      userErrors { field message }
    }
  }`;

async function createDiscount(admin: AdminGraphql, json: string): Promise<string> {
  const data = await gql<{
    discountAutomaticAppCreate: { automaticAppDiscount: { discountId: string } | null };
  }>(
    admin,
    `#graphql
    mutation BundleBeeCreateDiscount($discount: DiscountAutomaticAppInput!) {
      discountAutomaticAppCreate(automaticAppDiscount: $discount) {
        automaticAppDiscount { discountId }
        userErrors { field message }
      }
    }`,
    {
      discount: {
        title: DISCOUNT_TITLE,
        functionHandle: FUNCTION_HANDLE,
        discountClasses: ["PRODUCT"],
        startsAt: new Date().toISOString(),
        combinesWith: { productDiscounts: true, orderDiscounts: true, shippingDiscounts: true },
        metafields: [{ namespace: FUNCTION_NAMESPACE, key: OFFERS_KEY, type: "json", value: json }],
      },
    },
    "discountAutomaticAppCreate",
  );
  const id = data.discountAutomaticAppCreate.automaticAppDiscount?.discountId;
  if (!id) throw new Error("Shopify did not create the discount.");
  return id;
}

interface ProductNode {
  id: string;
  title: string;
  handle: string;
  featuredMedia: { preview: { image: { url: string } | null } | null } | null;
  variants: { nodes: { id: string; availableForSale: boolean; price: string }[] };
}

/** Names, pictures, a price and a variant for the products the offers name, ready for the theme block. */
export async function fetchProductInfo(admin: AdminGraphql, ids: string[]): Promise<Record<string, ProductInfo>> {
  if (ids.length === 0) return {};
  const data = await gql<{ nodes: (ProductNode | null)[] }>(
    admin,
    `#graphql
    query BundleBeeProducts($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on Product {
          id
          title
          handle
          featuredMedia { preview { image { url(transform: { maxWidth: 160, maxHeight: 160 }) } } }
          variants(first: 20) { nodes { id availableForSale price } }
        }
      }
    }`,
    { ids },
  );
  const found: Record<string, ProductInfo> = {};
  for (const node of data.nodes) {
    if (!node?.id) continue;
    const buyable = node.variants.nodes.find((variant) => variant.availableForSale);
    const variant = buyable ?? node.variants.nodes[0];
    found[node.id] = {
      id: node.id,
      title: node.title,
      handle: node.handle,
      image: node.featuredMedia?.preview?.image?.url ?? "",
      variantId: variant ? (variant.id.split("/").pop() ?? "") : "",
      priceCents: variant ? Math.round(Number(variant.price) * 100) : 0,
      available: Boolean(buyable),
    };
  }
  return found;
}

/**
 * Saves the offers in both places they are needed: for the theme block, and on the discount that
 * the Function reads. The discount is made the first time and kept after that. Returns the offers
 * as saved (anything unusable is dropped).
 */
export async function saveOffers(admin: AdminGraphql, input: unknown): Promise<OffersConfig> {
  const config = cleanOffers(input);
  const json = JSON.stringify(config);
  const installation = await readInstallation(admin);

  let discountId = installation.discount?.value ?? null;
  if (discountId) {
    try {
      await gql(
        admin,
        SET_METAFIELDS,
        { metafields: [{ ownerId: discountId, namespace: FUNCTION_NAMESPACE, key: OFFERS_KEY, type: "json", value: json }] },
        "metafieldsSet",
      );
    } catch {
      // The discount was deleted in the store's admin: make it again.
      discountId = null;
    }
  }
  if (!discountId) discountId = await createDiscount(admin, json);

  const products = JSON.stringify(await fetchProductInfo(admin, productIdsOf(config.offers)));
  await gql(
    admin,
    SET_METAFIELDS,
    {
      metafields: [
        { ownerId: installation.id, namespace: NAMESPACE, key: OFFERS_KEY, type: "json", value: json },
        { ownerId: installation.id, namespace: NAMESPACE, key: PRODUCTS_KEY, type: "json", value: products },
        { ownerId: installation.id, namespace: NAMESPACE, key: DISCOUNT_KEY, type: "single_line_text_field", value: discountId },
      ],
    },
    "metafieldsSet",
  );
  return config;
}
