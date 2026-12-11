// @vitest-environment node
import { describe, expect, it } from "vitest";
import { databaseUrlFromEnv, prepareDatabase } from "../scripts/hostinger-boot.mjs";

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

describe("preparing the database at start-up", () => {
  const env = () => ({ DB_HOST: "localhost", DB_NAME: "db", DB_USER: "u", DB_PASSWORD: "p" }) as NodeJS.ProcessEnv;

  it("generates the client and applies migrations, in that order, for the MySQL schema", () => {
    const calls: string[][] = [];
    const e = env();
    prepareDatabase(e, ((_cmd: string, args: string[]) => { calls.push(args.slice(1)); }) as never);
    expect(calls.map((c) => c.slice(0, c[0] === "migrate" ? 2 : 1).join(" "))).toEqual(["generate", "migrate deploy"]);
    expect(calls.every((c) => c.includes("--schema") && c.some((a) => a.replace(/\\/g, "/").endsWith("prisma/mysql/schema.prisma")))).toBe(true);
    expect(e.DATABASE_URL).toBe("mysql://u:p@localhost:3306/db");
  });

  it("skips the two steps when told the build already did them", () => {
    const calls: unknown[] = [];
    prepareDatabase({ ...env(), SKIP_DB_SETUP: "1" } as NodeJS.ProcessEnv, (() => { calls.push(1); }) as never);
    expect(calls).toEqual([]);
  });

  it("refuses to start without any database settings", () => {
    expect(() => prepareDatabase({} as NodeJS.ProcessEnv, (() => undefined) as never)).toThrow(/No database settings/);
  });

  it("lets a failed step stop the start", () => {
    expect(() => prepareDatabase(env(), (() => { throw new Error("migration failed"); }) as never)).toThrow("migration failed");
  });
});
