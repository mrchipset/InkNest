import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
import { defineConfig } from "eslint/config";
export default defineConfig([
  ...next,
  ...ts,
  {
    ignores: [
      "data/**",
      ".playwright/**",
      "drizzle/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
]);
