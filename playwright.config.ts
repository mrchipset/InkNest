import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
const baseURL = "http://127.0.0.1:3197";
const root = ".playwright/runs/" + crypto.randomUUID();
process.env.TEST_SECRET ??= randomBytes(32).toString("hex");
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: ".playwright/test-results",
  reporter: [
    ["list"],
    ["html", { outputFolder: ".playwright/report", open: "never" }],
  ],
  use: {
    baseURL,
    screenshot: "only-on-failure",
    channel: existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined,
  },
  webServer: {
    command:
      process.env.E2E_DEV === "1"
        ? "pnpm db:migrate && pnpm dev -H 127.0.0.1 -p 3197"
        : "pnpm db:migrate && pnpm start -H 127.0.0.1 -p 3197",
    url: baseURL + "/api/v1/system/health",
    env: {
      APP_URL: baseURL,
      APP_SECRET: process.env.TEST_SECRET,
      DATA_DIR: root,
      DATABASE_URL: "file:" + root + "/test.sqlite",
    },
  },
});
