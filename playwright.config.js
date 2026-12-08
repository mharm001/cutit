import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4189/cutit/";

export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: 3,
  use: { baseURL, actionTimeout: 7000, trace: "retain-on-failure" },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4189 --strictPort",
    url: baseURL,
  },
});
