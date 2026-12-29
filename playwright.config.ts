import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60000,
  use: {
    baseURL: process.env.YARDCHECK_E2E_URL || "http://127.0.0.1:3120",
    viewport: { width: 390, height: 844 },
  },
});
