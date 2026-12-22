import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { devStoresFree } from "../app/lib/dev-stores-free";

test("development stores are free by default: the plans and billing log can be tried end to end on any partner test store", () => {
  expect(devStoresFree({})).toBe(true);
});

test("the billing service takes the switch from the DEV_STORES_FREE setting", () => {
  const source = readFileSync(`${__dirname}/../app/services/billing-status.server.ts`, "utf8");
  expect(source).toMatch(/export const DEV_STORES_FREE = devStoresFree\(\);/);
});

test("turning the setting off lets a development store follow its plan", () => {
  expect(devStoresFree({ DEV_STORES_FREE: "false" })).toBe(false);
});
