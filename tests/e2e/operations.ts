import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
export async function checkOperations(page: Page, origin: string) {
  await test.step("apply operational settings, schedule without reader traffic and export a diagnostic report", async () => {
    const api = page.context().request,
      headers = { origin, "x-cms-request": "1" };
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    expect((await api.patch("/api/v1/settings", { data: {} })).status()).toBe(
      403,
    );
    expect(
      (
        await api.patch("/api/v1/settings", {
          headers,
          data: { timezone: "no/such-zone", uploadBytes: null, keep: 0 },
        })
      ).status(),
    ).toBe(422);
    await page.goto("/admin/system");
    await page.getByLabel("站点时区").fill("Asia/Shanghai");
    await button("保存系统设置").click();
    await expect(page.getByText("系统设置已保存")).toBeVisible();
    await button("运行检查").click();
    await expect(page.getByText("数据库完整性")).toBeVisible();
    const downloading = page.waitForEvent("download");
    await button("下载诊断报告").click();
    const download = await downloading;
    const report = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(report).toMatchObject({
      timezone: "Asia/Shanghai",
      database: { ok: true },
    });
    expect(JSON.stringify(report)).not.toContain(process.env.TEST_SECRET!);
    await button("读取日志").click();
    await expect(page.locator(".ops ol")).toContainText("设置保存");
    const res = await api.post("/api/v1/posts", {
      headers,
      data: { title: "定时测试", visibility: "public" },
    });
    const post = (await res.json()).data;
    await page.goto("/admin/posts/" + post.id);
    await page.getByText("定时发布", { exact: true }).click();
    const input = page.getByLabel("发布时间（Asia/Shanghai）");
    await input.fill("2099-01-02T08:30");
    await button("确认定时发布").click();
    await expect(
      page.locator("summary").filter({ hasText: "2099-01-02" }),
    ).toBeVisible();
    const read = async () =>
      (await (await api.get("/api/v1/posts/" + post.id)).json()).data;
    expect((await read()).scheduledAt).toBe(Date.parse("2099-01-02T00:30:00Z"));
    await button("取消定时").click();
    await expect(button("取消定时")).toHaveCount(0);
    const draft = await read();
    expect(draft.status).toBe("draft");
    await page.goto("about:blank");
    const scheduledAt = Date.now() + 2500;
    expect(
      (
        await api.post("/api/v1/posts/" + post.id + "/schedule", {
          headers,
          data: { version: draft.version, scheduledAt },
        })
      ).ok(),
    ).toBe(true);
    // This endpoint reads only the event file. Article GETs would trigger lazy publication.
    await expect
      .poll(
        async () => {
          const events = (await (await api.get("/api/v1/system/logs")).json())
            .data;
          return events.some(
            (e: { event: string; time: number }) =>
              e.event === "published" && e.time >= scheduledAt,
          );
        },
        { timeout: 30000, intervals: [3000, 3000] },
      )
      .toBe(true);
    expect((await read()).publishedAt).toBe(scheduledAt);
  });
}
