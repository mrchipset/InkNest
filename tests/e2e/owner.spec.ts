import { checkAccessibility } from "./accessibility";
import { checkAgents } from "./agents";
import { checkReading } from "./reading";
import { checkSeries } from "./series";
import { checkRecovery } from "./recovery";
import { checkOperations } from "./operations";
import { checkPages } from "./pages";
import { checkContent } from "./content";
import { test, expect } from "@playwright/test";
import { createHmac, randomBytes } from "node:crypto";
test("owner authentication, publication, permalink stability and private access", async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(300000);
  page.setDefaultTimeout(12000);
  const prefix = "/api/v1/auth/";
  const headers = { origin: baseURL!, "x-cms-request": "1" };
  const username = "owner",
    password = randomBytes(18).toString("hex");
  const issued = Date.now();
  const code =
    issued +
    "." +
    createHmac("sha256", process.env.TEST_SECRET!)
      .update("setup:" + issued)
      .digest("hex");
  const data = { username, password };
  expect((await request.get(prefix + "me")).status()).toBe(401);
  expect(
    (
      await request.post(prefix + "setup", {
        headers: { ...headers, origin: "https://invalid.example" },
        data: { ...data, code },
      })
    ).status(),
  ).toBe(403);
  expect(
    (await request.post(prefix + "setup", { headers, data })).status(),
  ).toBe(422);
  await page.goto("/admin");
  await page.getByLabel("初始化码").fill(code);
  async function fill(pass: string) {
    await page.getByLabel("用户名").fill(username);
    await page.getByLabel("密码").fill(pass);
    await page.locator("form").getByRole("button").click();
  }
  await fill(password);
  await expect(page.locator("main").getByRole("status")).toBeVisible();
  expect(
    (
      await request.post(prefix + "setup", { headers, data: { ...data, code } })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.post(prefix + "login", {
        headers,
        data: { username, password: password + "x" },
      })
    ).status(),
  ).toBe(401);
  expect(
    (await request.post(prefix + "login", { headers, data })).ok(),
  ).toBeTruthy();
  await fill(password);
  await expect(page.getByRole("heading", { name: "访问概览" })).toBeVisible();
  await page.getByRole("link", { name: "账号与会话" }).click();
  await expect(page.getByText("当前会话", { exact: false })).toBeVisible();
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "cms_session",
  );
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(page.getByRole("button", { name: "撤销" })).toHaveCount(0);
  expect((await request.get(prefix + "me")).status()).toBe(401);
  const api = page.context().request;
  expect(
    (
      await api.post(prefix + "logout", { headers: { origin: baseURL! } })
    ).status(),
  ).toBe(403);
  expect((await api.get(prefix + "me")).status()).toBe(200);
  const newPassword = password + "2";
  expect(
    (
      await api.post(prefix + "password", {
        headers,
        data: { currentPassword: password, newPassword },
      })
    ).status(),
  ).toBe(200);
  expect((await api.get(prefix + "me")).status()).toBe(401);
  expect(
    (
      await request.get(prefix + "me", {
        headers: { cookie: "cms_session=" + cookie!.value },
      })
    ).status(),
  ).toBe(401);
  await page.reload();
  await fill(newPassword);
  await expect(page.getByRole("heading", { name: "访问概览" })).toBeVisible();
  await checkContent(page, request, baseURL!);
  await checkPages(page, request, baseURL!);
  await checkAgents(page, request, baseURL!);
  await checkReading(page, baseURL!);
  await checkSeries(page, baseURL!);
  await checkAccessibility(page);
  await checkOperations(page, baseURL!);
  await checkRecovery(page, baseURL!, newPassword, fill);
  // Exercise throttling after the last required sign-in. Earlier attempts
  // may have expired while the editor and recovery tests were running.
  let rejected = 0;
  for (; rejected <= 10; rejected++) {
    const status = (
      await request.post(prefix + "login", { headers, data })
    ).status();
    if (status === 429) break;
    expect(status).toBe(401);
  }
  expect(rejected).toBeGreaterThanOrEqual(5);
  expect(rejected).toBeLessThanOrEqual(10);
  await page.goto("/admin/account");
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page.getByRole("heading", { name: "管理员登录" })).toBeVisible();
  expect((await api.get(prefix + "me")).status()).toBe(401);
  for (const path of ["settings", "system/diagnostics", "system/logs"])
    expect((await api.get("/api/v1/" + path)).status()).toBe(401);
});
