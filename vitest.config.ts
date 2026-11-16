import { defineConfig } from "vitest/config";

// Tests use their own config: the React Router Vite plugin in vite.config.ts only makes
// sense for the app server and breaks component tests.
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    include: ["app/**/*.test.{ts,tsx}", "tests/**/*.test.ts", "extensions/**/*.test.{ts,js}"],
  },
});
