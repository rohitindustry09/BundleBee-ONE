// Used only by render.tsx (run with vite-node). It lets the app's real pages load without a database or a Shopify session:
// every server-only module, and Shopify's App Bridge, are replaced by empty stand-ins. Nothing else is replaced.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const stub = (name) => path.join(here, "stubs", name);

export default defineConfig({
  root: path.resolve(here, "../../.."),
  plugins: [
    {
      name: "listing-stubs",
      enforce: "pre",
      resolveId(id, importer) {
        if (/\.server(\.[tj]sx?)?$/.test(id) || id === "@shopify/shopify-app-react-router/server") return stub("empty.mjs");
        if (id === "@shopify/app-bridge-react") return stub("app-bridge.mjs");
        // The Overview is a row of sales numbers loaded after the page opens; the listing images do not show sales figures.
        if (/components\/OverviewSection$/.test(id) && importer && importer.replaceAll("\\", "/").includes("/app/routes/")) return stub("overview-section.mjs");
        return null;
      },
    },
  ],
});
