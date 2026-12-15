import type { LoaderFunctionArgs } from "react-router";
import db from "../db.server";
import { overviewStats, RANGES } from "../lib/overview";
import type { Overview, OverviewRange } from "../lib/overview";
import { logAndUse } from "../lib/fallback";
import { authenticate } from "../shopify.server";

/** The Home page's Overview numbers for every range at once, so switching ranges needs no new request. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const events = await db.billingEvent
    .findMany({
      where: { shop: session.shop },
      select: { createdAt: true, bundleCents: true, orderCents: true },
      orderBy: { createdAt: "desc" },
      take: 5000,
    })
    .catch(logAndUse(`Could not read the orders for ${session.shop}`, []));
  const now = new Date();
  const stats = Object.fromEntries(RANGES.map((range) => [range.id, overviewStats(events, range.id, now)])) as Record<OverviewRange, Overview>;
  return { stats };
};
