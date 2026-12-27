import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "@/core/config";
export const randomToken = () => randomBytes(32).toString("hex");
export const digest = (token: string) =>
  createHmac("sha256", config().APP_SECRET).update(token).digest("hex");
export function setupCode(now = Date.now()) {
  return now + "." + digest("setup:" + now);
}
export function validCode(code: string) {
  const issued = Number(code.split(".")[0]);
  const age = Date.now() - issued;
  return (
    age >= 0 &&
    age < 900000 &&
    /^\d{13}\.[a-f0-9]{64}$/.test(code) &&
    timingSafeEqual(Buffer.from(code), Buffer.from(setupCode(issued)))
  );
}
