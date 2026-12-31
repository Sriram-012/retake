import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 25000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "npm start -- -p 3100",
    url: "http://127.0.0.1:3100",
    env: { FAL_KEY: "", RETAKE_ORIGIN: "", RETAKE_PROXY_SECRET: "" },
  },
});
