import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Hostinger (and any deploy form) lists the settings an app needs by reading
// `.env.example` from the repository. That only works when the file is actually
// committed, and when it names every setting the code reads.

const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), "utf8");

/** Every NAME= line, whether active or commented out (`# NAME=`). */
function listedNames(text: string): Set<string> {
  const names = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*#?\s*([A-Z][A-Z0-9_]*)=/.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

/** Only the NAME= lines that are not commented out. */
function activeNames(text: string): Set<string> {
  const names = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Z][A-Z0-9_]*)=/.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(root, dir))) {
    const rel = `${dir}/${entry}`;
    if (statSync(join(root, rel)).isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\./.test(entry)) out.push(rel);
  }
  return out;
}

/** Names the app reads that are set by Node or the test tools, not by the owner. */
const NOT_OWNER_SETTINGS = new Set(["NODE_ENV", "PREVIEW", "VITEST"]);

describe(".env.example", () => {
  const example = read(".env.example");

  it("is not hidden by .gitignore, so it reaches GitHub", () => {
    const lines = read(".gitignore").split(/\r?\n/).map((l) => l.trim());
    expect(lines).toContain("!.env.example");
    // the negation has to come after the broad `.env.*` rule to take effect
    expect(lines.indexOf("!.env.example")).toBeGreaterThan(lines.indexOf(".env.*"));
  });

  it("lists the Shopify settings as active lines, which a deploy form detects", () => {
    const active = activeNames(example);
    for (const name of ["SHOPIFY_API_KEY", "SHOPIFY_API_SECRET", "SHOPIFY_APP_URL", "SCOPES"]) {
      expect(active, `${name} should be an active line`).toContain(name);
    }
  });

  it("names every setting the app code reads", () => {
    const listed = listedNames(example);
    const used = new Set<string>();
    for (const file of sourceFiles("app")) {
      for (const match of read(file).matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) used.add(match[1]);
    }
    const missing = [...used].filter((name) => !NOT_OWNER_SETTINGS.has(name) && !listed.has(name));
    expect(missing).toEqual([]);
  });

  it("names the settings read through the legal-page and billing helpers", () => {
    const listed = listedNames(example);
    for (const name of ["LEGAL_COMPANY", "LEGAL_LAW", "SUPPORT_EMAIL", "SHOP_CUSTOM_DOMAIN", "DATABASE_URL", "SHOPIFY_PARTNER_ORG_ID", "SHOPIFY_PARTNER_API_ACCESS_TOKEN", "SHOPIFY_APP_GID", "DEV_STORES_FREE"]) {
      expect(listed, `${name} should be listed`).toContain(name);
    }
  });

  it("does not list settings the code no longer reads", () => {
    const listed = listedNames(example);
    expect(listed).not.toContain("SHOPIFY_APP_HANDLE");
    expect(listed).not.toContain("BILLING_TEST");
    expect(listed).not.toContain("APP_STORE_REVIEW_URL");
  });
});

// The Hostinger branch also reads settings in server.js (the database and the keep-warm timer).
describe(".env.example on the Hostinger branch", () => {
  const example = read(".env.example");

  it("lists the database and keep-warm settings as active lines", () => {
    const active = activeNames(example);
    for (const name of ["DATABASE_URL", "KEEP_WARM"]) {
      expect(active, `${name} should be an active line`).toContain(name);
    }
  });

  it("names every setting server.js reads", () => {
    const listed = listedNames(example);
    const used = new Set<string>();
    for (const match of read("server.js").matchAll(/(?:process\.env|\benv)\.([A-Z][A-Z0-9_]*)/g)) used.add(match[1]);
    for (const name of ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"]) used.add(name);
    const missing = [...used].filter((name) => !["NODE_ENV", "PORT", "VITEST"].includes(name) && !listed.has(name));
    expect(missing).toEqual([]);
  });

  it("leaves the database address blank so an unset database is not mistaken for a real one", () => {
    expect(/^DATABASE_URL=\s*$/m.test(example)).toBe(true);
    expect(/^KEEP_WARM=\s*$/m.test(example)).toBe(true);
  });
});
