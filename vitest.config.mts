import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve("src"),
      "server-only": path.resolve("tests/server.ts"),
    },
  },
  test: { include: ["tests/*.test.ts", "packages/mcp-server/*.test.mjs"] },
});
