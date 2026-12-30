import path from "node:path";
import { recoveryState } from "./recovery";
import { settings, zone } from "./settings";
import { z } from "zod";

const schema = z.object({
  MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .max(20971520)
    .default(20971520),
  APP_URL: z.url().refine((value) => {
    const url = new URL(value);
    return (
      url.origin === value &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    );
  }),
  APP_SECRET: z.string().regex(/^[a-f0-9]{64}$/i),
  DATA_DIR: z.string().min(1),
  DATABASE_URL: z.string().regex(/^file:[^?#]+$/),
  SITE_TIMEZONE: zone.default("UTC"),
});
export function config(env: Record<string, string | undefined> = process.env) {
  const result = schema.safeParse(env);
  if (!result.success)
    throw Error(
      "Invalid environment: " +
        result.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  const data = result.data;
  const root = path.resolve(data.DATA_DIR);
  const file = path.resolve(data.DATABASE_URL.slice(5));
  const publicPath = path.relative(path.resolve("public"), file);
  if (!publicPath.startsWith("..") && !path.isAbsolute(publicPath))
    throw Error("Database cannot be served publicly");
  const relative = path.relative(root, file);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
    throw Error("Database must be inside DATA_DIR");
  const state = recoveryState(root);
  const options = settings(root);
  const live = state.active ? path.join(root, "instances", state.active) : root;
  return {
    ...data,
    options,
    defaultTimezone: data.SITE_TIMEZONE,
    maxBytes: data.MAX_UPLOAD_BYTES,
    SITE_TIMEZONE: options.timezone ?? data.SITE_TIMEZONE,
    MAX_UPLOAD_BYTES: Math.min(
      options.uploadBytes ?? data.MAX_UPLOAD_BYTES,
      data.MAX_UPLOAD_BYTES,
    ),
    base: root,
    root: live,
    file: state.active ? path.join(live, "database", "cms.sqlite") : file,
    state,
  };
}
