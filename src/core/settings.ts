import {
  lstatSync,
  readFileSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import { z } from "zod";
export const zone = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  });
const options = z.strictObject({
  timezone: zone.nullable(),
  uploadBytes: z.int().positive().max(20971520).nullable(),
  keep: z.union([z.literal(0), z.int().min(2).max(100)]),
});
const location = (base: string) => path.join(base, ".inknest-settings.json");
export function settings(base: string) {
  const filename = location(base);
  const s = lstatSync(filename, { throwIfNoEntry: false });
  if (!s) return { timezone: null, uploadBytes: null, keep: 0 };
  if (!s.isFile()) throw Error("Invalid settings location");
  return options.parse(JSON.parse(readFileSync(filename, "utf8")));
}
export function saveSettings(base: string, input: unknown, max: number) {
  const data = options
    .refine((v) => v.uploadBytes === null || v.uploadBytes <= max)
    .parse(input);
  const dest = location(base),
    temp = dest + "." + crypto.randomUUID();
  writeFileSync(temp, JSON.stringify(data), {
    flag: "wx",
    mode: 0o600,
    flush: true,
  });
  try {
    renameSync(temp, dest);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
  return data;
}
