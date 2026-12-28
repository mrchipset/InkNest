import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomToken, setupCode } from "../src/modules/auth/token";
import { maintain } from "../src/core/database/maintenance";
import { owner } from "../src/modules/auth/repository";

async function main() {
  const action = process.argv[2];
  if (action === "env:init") {
    writeFileSync(
      ".env",
      readFileSync(".env.example", "utf8").replace(
        "APP_SECRET=",
        "APP_SECRET=" + randomToken(),
      ),
      { flag: "wx", mode: 0o600 },
    );
    return;
  }
  if (existsSync(".env")) process.loadEnvFile(".env");
  if (["backup:export", "backup:verify", "backup:restore"].includes(action)) {
    const args = process.argv.slice(3);
    if (
      args.length !== (action === "backup:restore" ? 2 : 1) ||
      args.some((arg) => !arg.trim() || arg.startsWith("-"))
    )
      throw Error(
        "Usage: pnpm " +
          action +
          " <bundle>" +
          (action === "backup:restore" ? " <new-data-dir>" : ""),
      );
    const [bundle, target] = args;
    const { exportBackup, verifyBackup, restoreBackup } =
      await import("../src/modules/backup/bundle");
    const report =
      action === "backup:export"
        ? await exportBackup(bundle)
        : action === "backup:verify"
          ? await verifyBackup(bundle)
          : await restoreBackup(bundle, target);
    console.log(JSON.stringify({ action, ...report }, null, 2));
    return;
  }
  if (action === "owner:setup") {
    if (owner()) throw Error("Owner already exists");
    console.log("15 分钟内在 /admin 输入以下初始化码，请勿分享");
    console.log(setupCode());
    return;
  }
  await maintain(action);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
