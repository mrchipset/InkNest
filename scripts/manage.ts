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
