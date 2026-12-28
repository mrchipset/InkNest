import { expect, test, type Page } from "@playwright/test";
export async function checkSeries(page: Page, origin: string) {
  await test.step("curate a series and resume the next public chapter", async () => {
    const api = page.context().request,
      headers = { origin, "x-cms-request": "1" };
    for (const title of ["入门实战", "进阶实战", "隐藏实战"]) {
      const response = await api.post("/api/v1/posts", {
        headers,
        data: { title, visibility: "public" },
      });
      expect(response.ok()).toBeTruthy();
      const p = (await response.json()).data;
      if (title !== "隐藏实战")
        expect(
          (
            await api.post("/api/v1/posts/" + p.id + "/publish", {
              headers,
              data: { version: 1 },
            })
          ).ok(),
        ).toBeTruthy();
    }
    await page.goto("/admin/series");
    await page.getByLabel("专栏名称").fill("嵌入式实战");
    await page.getByLabel("简介").fill("从开发板到调试工具");
    await page.getByLabel("公开专栏").check();
    await page.getByLabel("首页推荐").check();
    for (const title of ["进阶实战", "入门实战", "隐藏实战"]) {
      await page
        .locator(".series-matches .series-row")
        .filter({ hasText: title })
        .getByText("加入")
        .click();
    }
    await page.getByLabel("上移第2章").click();
    await page.getByRole("button", { name: "保存专栏" }).click();
    await page.waitForURL(/series\?id=\d+/);
    const id = new URL(page.url()).searchParams.get("id");
    await page.getByLabel("简介").fill("实战教程修订版");
    await page.getByRole("button", { name: "保存专栏" }).click();
    await expect(page.getByLabel("简介")).toBeEnabled();
    await page.goto("/");
    await page.locator(".series-grid").getByText("嵌入式实战").click();
    await expect(page.getByText("实战教程修订版")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "嵌入式实战" }),
    ).toBeVisible();
    await expect(page.locator(".series-reader li")).toHaveCount(2);
    const md = await api.get("/series/" + id + ".md");
    expect(md.headers()["content-type"]).toContain("text/markdown");
    const text = await md.text();
    expect(text).toMatch(/入门实战[\s\S]+进阶实战/);
    expect(text).not.toContain("隐藏实战");
    await page.getByText("开始阅读 →").click();
    await expect(page.locator("h1").first()).toContainText("入门实战");
    await page.getByText("标记本章已读").click();
    await page.getByText("下一章 →").click();
    await expect(page.locator("h1").first()).toContainText("进阶实战");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/series/" + id);
    await expect(page.getByText("已读 1 / 2")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByText("继续阅读 →").click();
    await expect(page.locator("h1").first()).toContainText("进阶实战");
    await page.setViewportSize({ width: 1280, height: 840 });
  });
}
