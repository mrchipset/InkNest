import { createHash } from "node:crypto";
import { createReadStream, constants } from "node:fs";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import metadata from "../../../package.json";
import { config } from "../../core/config";
import { storedSite } from "../themes/site";
import { databasePath, inspectSnapshot, snapshot } from "./snapshot";

const manifestName = "manifest.json";
const entry = z.strictObject({
  path: z.string().min(1),
  bytes: z.int().nonnegative(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const manifest = z.strictObject({
  format: z.literal("inknest-1"),
  appVersion: z.string().min(1),
  schema: z.int().positive(),
  createdAt: z.iso.datetime(),
  files: z.array(entry).min(1),
});
type Entry = z.infer<typeof entry>;
type Manifest = z.infer<typeof manifest>;

function inside(root: string, file: string) {
  const rel = path.relative(root, file);
  return (
    rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel)
  );
}
async function stat(file: string) {
  try {
    return await lstat(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}
async function build(
  target: string,
  forbidden: string[],
  work: (stage: string) => Promise<Manifest>,
) {
  const dest = path.join(
    await realpath(path.dirname(path.resolve(target))),
    path.basename(path.resolve(target)),
  );
  if (await stat(dest))
    throw Error("Destination already exists. Choose a new directory.");
  const web = await realpath("public").catch(() => path.resolve("public"));
  if ([web, ...forbidden].some((dir) => inside(dir, dest)))
    throw Error("Unsafe destination");
  const stage = await mkdtemp(path.join(path.dirname(dest), ".inknest-stage-"));
  try {
    const info = await work(stage);
    if (await stat(dest)) throw Error("Destination already exists");
    await rename(stage, dest);
    return report(dest, info);
  } catch (e) {
    await rm(stage, { recursive: true, force: true });
    throw e;
  }
}
function report(directory: string, info: Manifest) {
  return {
    directory,
    appVersion: info.appVersion,
    schema: info.schema,
    createdAt: info.createdAt,
    files: info.files.length,
    bytes: info.files.reduce((n, f) => n + f.bytes, 0),
  };
}
async function fingerprint(root: string, key: string): Promise<Entry> {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of createReadStream(path.join(root, key))) {
    hash.update(chunk);
    bytes += chunk.length;
  }
  return { path: key, bytes, sha256: hash.digest("hex") };
}
async function copy(root: string, stage: string, key: string) {
  const dest = path.join(stage, key);
  await mkdir(path.dirname(dest), { recursive: true, mode: 0o700 });
  await copyFile(path.join(root, key), dest, constants.COPYFILE_EXCL);
}
// Derive paths from the filesystem, never from a supplied manifest.
async function walk(root: string, key: string, output: string[]) {
  const file = path.join(root, key);
  const s = await lstat(file);
  if (s.isFile()) {
    output.push(key);
    return;
  }
  if (!s.isDirectory() || s.isSymbolicLink())
    throw Error("Unsupported file or symbolic link: " + key);
  for (const name of (await readdir(file)).sort()) {
    if (/[\\:\x00-\x1f]/.test(name) || name.toLowerCase().startsWith(".env"))
      throw Error("Unsupported backup filename");
    await walk(root, key ? key + "/" + name : name, output);
  }
}
async function inventory(root: string, expected?: Manifest) {
  const files: string[] = [];
  await walk(root, "", files);
  const paths = files.filter((key) => key !== manifestName);
  if (
    !paths.includes(databasePath) ||
    paths.some(
      (key) =>
        key !== databasePath &&
        key !== "site.json" &&
        !/^(uploads|themes|plugins)\//.test(key),
    )
  )
    throw Error("Unexpected backup contents");
  const known = new Map(expected?.files.map((f) => [f.path, f]));
  if (
    expected &&
    (paths.length !== known.size ||
      known.size !== expected.files.length ||
      paths.some((key) => !known.has(key)))
  )
    throw Error("Backup file list mismatch");
  return { paths, known };
}
async function inspect(root: string, expected?: Manifest) {
  const { paths, known } = await inventory(root, expected);
  const files: Entry[] = [];
  for (const key of paths) {
    const item = await fingerprint(root, key);
    const match = known.get(key);
    if (
      expected &&
      (match?.sha256 !== item.sha256 || match.bytes !== item.bytes)
    )
      throw Error("Checksum mismatch: " + key);
    files.push(item);
  }
  if (paths.includes("site.json"))
    storedSite.parse(
      JSON.parse(await readFile(path.join(root, "site.json"), "utf8")),
    );
  const db = inspectSnapshot(path.join(root, databasePath));
  if (expected && db.schema !== expected.schema)
    throw Error("Backup schema mismatch");
  const uploads = new Map(
    files.filter((f) => f.path.startsWith("uploads/")).map((f) => [f.path, f]),
  );
  for (const media of db.files) {
    const key = "uploads/" + media.key;
    const f = uploads.get(key);
    if (
      !f ||
      f.bytes !== media.bytes ||
      (media.checksum !== null && media.checksum !== f.sha256)
    )
      throw Error("Missing or damaged media: " + key);
    uploads.delete(key);
  }
  if (uploads.size) throw Error("Unreferenced media in backup");
  return (
    expected ??
    manifest.parse({
      format: "inknest-1",
      createdAt: new Date().toISOString(),
      appVersion: metadata.version,
      schema: db.schema,
      files,
    })
  );
}
async function load(root: string) {
  const file = path.join(root, manifestName);
  if (!(await lstat(file)).isFile()) throw Error("Invalid manifest");
  return manifest.parse(JSON.parse(await readFile(file, "utf8")));
}
export async function exportBackup(destination: string) {
  const { root: source, file } = config();
  const root = await realpath(source);
  if (!inside(root, await realpath(file)))
    throw Error("Database outside data directory");
  const trees = ["uploads", "themes", "plugins"];
  return build(
    destination,
    trees.map((k) => path.join(root, k)),
    async (stage) => {
      await mkdir(path.join(stage, "database"), { mode: 0o700 });
      const dbFile = path.join(stage, databasePath);
      await snapshot(file, dbFile);
      const db = inspectSnapshot(dbFile);
      const paths: string[] = [];
      for (const key of ["site.json", "themes", "plugins"]) {
        const s = await stat(path.join(root, key));
        if (!s) continue;
        if (key === "site.json" ? !s.isFile() : !s.isDirectory())
          throw Error("Invalid data entry: " + key);
        await walk(root, key, paths);
      }
      // Only include uploads belonging to this snapshot. Skip temporary and orphaned files.
      if (
        db.files.length &&
        !(await lstat(path.join(root, "uploads"))).isDirectory()
      )
        throw Error("Invalid uploads directory");
      for (const media of db.files) {
        const key = "uploads/" + media.key;
        if (
          !(await lstat(path.dirname(path.join(root, key)))).isDirectory() ||
          !(await lstat(path.join(root, key))).isFile()
        )
          throw Error("Invalid media path: " + key);
        paths.push(key);
      }
      for (const key of paths) await copy(root, stage, key);
      const info = await inspect(stage);
      await writeFile(
        path.join(stage, manifestName),
        JSON.stringify(info, null, 2) + "\n",
        { flag: "wx", mode: 0o600 },
      );
      return info;
    },
  );
}
export async function verifyBackup(input: string) {
  const root = await realpath(input);
  return report(root, await inspect(root, await load(root)));
}
export async function backupInfo(root: string) {
  return report(root, await load(root));
}
export async function restoreBackup(input: string, destination: string) {
  const root = await realpath(input);
  return build(destination, [root], async (stage) => {
    const info = await load(root);
    const { paths } = await inventory(root, info);
    for (const key of paths) await copy(root, stage, key);
    return inspect(stage, info);
  });
}
