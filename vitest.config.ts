import { defineConfig } from "vitest/config";

// Tests use their own config: the React Router Vite plugin in vite.config.ts only makes
// sense for the app server and breaks component tests.
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    // The theme-extension tests render real Liquid templates: about 3 s alone, but over the 5 s default on a busy machine.
    testTimeout: 15_000,
    include: ["app/**/*.test.{ts,tsx}", "tests/**/*.test.ts", "extensions/**/*.test.{ts,js}"],
  },
});
