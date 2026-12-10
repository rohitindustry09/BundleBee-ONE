import { beforeEach, describe, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  billing: null as null | { status: string; offersPaused: boolean },
  usage: null as null | { orders: number },
  paused: [] as boolean[],
  upserts: [] as unknown[],
  fail: false,
}));

vi.mock("../db.server", () => ({
  default: {
    billingShop: {
      findUnique: async () => state.billing,
      upsert: async (args: unknown) => {
        state.upserts.push(args);
        return {};
      },
    },
    billingUsage: { findUnique: async () => state.usage },
  },
}));
vi.mock("./offers.server", () => ({
  setOffersPaused: async (_admin: unknown, paused: boolean) => {
    if (state.fail) throw new Error("shopify down");
    state.paused.push(paused);
  },
}));

import { reconcilePause } from "./offers-pause.server";

const admin = {} as never;
const NOW = new Date("2026-12-10T10:00:00Z");

beforeEach(() => {
  state.billing = { status: "pending", offersPaused: false };
  state.usage = { orders: 0 };
  state.paused = [];
  state.upserts = [];
  state.fail = false;
});

describe("reconcilePause", () => {
  test("does nothing, and asks Shopify nothing, while free orders remain", async () => {
    state.usage = { orders: 9 };
    expect(await reconcilePause(admin, "s", NOW)).toBe(false);
    expect(state.paused).toEqual([]);
  });

  test("pauses the offers when the tenth free order is used", async () => {
    state.usage = { orders: 10 };
    expect(await reconcilePause(admin, "s", NOW)).toBe(true);
    expect(state.paused).toEqual([true]);
    expect(state.upserts).toHaveLength(1);
  });

  test("does not pause again when already paused", async () => {
    state.billing = { status: "pending", offersPaused: true };
    state.usage = { orders: 11 };
    await reconcilePause(admin, "s", NOW);
    expect(state.paused).toEqual([]);
  });

  test("resumes the offers once the plan is approved", async () => {
    state.billing = { status: "active", offersPaused: true };
    state.usage = { orders: 10 };
    expect(await reconcilePause(admin, "s", NOW)).toBe(false);
    expect(state.paused).toEqual([false]);
  });

  test("resumes in a new month, when nothing is used yet", async () => {
    state.billing = { status: "pending", offersPaused: true };
    state.usage = null;
    expect(await reconcilePause(admin, "s", NOW)).toBe(false);
    expect(state.paused).toEqual([false]);
  });

  test("keeps the old state when Shopify fails, so the next run tries again", async () => {
    state.usage = { orders: 10 };
    state.fail = true;
    await expect(reconcilePause(admin, "s", NOW)).rejects.toThrow("shopify down");
    expect(state.upserts).toEqual([]);
  });
});
