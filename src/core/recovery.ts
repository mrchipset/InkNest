import { AsyncLocalStorage } from "node:async_hooks";
import {
  lstatSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import { z } from "zod";

const stateSchema = z.strictObject({
  maintenance: z.boolean(),
  active: z.uuid().nullable(),
  lastRestore: z
    .strictObject({ source: z.string(), safety: z.string(), time: z.int() })
    .nullable(),
});
export type RecoveryState = z.infer<typeof stateSchema>;
// Probe through the normal application connection without changing the
// persistent selection until every check has passed.
export const probe = new AsyncLocalStorage<RecoveryState>();
function marker(base: string) {
  return path.join(base, ".inknest-state.json");
}

export function recoveryState(base = process.env.DATA_DIR!): RecoveryState {
  const file = marker(base);
  const candidate = probe.getStore();
  if (candidate) return candidate;
  const markerStat = lstatSync(file, { throwIfNoEntry: false });
  if (!markerStat)
    return { maintenance: false, active: null, lastRestore: null };
  if (!markerStat.isFile()) throw Error("Invalid recovery state path");
  return stateSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}
export function saveState(base: string, state: RecoveryState) {
  const dest = marker(base),
    temp = dest + "." + crypto.randomUUID();
  writeFileSync(temp, JSON.stringify(stateSchema.parse(state)), {
    mode: 0o600,
    flag: "wx",
    flush: true,
  });
  try {
    renameSync(temp, dest);
  } catch (e) {
    unlinkSync(temp);
    throw e;
  }
}
