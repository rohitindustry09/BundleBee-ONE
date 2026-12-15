// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { databaseUrlFromEnv, findSchema, prepareDatabase } from "../server.js";

describe("database settings for Hostinger", () => {
  it("builds a MySQL address from the DB_ settings", () => {
    expect(databaseUrlFromEnv({ DB_HOST: "localhost", DB_NAME: "u1_app", DB_USER: "u1_app", DB_PASSWORD: "pw" })).toBe("mysql://u1_app:pw@localhost:3306/u1_app");
  });

  it("escapes characters in the password that would break the address", () => {
    const url = databaseUrlFromEnv({ DB_HOST: "localhost", DB_PORT: "3307", DB_NAME: "db", DB_USER: "user", DB_PASSWORD: "p@ss/w:rd#1?" });
    expect(url).toBe("mysql://user:p%40ss%2Fw%3Ard%231%3F@localhost:3307/db");
    expect(new URL(url as string).password).toBe("p%40ss%2Fw%3Ard%231%3F");
  });

  it("keeps a DATABASE_URL that is already set", () => {
    expect(databaseUrlFromEnv({ DATABASE_URL: "mysql://a:b@c/d", DB_HOST: "x", DB_NAME: "y", DB_USER: "z", DB_PASSWORD: "w" })).toBe("mysql://a:b@c/d");
  });

  it("returns null when something is missing", () => {
    expect(databaseUrlFromEnv({ DB_HOST: "localhost", DB_NAME: "db", DB_USER: "u" })).toBeNull();
    expect(databaseUrlFromEnv({ DB_HOST: "localhost", DB_NAME: "db", DB_USER: "u", DB_PASSWORD: "" })).toBeNull();
    expect(databaseUrlFromEnv({})).toBeNull();
  });
});

describe("finding the schema in what Hostinger publishes", () => {
  it("uses prisma/mysql when the repository layout is there, otherwise the copy inside build/", () => {
    const only = (path: string) => (file: unknown) => String(file).replace(/\\/g, "/").endsWith(path);
    expect(findSchema("/app", only("prisma/mysql/schema.prisma"))?.replace(/\\/g, "/")).toBe("/app/prisma/mysql/schema.prisma");
    expect(findSchema("/app", only("build/prisma-mysql/schema.prisma"))?.replace(/\\/g, "/")).toBe("/app/build/prisma-mysql/schema.prisma");
    expect(findSchema("/app", () => false)).toBeNull();
  });
});

describe("preparing the database at start-up", () => {
  const env = () => ({ DB_HOST: "localhost", DB_NAME: "db", DB_USER: "u", DB_PASSWORD: "p" }) as NodeJS.ProcessEnv;
  const here = process.cwd();
  let dir = "";
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "bundlebee-boot-")); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  /** Where the tests keep the set-up marker and a stand-in for the generated Prisma client, so no real file is touched. */
  const places = () => ({ markerFile: join(dir, "db-ready"), clientFile: join(dir, "client.js") });
  const countingRun = (calls: string[][]) => ((_cmd: string, args: string[]) => { calls.push(args.slice(1)); }) as never;

  it("generates the client and applies migrations, in that order, for the MySQL schema", () => {
    const calls: string[][] = [];
    const e = env();
    prepareDatabase({ env: e, root: here, ...places(), run: countingRun(calls) });
    expect(calls.map((c) => c.slice(0, c[0] === "migrate" ? 2 : 1).join(" "))).toEqual(["generate", "migrate deploy"]);
    expect(calls.every((c) => c.some((a) => a.replace(/\\/g, "/").endsWith("prisma/mysql/schema.prisma")))).toBe(true);
    expect(e.DATABASE_URL).toBe("mysql://u:p@localhost:3306/db");
  });

  it("skips the two steps when told to", () => {
    const calls: unknown[] = [];
    prepareDatabase({ env: { ...env(), SKIP_DB_SETUP: "1" } as NodeJS.ProcessEnv, root: here, ...places(), run: (() => { calls.push(1); }) as never });
    expect(calls).toEqual([]);
  });

  it("refuses to start without any database settings", () => {
    expect(() => prepareDatabase({ env: {} as NodeJS.ProcessEnv, root: here, ...places(), run: (() => undefined) as never })).toThrow(/No database settings/);
  });

  it("says which files were published when the schema is missing", () => {
    expect(() => prepareDatabase({ env: env(), root: "/pub", ...places(), exists: () => false, list: () => ["server.js", "build"] as never, run: (() => undefined) as never })).toThrow(/not published with the app. Files next to server.js: server.js, build/);
  });

  it("lets a failed step stop the start", () => {
    expect(() => prepareDatabase({ env: env(), root: here, ...places(), run: (() => { throw new Error("migration failed"); }) as never })).toThrow("migration failed");
  });

  describe("restarts of a version that is already set up (Hostinger stops an idle app after 5 minutes)", () => {
    const withClient = () => { writeFileSync(join(dir, "client.js"), "// generated client"); };

    it("runs the two steps on the first start and skips them on the next one", () => {
      withClient();
      const calls: string[][] = [];
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      expect(calls).toHaveLength(2);
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      expect(calls).toHaveLength(2);
    });

    it("still sets DATABASE_URL when it skips, because the app needs it", () => {
      withClient();
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun([]) });
      const second = env();
      prepareDatabase({ env: second, root: here, ...places(), run: countingRun([]) });
      expect(second.DATABASE_URL).toBe("mysql://u:p@localhost:3306/db");
    });

    it("runs them again when a migration was added", () => {
      withClient();
      const calls: string[][] = [];
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      prepareDatabase({ env: env(), root: here, ...places(), list: ((d: string) => (String(d).endsWith("migrations") ? ["20261212000000_mysql_init", "20270101000000_new", "migration_lock.toml"] : [])) as never, run: countingRun(calls) });
      expect(calls).toHaveLength(4);
    });

    it("runs them again when the generated Prisma client is missing", () => {
      const calls: string[][] = [];
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      expect(calls).toHaveLength(4);
    });

    it("runs them again when FORCE_DB_SETUP=1, for example after the database was restored from a backup", () => {
      withClient();
      const calls: string[][] = [];
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      prepareDatabase({ env: { ...env(), FORCE_DB_SETUP: "1" } as NodeJS.ProcessEnv, root: here, ...places(), run: countingRun(calls) });
      expect(calls).toHaveLength(4);
    });

    it("does not remember a set-up that failed, so the next start tries again", () => {
      withClient();
      expect(() => prepareDatabase({ env: env(), root: here, ...places(), run: (() => { throw new Error("migration failed"); }) as never })).toThrow("migration failed");
      const calls: string[][] = [];
      prepareDatabase({ env: env(), root: here, ...places(), run: countingRun(calls) });
      expect(calls).toHaveLength(2);
    });

    it("still starts when the marker cannot be saved", () => {
      withClient();
      const calls: string[][] = [];
      expect(() => prepareDatabase({ env: env(), root: here, ...places(), write: (() => { throw new Error("read-only"); }) as never, run: countingRun(calls) })).not.toThrow();
      expect(calls).toHaveLength(2);
    });
  });
});
