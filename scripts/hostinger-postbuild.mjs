// Runs by itself after `npm run build` (npm's "postbuild" hook). Hostinger publishes only the build output and the entry
// file, so the MySQL schema and migrations are copied into build/ where server.js finds them at start-up. When the
// build already knows the MySQL database it also generates the Prisma client now, so the start-up has less to do.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const root = process.cwd();
const schemaDir = join(root, "prisma", "mysql");
if (!existsSync(join(schemaDir, "schema.prisma")) || !existsSync(join(root, "build"))) process.exit(0);

cpSync(schemaDir, join(root, "build", "prisma-mysql"), { recursive: true });
console.log("[postbuild] copied prisma/mysql into build/prisma-mysql");

const env = process.env;
const wantsMysql = (env.DATABASE_URL ?? "").startsWith("mysql:") || Boolean(env.DB_HOST && env.DB_NAME && env.DB_USER);
if (wantsMysql) {
  const cli = join(dirname(createRequire(join(root, "package.json")).resolve("prisma/package.json")), "build", "index.js");
  console.log("[postbuild] prisma generate (MySQL)");
  execFileSync(process.execPath, [cli, "generate", "--schema", join(schemaDir, "schema.prisma")], { stdio: "inherit", env: { ...env, DATABASE_URL: env.DATABASE_URL || "mysql://build:build@localhost:3306/build" } });
}
