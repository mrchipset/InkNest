import path from "node:path";
import { realpath, open } from "node:fs/promises";
import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";

const parser = unified().use(parse).use(gfm);
const types = new Map(
  Object.entries({
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
  }),
);
const localMedia = /^\/api\/v1\/media\/[a-f0-9-]{36}\/file$/;
function inside(base, file) {
  const rel = path.relative(base, file);
  return (
    rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel)
  );
}
export async function imageFile(root, name) {
  if (!root || !path.isAbsolute(root))
    throw Error("Set INKNEST_ASSETS_DIR to an absolute directory first");
  if (
    !name ||
    name.includes(":") ||
    name.includes("\0") ||
    path.isAbsolute(name) ||
    name.split(/[\\/]/).includes("..")
  )
    throw Error("Expected a relative image path within the asset directory");
  const base = await realpath(root);
  const file = await realpath(path.resolve(base, name));
  const type = types.get(path.extname(file).toLowerCase());
  if (!type || !inside(base, file))
    throw Error("Unsupported image or path outside asset directory");
  const handle = await open(file, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || !stat.size || stat.size > 20 * 1024 * 1024)
      throw Error("Expected a nonempty image up to 20 MiB");
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(
        bytes,
        offset,
        bytes.length - offset,
        offset,
      );
      if (!bytesRead) throw Error("Image changed during upload");
      offset += bytesRead;
    }
    return new File([bytes], path.basename(file), { type });
  } finally {
    await handle.close();
  }
}

export async function rewriteImages(markdown, upload) {
  const nodes = [],
    definitions = new Map();
  function walk(node) {
    if (node.type === "image" || node.type === "imageReference")
      nodes.push(node);
    if (node.type === "definition" && !definitions.has(node.identifier))
      definitions.set(node.identifier, node.url);
    node.children?.forEach(walk);
  }
  walk(parser.parse(markdown));
  const resolved = new Map();
  for (const node of nodes.reverse()) {
    const src =
      node.type === "image" ? node.url : definitions.get(node.identifier);
    if (!src || localMedia.test(src)) continue;
    if (!resolved.has(src))
      resolved.set(src, (await upload(decodeURIComponent(src))).url);
    const label = node.alt
      .replaceAll("\\", "\\\\")
      .replaceAll("[", "\\[")
      .replaceAll("]", "\\]");
    markdown =
      markdown.slice(0, node.position.start.offset) +
      "![" +
      label +
      "](" +
      resolved.get(src) +
      ")" +
      markdown.slice(node.position.end.offset);
  }
  return markdown;
}
