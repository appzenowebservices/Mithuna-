import { defineConfig } from "vitest/config";

// Unit tests run in Node; the app itself is browser code. Add a jsdom
// environment only when a test genuinely needs the DOM.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{js,jsx,mjs}", "scripts/**/*.test.mjs"],
    clearMocks: true,
    reporters: ["default"],
  },
});
