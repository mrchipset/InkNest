import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  rename,
  writeFile,
  readFile,
  rm,
  realpath,
} from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { config } from "@/core/config";
import { Failure } from "@/core/http";
import { mediaURL } from "../editor/blocks";
import { paging } from "../content/model";
import { publicImage } from "../content/repository";
import * as repo from "./repository";

const notFound = () => new Failure(404, "NOT_FOUND", "图片不存在");
const invalid = () =>
  new Failure(
    422,
    "INVALID_IMAGE",
    "请选择可解码的 JPEG、PNG、WebP 或 GIF 图片，最多 4000 万像素",
  );
const formats = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};
async function root() {
  const dir = path.join(config().root, "uploads");
  await mkdir(dir, { recursive: true });
  if (
    path.relative(await realpath(config().root), await realpath(dir)) !==
    "uploads"
  )
    throw Error("Invalid upload directory");
  return dir;
}
export async function parseUpload(req: Request) {
  const max = config().MAX_UPLOAD_BYTES;
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data;"))
    throw invalid();
  const reader = req.body?.getReader();
  if (!reader) throw invalid();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max + 16384) {
      await reader.cancel();
      throw new Failure(413, "TOO_LARGE", "文件超过上传限制");
    }
    parts.push(value);
  }
  const data = await new Response(Buffer.concat(parts), {
    headers: { "Content-Type": req.headers.get("content-type")! },
  })
    .formData()
    .catch(() => {
      throw invalid();
    });
  const file = data.get("file");
  if (!(file instanceof File) || !file.size || data.getAll("file").length !== 1)
    throw invalid();
  if (file.size > max) throw new Failure(413, "TOO_LARGE", "文件超过上传限制");
  return file;
}
export async function decode(bytes: Buffer, mime: string, offline = false) {
  const input = sharp(bytes, { limitInputPixels: 40000000, failOn: "error" });
  const info = await input.metadata();
  const format = z.enum(["jpeg", "png", "webp", "gif"]).parse(info.format);
  const actual = formats[format];
  if (
    mime !== actual ||
    info.width * info.height > 40000000 ||
    info.width * info.height * (info.pages ?? 1) >
      (offline && format === "gif" && (info.pages ?? 1) <= 100
        ? 120000000
        : 40000000)
  )
    throw invalid();
  const outputs = [];
  for (const [name, width] of [
    ["display", 1920],
    ["thumb", 360],
  ] as const) {
    const { data, info: dimensions } = await input
      .clone()
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    outputs.push({
      name,
      data,
      width: dimensions.width,
      height: dimensions.height,
    });
  }
  return { outputs, actual, width: info.width, height: info.height };
}
export async function upload(file: File, onInsert?: (id: string) => void) {
  if (file.size > config().MAX_UPLOAD_BYTES)
    throw new Failure(413, "TOO_LARGE", "文件超过上传限制");
  const bytes = Buffer.from(await file.arrayBuffer());
  const { outputs, actual, width, height } = await decode(
    bytes,
    file.type,
  ).catch(() => {
    throw invalid();
  });
  const id = randomUUID();
  const base = await root(),
    temp = path.join(base, "." + id),
    dest = path.join(base, id);
  const row = {
    id,
    originalName:
      path.basename(file.name.replaceAll("\\", "/")).slice(0, 240) || "image",
    mimeType: actual,
    width,
    height,
    sizeBytes: bytes.length,
    checksum: createHash("sha256").update(bytes).digest("hex"),
    storageKey: id + "/original",
    createdAt: Date.now(),
  };
  await mkdir(temp);
  let moved = false;
  try {
    await writeFile(path.join(temp, "original"), bytes, { flag: "wx" });
    for (const output of outputs)
      await writeFile(path.join(temp, output.name), output.data, {
        flag: "wx",
      });
    await rename(temp, dest);
    moved = true;
    repo.add(
      row,
      outputs.map((o) => ({
        id: randomUUID(),
        mediaId: id,
        name: o.name,
        width: o.width,
        height: o.height,
        mimeType: "image/webp",
        sizeBytes: o.data.length,
        storageKey: id + "/" + o.name,
      })),
      onInsert,
    );
  } catch (e) {
    await rm(moved ? dest : temp, { recursive: true, force: true });
    throw e;
  }
  return details(id);
}
function dto(row: NonNullable<ReturnType<typeof repo.get>>) {
  const {
    id,
    originalName,
    mimeType,
    sizeBytes,
    width,
    height,
    altText,
    createdAt,
  } = row;
  return {
    id,
    originalName,
    mimeType,
    sizeBytes,
    width,
    height,
    altText,
    createdAt,
    url: mediaURL(id),
  };
}
export function details(key: string) {
  const row = repo.get(z.uuid().parse(key));
  if (!row) throw notFound();
  return dto(row);
}
export function list(query: unknown) {
  const { page, pageSize, q } = paging.parse(query);
  const { rows, total } = repo.list(page, pageSize, q);
  return { data: rows.map(dto), meta: { page, pageSize, total } };
}
export function references(key: string) {
  return repo.usage(details(key).id);
}
export function describe(key: string, input: unknown) {
  const { altText } = z
    .strictObject({ altText: z.string().trim().max(500) })
    .parse(input);
  repo.describe(details(key).id, altText);
  return details(key);
}
export async function remove(key: string) {
  const { id } = details(key);
  const base = await root();
  repo.remove(id);
  await rm(path.join(base, id), { recursive: true, force: true });
  return { id };
}
export async function file(key: string, variant: unknown, owner: boolean) {
  const id = z.uuid().parse(key);
  const name = z
    .enum(["display", "thumb", "original"])
    .default("display")
    .parse(variant);
  if (!owner && (name === "original" || !publicImage(id))) throw notFound();
  const item = name === "original" ? repo.get(id) : repo.variant(id, name);
  if (!item || item.storageKey !== id + "/" + name) throw notFound();
  const dir = await root();
  const location = path.join(dir, id, name);
  if (
    path.relative(await realpath(dir), await realpath(location)) !==
    path.join(id, name)
  )
    throw notFound();
  return { data: await readFile(location), mime: item.mimeType };
}
