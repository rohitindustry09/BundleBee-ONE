import { summarizeOrders } from "../lib/analytics";
import type { Analytics, OrderRow } from "../lib/analytics";
import type { Offer } from "../lib/offers";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

/** Orders are read newest first, a page at a time, up to this many in all (the numbers say so). */
export const MAX_ORDERS = 200;
const PAGE = 25;

interface MoneySet {
  shopMoney: { amount: string; currencyCode?: string };
}

interface OrderNode {
  id: string;
  currentTotalPriceSet: MoneySet;
  lineItems: {
    nodes: {
      discountAllocations: {
        allocatedAmountSet: MoneySet;
        discountApplication: { title?: string | null };
      }[];
    }[];
  };
}

interface OrdersPage {
  orders: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: OrderNode[] };
}

/** One order's discounts, added up by the name Shopify shows for them. */
export function rowOf(node: OrderNode): OrderRow {
  const byTitle = new Map<string, number>();
  for (const item of node.lineItems.nodes) {
    for (const allocation of item.discountAllocations) {
      const title = allocation.discountApplication.title;
      if (!title) continue;
      byTitle.set(title, (byTitle.get(title) ?? 0) + Number(allocation.allocatedAmountSet.shopMoney.amount));
    }
  }
  return {
    id: node.id,
    total: Number(node.currentTotalPriceSet.shopMoney.amount),
    discounts: [...byTitle].map(([title, amount]) => ({ title, amount: Math.round(amount * 100) / 100 })),
  };
}

export interface AnalyticsResult {
  analytics: Analytics;
  /** True when there were more orders than were read, so the numbers are for the newest ones only. */
  sampled: boolean;
  days: number;
  /** The store's currency code (from its orders), or null when there were no orders to tell. */
  currency: string | null;
}

/**
 * The Dashboard's numbers, worked out live from the store's recent orders: nothing is stored, so
 * there is nothing to keep in step. Null when orders cannot be read (the permission has not been
 * approved yet), so the page can say so instead of showing zeros.
 */
export async function getAnalytics(admin: AdminGraphql, offers: readonly Offer[], days = 30): Promise<AnalyticsResult | null> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const rows: OrderRow[] = [];
  let currency: string | null = null;
  let after: string | null = null;
  let more = false;

  try {
    while (rows.length < MAX_ORDERS) {
      const page: OrdersPage = await gql<OrdersPage>(
        admin,
        `#graphql
        query BundleBeeOrders($query: String!, $after: String) {
          orders(first: ${PAGE}, after: $after, query: $query, sortKey: CREATED_AT, reverse: true) {
            pageInfo { hasNextPage endCursor }
            nodes {
              id
              currentTotalPriceSet { shopMoney { amount currencyCode } }
              lineItems(first: 15) {
                nodes {
                  discountAllocations {
                    allocatedAmountSet { shopMoney { amount } }
                    discountApplication {
                      ... on AutomaticDiscountApplication { title }
                    }
                  }
                }
              }
            }
          }
        }`,
        { query: `created_at:>=${since}`, after },
      );
      currency ??= page.orders.nodes[0]?.currentTotalPriceSet.shopMoney.currencyCode ?? null;
      rows.push(...page.orders.nodes.map(rowOf));
      more = page.orders.pageInfo.hasNextPage;
      if (!more) break;
      after = page.orders.pageInfo.endCursor;
    }
  } catch (error) {
    // Shown to the shopper-facing page as "approve order access"; the real reason goes to the server log.
    // eslint-disable-next-line no-undef
    console.error("BundleBee: could not read orders:", error instanceof Error ? error.message : error);
    return null;
  }

  const used = rows.slice(0, MAX_ORDERS);
  return { analytics: summarizeOrders(used, offers), sampled: more || rows.length > MAX_ORDERS, days, currency };
}
