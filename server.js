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
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCHEMA_PLACES = ["prisma/mysql/schema.prisma", "build/prisma-mysql/schema.prisma"];
/** Remembers which schema and migrations the two Prisma steps last finished for. It lives in build/, so a new deploy starts clean. */
const MARKER_FILE = "build/.db-ready";
/** What `prisma generate` writes; if it is gone the client has to be generated again. */
const CLIENT_FILE = "node_modules/.prisma/client/index.js";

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
 * A fingerprint of everything the two Prisma steps depend on: the schema, every migration and the Prisma version.
 * It changes whenever one of them does, so a changed fingerprint always means the steps have to run again.
 */
export function setupFingerprint({ schema, cliPackage, read = readFileSync, list = readdirSync, exists = existsSync }) {
  const hash = createHash("sha256");
  hash.update(String(read(schema, "utf8")));
  hash.update(String(JSON.parse(String(read(cliPackage, "utf8"))).version));
  const migrations = join(dirname(schema), "migrations");
  if (exists(migrations)) {
    for (const name of [...list(migrations)].sort()) {
      const file = join(migrations, name, "migration.sql");
      hash.update(name);
      if (exists(file)) hash.update(String(read(file, "utf8")));
    }
  }
  return hash.digest("hex");
}

/**
 * Makes the database ready before the app code loads: sets DATABASE_URL, generates the Prisma client for the MySQL
 * schema and applies new migrations. Throws, so the app does not start half set up, when something fails.
 *
 * Hostinger stops an idle app after 5 minutes, so the next visitor waits for a restart. The two Prisma steps took 6 to
 * 12 of the 8 to 15 seconds that restart needed, and on a restart they find nothing to do. They are therefore skipped
 * when this exact schema, set of migrations and Prisma version already went through them and the generated client is
 * still there. A deploy, a new migration or FORCE_DB_SETUP=1 runs them again.
 * SKIP_DB_SETUP=1 skips the two Prisma steps always.
 */
export function prepareDatabase({
  env = process.env,
  root = HERE,
  run = execFileSync,
  exists = existsSync,
  list = readdirSync,
  read = readFileSync,
  write = writeFileSync,
  markerFile = join(root, MARKER_FILE),
  clientFile = join(root, CLIENT_FILE),
} = {}) {
  const url = databaseUrlFromEnv(env);
  if (!url) throw new Error("No database settings found. Set DATABASE_URL, or DB_HOST, DB_NAME, DB_USER and DB_PASSWORD.");
  env.DATABASE_URL = url;
  if (env.SKIP_DB_SETUP === "1") return;
  const schema = findSchema(root, exists);
  if (!schema) throw new Error(`The MySQL schema was not published with the app. Files next to server.js: ${list(root).join(", ")}`);
  const cliPackage = createRequire(join(root, "package.json")).resolve("prisma/package.json");
  const fingerprint = setupFingerprint({ schema, cliPackage, read, list, exists });
  if (env.FORCE_DB_SETUP !== "1" && exists(clientFile) && savedFingerprint(markerFile, read) === fingerprint) {
    console.log("[boot] database already set up for this version: skipping prisma generate and migrate");
    return;
  }
  const cli = join(dirname(cliPackage), "build", "index.js");
  for (const args of [["generate", "--schema", schema], ["migrate", "deploy", "--schema", schema]]) {
    console.log(`[boot] prisma ${args[0]}`);
    run(process.execPath, [cli, ...args], { stdio: "inherit", env });
  }
  try {
    write(markerFile, fingerprint);
  } catch (error) {
    console.log(`[boot] could not save the set-up marker (${error instanceof Error ? error.message : error}); the next start will run the Prisma steps again`);
  }
}

/** The fingerprint saved by the last successful set-up, or null when there is none or it cannot be read. */
function savedFingerprint(markerFile, read) {
  try {
    return String(read(markerFile, "utf8")).trim();
  } catch {
    return null;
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
