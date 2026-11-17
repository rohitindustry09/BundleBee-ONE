import { describe, expect, test } from "vitest";
import { cleanOffers } from "../lib/offers";
import { PLANS_ENABLED } from "../lib/plans";
import type { AdminGraphql } from "./admin.server";
import { getPlan, planProblem } from "./store-status.server";

/** A store that fails the test if anything asks it about billing. */
const untouchable: AdminGraphql = {
  graphql: async () => {
    throw new Error("Billing must not be asked about while plans are off.");
  },
};

const offer = (id: string) => ({
  id,
  type: "quantity",
  title: id,
  productIds: ["gid://shopify/Product/1"],
  tiers: [{ quantity: 2, kind: "percent", value: 10 }],
});

describe("while plans are switched off", () => {
  test("they are off in this version, so testing is never limited", () => {
    expect(PLANS_ENABLED).toBe(false);
  });

  test("no plan is looked up, and nothing is blocked however many offers are on", async () => {
    const many = cleanOffers({ offers: Array.from({ length: 12 }, (_, i) => offer(`o${i}`)) }).offers;
    expect(await getPlan(untouchable)).toBeNull();
    expect(await planProblem(untouchable, [], many)).toBeNull();
  });
});
