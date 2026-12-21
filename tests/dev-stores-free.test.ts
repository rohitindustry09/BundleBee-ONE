import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("development stores are free by default: the plans and billing log can be tried end to end on any partner test store", () => {
  const source = readFileSync(`${__dirname}/../app/services/billing-status.server.ts`, "utf8");
  expect(source).toMatch(/export const DEV_STORES_FREE = true;/);
});
