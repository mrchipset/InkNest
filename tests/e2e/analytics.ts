import { test, expect, type Page } from "@playwright/test";
export async function checkAnalytics(editor: Page, origin: string) {
  await test.step("verify visitor analytics, bot routing and owner controls", async () => {
    const admin = await editor.context().newPage();
    const owner = admin.context().request;
    const browser = await editor
      .context()
      .browser()!
      .newContext({
        baseURL: origin,
        userAgent:
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/135.0.0.0 Safari/537.36",
      });
    const guest = browser.request;
    const path = "/api/v1/analytics/";
    const overview = async () =>
      (await (await owner.get(path + "overview")).json()).data.today;
    const headers = { origin, "x-cms-request": "1" };
    try {
      expect((await guest.get(path + "overview")).status()).toBe(401);
      expect(
        (
          await guest.patch(path + "settings", {
            headers,
            data: { enabled: false, retentionDays: 30 },
          })
        ).status(),
      ).toBe(401);
      expect((await owner.post(path + "retention/run")).status()).toBe(403);
      expect((await owner.get(path + "trends?days=2")).status()).toBe(422);
      const before = await overview();
      const reader = await browser.newPage();
      const sent = reader.waitForResponse(
        (r) => r.url().endsWith(path + "collect"),
        { timeout: 10000 },
      );
      await reader.goto("/archives/1/", {
        referer: "https://ref.example.org/story?token=redacted",
      });
      expect((await sent).status()).toBe(200);
      const home = reader.waitForResponse(
        (r) => r.url().endsWith(path + "collect"),
        { timeout: 10000 },
      );
      await reader.goto("/");
      expect((await home).status()).toBe(200);
      await guest.get("/archives/1.md", {
        headers: { "user-agent": "GPTBot/1.0" },
      });
      await guest.get("/llms.txt", { headers: { "user-agent": "ClaudeBot" } });
      await guest.get("/archives/1/", {
        headers: { "user-agent": "Googlebot" },
      });
      await expect
        .poll(overview)
        .toMatchObject({
          pv: before.pv + 2,
          uv: before.uv + 1,
          agents: before.agents + 2,
          crawlers: before.crawlers + 1,
          markdown: before.markdown + 1,
          index: before.index + 1,
        });
      await admin.goto("/admin");
      await expect(
        admin.getByRole("heading", { name: "访问概览" }),
      ).toBeVisible();
      await expect(admin.getByText("ref.example.org")).toBeVisible();
      await expect(admin.getByRole("link", { name: "改名后" })).toHaveCount(2);
      await admin.getByRole("link", { name: "30 天", exact: true }).click();
      await expect(
        admin.getByRole("link", { name: "30 天", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await admin.getByRole("button", { name: "内容格式" }).click();
      await expect(admin.getByLabel("查看每日数据")).toHaveAttribute(
        "max",
        "29",
      );
      await admin.screenshot({
        path: test.info().outputPath("dashboard.png"),
        fullPage: true,
      });
      await admin.setViewportSize({ width: 390, height: 844 });
      await expect
        .poll(() => admin.evaluate(() => document.documentElement.scrollWidth))
        .toBe(390);
      await admin.getByText("统计设置与数据保留").click();
      await admin.getByLabel("启用访问统计").uncheck();
      await admin.getByRole("button", { name: "保存设置" }).click();
      await expect(admin.getByText("已暂停")).toBeVisible();
      const paused = await overview();
      await guest.post(path + "collect", {
        headers,
        data: { target: "/", visitor: crypto.randomUUID() },
      });
      expect(await overview()).toEqual(paused);
      admin.once("dialog", (d) => d.accept());
      await admin.getByRole("button", { name: "清理过期记录" }).click();
      await expect(admin.getByRole("status")).toContainText("已清理");
      await admin.getByLabel("启用访问统计").check();
      await admin.getByRole("button", { name: "保存设置" }).click();
      await expect(admin.getByText("采集中")).toBeVisible();
    } finally {
      await browser.close();
      await admin.close();
    }
  });
}
