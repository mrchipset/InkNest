import "server-only";
import { readFileSync } from "node:fs";
import { writeFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { config } from "@/core/config";
import { imageId } from "@/modules/editor/blocks";
import { file } from "@/modules/media/service";
import { defaults, manifest } from "@/themes/default/manifest";

export const storedSite = z.object({
  settings: manifest.settings,
  thumbnail: z.string(),
});
function location() {
  return path.join(config().root, "site.json");
}
function current() {
  try {
    return storedSite.parse(JSON.parse(readFileSync(location(), "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { settings: defaults, thumbnail: "" };
  }
}
export function siteSettings() {
  return current().settings;
}
export function logoBytes() {
  return Buffer.from(current().thumbnail, "base64");
}
export async function saveSite(input: unknown) {
  const settings = manifest.settings.parse(input);
  const previous = current();
  // Publish a copy of the chosen thumbnail only. Media permissions stay unchanged.
  const thumbnail = !settings.logo
    ? ""
    : settings.logo === previous.settings.logo
      ? previous.thumbnail
      : (
          await file(z.uuid().parse(imageId(settings.logo)), "thumb", true)
        ).data.toString("base64");
  const target = location(),
    temp = target + "." + crypto.randomUUID();
  await writeFile(temp, JSON.stringify({ settings, thumbnail }), {
    flag: "wx",
    mode: 0o600,
  });
  try {
    await rename(temp, target);
  } finally {
    await unlink(temp).catch(() => {});
  }
  return settings;
}
