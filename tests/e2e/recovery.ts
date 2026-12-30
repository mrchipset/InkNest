import { test, expect, type Page } from "@playwright/test";
export async function checkRecovery(
  page: Page,
  origin: string,
  password: string,
  fill: (pass: string) => Promise<void>,
) {
  await test.step("pause traffic and switch to a verified backup", async () => {
    const api = page.context().request,
      headers = { origin, "x-cms-request": "1" };
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true });
    expect(
      (
        await api.post("/api/v1/backup", { data: { action: "create" } })
      ).status(),
    ).toBe(403);
    await page.goto("/admin/maintenance");
    await btn("创建备份").click();
    await expect(page.getByText("备份已创建并校验")).toBeVisible({
      timeout: 20000,
    });
    await btn("校验").click();
    await expect(page.getByText("文件、数据库和媒体校验通过")).toBeVisible();
    await expect(btn("恢复")).toBeDisabled();
    const result = await api.post("/api/v1/posts", {
      headers,
      data: { title: "after snapshot" },
    });
    expect(result.ok()).toBeTruthy();
    const post = (await result.json()).data;
    page.once("dialog", (d) => d.accept());
    await btn("进入维护模式").click();
    await expect(btn("退出维护模式")).toBeVisible();
    for (const path of [
      "/",
      "/series",
      "/llms.txt",
      "/api/v1/posts",
      "/api/v1/agent/me",
    ]) {
      const r = await api.get(path);
      expect(r.status(), path).toBe(503);
      expect(r.headers()["retry-after"]).toBeTruthy();
    }
    expect((await api.get("/api/v1/system/health")).status()).toBe(200);
    expect((await api.get("/api/v1/system/logs")).status()).toBe(200);
    expect((await api.get("/api/v1/system/diagnostics")).status()).toBe(200);
    expect(
      (
        await api.patch("/api/v1/settings", {
          headers,
          data: { timezone: null, uploadBytes: null, keep: 0 },
        })
      ).status(),
    ).toBe(503);
    expect(
      (
        await api.post("/api/v1/posts", { headers, data: { title: "blocked" } })
      ).status(),
    ).toBe(503);
    await page.reload();
    await btn("恢复").click();
    await page.getByLabel("当前管理员密码").fill(password);
    await btn("确认恢复并重新登录").click();
    await expect(page.getByRole("heading", { name: "管理员登录" })).toBeVisible(
      { timeout: 30000 },
    );
    expect((await api.get("/api/v1/backup")).status()).toBe(401);
    expect((await api.get("/series")).status()).toBe(200);
    expect((await api.get("/series/1.md")).status()).toBe(200);
    await fill(password);
    await expect(page.getByRole("heading", { name: "访问概览" })).toBeVisible();
    expect((await api.get("/api/v1/posts/" + post.id)).status()).toBe(404);
    await page.goto("/admin/maintenance");
    await expect(page.getByText(/恢复前备份 ·/)).toBeVisible();
  });
}
