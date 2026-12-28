import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { run } from "../src/modules/migration/service";
import { options } from "../src/modules/migration/model";
import { operation } from "../src/core/operation";

async function main() {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const action = process.argv[2];
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: {
      source: { type: "string" },
      run: { type: "string" },
      "dry-run": { type: "boolean" },
      publish: { type: "boolean" },
      update: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "pnpm migration:inspect|import|verify --source <directory> [--dry-run] [--publish] [--update]\npnpm migration:rollback --run <uuid> [--dry-run]",
    );
    return;
  }
  const input = options.parse({ action, ...values });
  const result =
    action === "inspect" || action === "verify" || values["dry-run"]
      ? await run(input)
      : await operation("site", () => run(input));
  console.log(JSON.stringify(result, null, 2));
  if (result.errors.length) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
