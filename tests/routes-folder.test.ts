// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * React Router turns every file in app/routes into a page and bundles it. A test file there pulls vitest into the
 * production build, which installs without dev packages, so the build fails (it did, on Hostinger). Tests go in tests/.
 */
describe("the routes folder", () => {
  it("holds no test files", () => {
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) found.push(path);
      }
    };
    walk(join(process.cwd(), "app", "routes"));
    expect(found).toEqual([]);
  });
});
