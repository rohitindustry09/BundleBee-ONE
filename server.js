// Entry file for Hostinger's Node.js web apps (the Docker deploy keeps using `npm run docker-start`).
import { createRequestHandler } from "@react-router/express";
import compression from "compression";
import express from "express";
import { fileURLToPath } from "node:url";
import { prepareDatabase } from "./scripts/hostinger-boot.mjs";

const clientDir = fileURLToPath(new URL("./build/client", import.meta.url));

// The database must be ready before the app code loads, because it imports the generated Prisma client.
try {
  prepareDatabase();
} catch (error) {
  console.error(`[boot] The database is not ready, so the app did not start: ${error instanceof Error ? error.message.split("\n")[0] : error}`);
  console.error("[boot] Check the lines above (Prisma prints the reason) and the DB_* settings.");
  process.exit(1);
}
const build = await import("./build/server/index.js");

const app = express();
app.set("trust proxy", true); // Hostinger's proxy terminates HTTPS
app.disable("x-powered-by");
app.use(compression());
app.use("/assets", express.static(`${clientDir}/assets`, { immutable: true, maxAge: "1y" }));
app.use(express.static(clientDir, { maxAge: "1h" }));
app.use(createRequestHandler({ build }));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`[boot] BundleBee is listening on port ${port}`));
