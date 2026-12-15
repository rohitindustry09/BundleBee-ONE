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
/** Hostinger stops an idle app after 300 seconds, so a ping has to come more often than that. */
const KEEP_WARM_DEFAULT_SECONDS = 240;
const KEEP_WARM_MIN_SECONDS = 60;
const KEEP_WARM_MAX_SECONDS = 270;
/** A ping that has not been answered after this long counts as failed. */
const KEEP_WARM_TIMEOUT_MS = 20_000;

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

/**
 * What the keep-warm timer should do, or null when it should do nothing. It is off unless KEEP_WARM=1, so it only
 * runs where the host sets it: Hostinger's Node.js hosting. A VPS or the Docker deploy keeps the app running anyway,
 * and does not start this file at all.
 *
 * It asks the app's own public address (KEEP_WARM_URL, or SHOPIFY_APP_URL plus /healthz), not localhost: Hostinger
 * counts a request only when it comes in through its web server, and counts the idle time from the last one.
 */
export function keepWarmSettings(env) {
  if (env.KEEP_WARM !== "1") return null;
  let target;
  try {
    target = env.KEEP_WARM_URL ? new URL(env.KEEP_WARM_URL) : env.SHOPIFY_APP_URL ? new URL("/healthz", env.SHOPIFY_APP_URL) : null;
  } catch {
    return null;
  }
  if (!target || (target.protocol !== "https:" && target.protocol !== "http:")) return null;
  const asked = Number(env.KEEP_WARM_INTERVAL_SECONDS);
  const seconds = Number.isFinite(asked) && asked > 0 ? Math.min(KEEP_WARM_MAX_SECONDS, Math.max(KEEP_WARM_MIN_SECONDS, asked)) : KEEP_WARM_DEFAULT_SECONDS;
  return { target: target.toString(), intervalMs: seconds * 1000 };
}

/**
 * Starts the keep-warm timer when the settings ask for it. Every interval it asks the app's health check, which keeps
 * Hostinger from stopping the app for being idle. It says so in the log when a ping first fails and when it recovers,
 * and is quiet in between. Returns { stop } or null when it did not start. A stopped app stops the timer too, so
 * the first visit after a deploy or restart still wakes the app; from then on it stays up.
 * @param {{ env?: Record<string, string | undefined>, fetchFn?: Function, setTimer?: Function, clearTimer?: Function, log?: (line: string) => void }} [options]
 */
export function startKeepWarm({
  env = process.env,
  fetchFn = fetch,
  setTimer = setInterval,
  clearTimer = clearInterval,
  log = console.log,
} = {}) {
  const settings = keepWarmSettings(env);
  if (!settings) {
    if (env.KEEP_WARM === "1") log("[keep-warm] KEEP_WARM is on but there is no usable SHOPIFY_APP_URL or KEEP_WARM_URL, so it did not start");
    return null;
  }
  let failing = false;
  const ping = async () => {
    try {
      const url = new URL(settings.target);
      url.searchParams.set("warm", String(Date.now()));
      const response = await fetchFn(url, {
        headers: { "cache-control": "no-cache", "user-agent": "bundlebee-keep-warm" },
        signal: AbortSignal.timeout(KEEP_WARM_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      if (failing) log("[keep-warm] the ping recovered");
      failing = false;
    } catch (error) {
      if (!failing) log(`[keep-warm] ping failed (${error instanceof Error ? error.message : error}); it keeps trying and will say when it recovers`);
      failing = true;
    }
  };
  const timer = setTimer(ping, settings.intervalMs);
  // The web server keeps the process alive; the timer must not be the reason it stays.
  if (timer && typeof timer.unref === "function") timer.unref();
  log(`[keep-warm] on: asking ${settings.target} every ${settings.intervalMs / 1000} seconds`);
  return { stop: () => clearTimer(timer) };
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
  app.listen(port, () => {
    console.log(`[boot] BundleBee is listening on port ${port}`);
    startKeepWarm();
  });
}

if (!process.env.VITEST) await main();
