import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { mkdtemp, rm, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { database } from "../src/core/database";
import { maintain } from "../src/core/database/maintenance";
import { media, posts } from "../src/core/database/schema";
import { setup, login } from "../src/modules/auth/service";
import { randomToken, setupCode } from "../src/modules/auth/token";
import {
  exportBackup,
  verifyBackup,
  restoreBackup,
} from "../src/modules/backup/bundle";
import { run } from "../src/modules/migration/service";
import { options } from "../src/modules/migration/model";
import { readPublic } from "../src/modules/content/service";
import { file } from "../src/modules/media/service";

function selectSite(root: string) {
  Object.assign(process.env, {
    APP_URL: "http://127.0.0.1:3298",
    APP_SECRET: randomToken(),
    DATA_DIR: root,
    DATABASE_URL: "file:" + join(root, "database", "cms.sqlite"),
    SITE_TIMEZONE: "UTC",
  });
}

async function rehearse(root: string, source: string) {
  const action = async (name: string, dry = false) => {
    const report = await run(
      options.parse({ action: name, source, "dry-run": dry }),
    );
    console.log(name, {
      dry,
      ...(report.changes !== undefined && { changes: report.changes }),
      warnings: report.warnings.length,
      errors: report.errors.length,
    });
    if (dry) {
      // Keep URLs, source metadata and author names out of rehearsal logs.
      for (const warning of new Set(report.warnings)) {
        console.warn(
          warning.replace(/(Unresolved internal path ).*/, "$1[redacted]"),
        );
      }
    }
    assert.equal(
      report.errors.length,
      0,
      "Review migration reports before proceeding",
    );
    return report;
  };
  const bundle = join(root, "bundle");
  const destination = join(root, "restored");
  selectSite(join(root, "original"));
  const inventory = await action("inspect");
  const expected = Number(inventory.posts) + Number(inventory.pages);
  assert(expected > 0, "No Typecho content");
  await maintain("db:migrate");
  const credentials = { username: "rehearsal", password: randomToken() };
  await setup({ ...credentials, code: setupCode() });
  const original = database();
  try {
    await action("import", true);
    assert.equal(original.select().from(posts).all().length, 0);
    await action("import");
    assert.equal((await action("import")).changes, 0);
    assert.equal((await action("verify")).changes, 0);
    await exportBackup(bundle);
    const verified = await verifyBackup(bundle);
    await restoreBackup(bundle, destination);
    // Damage only the disposable export. The original must remain usable.
    await appendFile(join(bundle, "database", "cms.sqlite"), "corrupt");
    const rejected = join(root, "rejected");
    await assert.rejects(restoreBackup(bundle, rejected));
    assert(!existsSync(rejected));
    await login(credentials);
    assert.equal(original.select().from(posts).all().length, expected);
    console.log("Verified backup and rejected damaged copy", {
      files: verified.files,
    });
  } finally {
    original.$client.close();
  }
  selectSite(destination);
  await maintain("db:prepare");
  await maintain("db:check");
  const restored = database();
  try {
    await login(credentials);
    assert.equal((await action("verify")).changes, 0);
    const content = restored
      .select({
        id: posts.publicId,
        status: posts.status,
        visibility: posts.visibility,
      })
      .from(posts)
      .all();
    assert.equal(content.length, expected);
    for (const row of content) {
      assert.equal(row.status, "draft");
      assert.equal(row.visibility, "private");
      assert(!readPublic(String(row.id)));
    }
    const images = restored.select({ id: media.id }).from(media).all();
    for (const image of images) {
      for (const variant of ["display", "thumb", "original"]) {
        await assert.rejects(file(image.id, variant, false), { status: 404 });
        assert((await file(image.id, variant, true)).data.length);
      }
    }
    console.log("Recovered private drafts and images", {
      posts: inventory.posts,
      pages: inventory.pages,
      images: images.length,
    });
  } finally {
    restored.$client.close();
  }
}

async function main() {
  if (process.argv.length !== 3)
    throw Error("Usage: pnpm migration:rehearse <typecho-directory>");
  const root = await mkdtemp(join(tmpdir(), "inknest-rehearsal-"));
  try {
    await rehearse(root, resolve(process.argv[2]));
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
