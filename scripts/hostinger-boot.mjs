// Start-up steps for the Hostinger deploy (MySQL). The Docker deploy does not use this file.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCHEMA = fileURLToPath(new URL("../prisma/mysql/schema.prisma", import.meta.url));

/**
 * Hostinger gives a database as DB_HOST, DB_NAME, DB_USER and DB_PASSWORD, while Prisma wants one DATABASE_URL.
 * A DATABASE_URL that is already set always wins. Returns null when there is not enough to build one.
 */
export function databaseUrlFromEnv(env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = env;
  if (!DB_HOST || !DB_NAME || !DB_USER || DB_PASSWORD === undefined || DB_PASSWORD === "") return null;
  const port = DB_PORT || "3306";
  return `mysql://${encodeURIComponent(DB_USER)}:${encodeURIComponent(DB_PASSWORD)}@${DB_HOST}:${port}/${encodeURIComponent(DB_NAME)}`;
}

function prismaCli() {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve("prisma/package.json")), "build", "index.js");
}

/**
 * Makes the database ready before the app loads: sets DATABASE_URL, generates the Prisma client for the MySQL schema
 * and applies any new migrations. Throws (so the app does not start half-working) when something fails.
 * Set SKIP_DB_SETUP=1 to skip the two Prisma steps when they were already done at build time.
 */
export function prepareDatabase(env = process.env, run = execFileSync) {
  const url = databaseUrlFromEnv(env);
  if (!url) throw new Error("No database settings found. Set DATABASE_URL, or DB_HOST, DB_NAME, DB_USER and DB_PASSWORD.");
  env.DATABASE_URL = url;
  if (env.SKIP_DB_SETUP === "1") return;
  const cli = prismaCli();
  for (const args of [["generate", "--schema", SCHEMA], ["migrate", "deploy", "--schema", SCHEMA]]) {
    console.log(`[boot] prisma ${args[0]}`);
    run(process.execPath, [cli, ...args], { stdio: "inherit", env });
  }
}
