import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

// Without this, React Testing Library's own auto-cleanup never runs here: it relies on a global
// `afterEach`, and this project doesn't enable Vitest's globals API. Every render() would then
// leak into the next test.
afterEach(() => {
  cleanup();
});
