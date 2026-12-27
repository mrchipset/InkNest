import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { Failure } from "@/core/http";
import * as repo from "./repository";
import { randomToken, validCode, digest } from "./token";

const password = z.string().min(12).max(128);
const credentials = z.strictObject({
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  password,
});
const encode = (value: string) =>
  hash(value, { memoryCost: 19456, timeCost: 3, parallelism: 1 });
const denied = () =>
  new Failure(401, "INVALID_CREDENTIALS", "用户名或密码错误");
export const lifetime = 7 * 24 * 3600;
export const needsSetup = () => !repo.owner();
export function rateLimit() {
  let reset = 0,
    count = 0;
  return () => {
    const now = Date.now();
    if (now >= reset) {
      reset = now + 60000;
      count = 0;
    }
    if (++count > 10)
      throw new Failure(429, "RATE_LIMIT", "尝试过于频繁，请稍后再试");
  };
}
const limitLogin = rateLimit(),
  limitSetup = rateLimit(),
  limitPassword = rateLimit();
export async function setup(input: unknown) {
  if (!needsSetup()) throw new Failure(409, "ALREADY_SETUP", "管理员已存在");
  limitSetup();
  const { username, password, code } = credentials
    .extend({ code: z.string() })
    .parse(input);
  if (!validCode(code))
    throw new Failure(403, "INVALID_CODE", "初始化码无效或已过期");
  const passwordHash = await encode(password);
  const now = Date.now();
  if (
    !repo.insertOwner({
      id: crypto.randomUUID(),
      username,
      passwordHash,
      displayName: username,
      createdAt: now,
      updatedAt: now,
    })
  )
    throw new Failure(409, "ALREADY_SETUP", "管理员已存在");
}
export async function login(input: unknown) {
  limitLogin();
  const data = credentials.parse(input);
  const user = repo.owner();
  if (
    !user ||
    !(await verify(user.passwordHash, data.password)) ||
    user.username !== data.username
  )
    throw denied();
  const token = randomToken(),
    now = Date.now();
  if (
    !repo.addSession(
      {
        id: crypto.randomUUID(),
        userId: user.id,
        tokenHash: digest(token),
        createdAt: now,
        expiresAt: now + lifetime * 1000,
        lastSeenAt: now,
      },
      user.passwordHash,
    )
  )
    throw denied();
  return token;
}
export function current(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  return repo.activeSession(digest(token));
}
export function requireSession(token?: string) {
  const session = current(token);
  if (!session) throw new Failure(401, "UNAUTHORIZED", "请重新登录");
  return session;
}
type Session = ReturnType<typeof requireSession>;
export const list = (session: Session) =>
  repo
    .list(session.userId)
    .map((row) => ({ ...row, current: row.id === session.id }));
export function revoke(session: Session, id: string) {
  if (!repo.revoke(session.userId, z.uuid().parse(id)))
    throw new Failure(404, "NOT_FOUND", "会话不存在");
}
export async function changePassword(input: unknown) {
  limitPassword();
  const data = z
    .strictObject({ currentPassword: password, newPassword: password })
    .parse(input);
  const user = repo.owner();
  if (!user || !(await verify(user.passwordHash, data.currentPassword)))
    throw denied();
  if (!repo.changePassword(user.passwordHash, await encode(data.newPassword)))
    throw denied();
}
