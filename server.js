/* eslint-env node */
// Entry file for Hostinger's Node.js web apps (the Docker deploy keeps using `npm run docker-start`).
//
// Hostinger publishes this file and the build output, not the rest of the repository, so this file imports nothing
// from the repo except ./build. The MySQL schema and migrations come along inside build/prisma-mysql (copied there
// by scripts/hostinger-postbuild.mjs after every build).
import { createRequestHandler } from "@react-router/express";
import compression from "compression";
import express from "express";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA_PLACES = ["prisma/mysql/schema.prisma", "build/prisma-mysql/schema.prisma"];

/**
 * Hostinger gives a database as DB_HOST, DB_NAME, DB_USER and DB_PASSWORD, while Prisma wants one DATABASE_URL.
 * A DATABASE_URL that is already set always wins. Returns null when there is not enough to build one.
 */
export function databaseUrlFromEnv(env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = env;
  if (!DB_HOST || !DB_NAME || !DB_USER || DB_PASSWORD === undefined || DB_PASSWORD === "") return null;
  return `mysql://${encodeURIComponent(DB_USER)}:${encodeURIComponent(DB_PASSWORD)}@${DB_HOST}:${DB_PORT || "3306"}/${encodeURIComponent(DB_NAME)}`;
}

/** The MySQL schema next to this file, from the repository layout or from the copy inside build/. */
export function findSchema(root, exists = existsSync) {
  for (const place of SCHEMA_PLACES) {
    const file = join(root, place);
    if (exists(file)) return file;
  }
  return null;
}

/**
 * Makes the database ready before the app code loads: sets DATABASE_URL, generates the Prisma client for the MySQL
 * schema and applies new migrations. Throws, so the app does not start half set up, when something fails.
 * SKIP_DB_SETUP=1 skips the two Prisma steps.
 */
export function prepareDatabase({ env = process.env, root = HERE, run = execFileSync, exists = existsSync, list = readdirSync } = {}) {
  const url = databaseUrlFromEnv(env);
  if (!url) throw new Error("No database settings found. Set DATABASE_URL, or DB_HOST, DB_NAME, DB_USER and DB_PASSWORD.");
  env.DATABASE_URL = url;
  if (env.SKIP_DB_SETUP === "1") return;
  const schema = findSchema(root, exists);
  if (!schema) throw new Error(`The MySQL schema was not published with the app. Files next to server.js: ${list(root).join(", ")}`);
  const cli = join(dirname(createRequire(join(root, "package.json")).resolve("prisma/package.json")), "build", "index.js");
  for (const args of [["generate", "--schema", schema], ["migrate", "deploy", "--schema", schema]]) {
    console.log(`[boot] prisma ${args[0]}`);
    run(process.execPath, [cli, ...args], { stdio: "inherit", env });
  }
}

async function main() {
  try {
    prepareDatabase();
  } catch (error) {
    console.error(`[boot] The database is not ready, so the app did not start: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
    console.error("[boot] Check the lines above (Prisma prints the reason) and the DB_* settings.");
    process.exit(1);
  }
  const build = await import("./build/server/index.js");
  const clientDir = join(HERE, "build", "client");
  const app = express();
  app.set("trust proxy", true); // Hostinger's proxy terminates HTTPS
  app.disable("x-powered-by");
  app.use(compression());
  app.use("/assets", express.static(join(clientDir, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express.static(clientDir, { maxAge: "1h" }));
  app.use(createRequestHandler({ build }));
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`[boot] BundleBee is listening on port ${port}`));
}

if (!process.env.VITEST) await main();
