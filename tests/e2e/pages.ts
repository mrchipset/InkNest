import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
export async function checkPages(
  page: Page,
  guest: APIRequestContext,
  origin: string,
) {
  await test.step("publish and order standalone pages without exposing drafts", async () => {
    const headers = { origin, "x-cms-request": "1" };
    const api = page.context().request;
    expect(
      (await guest.put("/api/v1/pages/order", { headers, data: {} })).status(),
    ).toBe(401);
    await page.getByRole("link", { name: "页面管理" }).click();
    await page.getByRole("link", { name: "新建页面" }).click();
    await expect(page.getByLabel("内容类型")).toHaveValue("page");
    await page.getByLabel("可见性").selectOption("public");
    await page.getByLabel("页面别名").fill("studio");
    await page.getByLabel("页面模板").selectOption("profile");
    await page.getByLabel("加入顶部导航").check();
    await page.getByLabel("正文", { exact: true }).fill("独立页面正文");
    await page.getByLabel("标题", { exact: true }).fill("工作室简介");
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/v1/posts") && r.request().method() === "POST",
      { timeout: 12000 },
    );
    await page.getByRole("button", { name: "保存草稿" }).click();
    const { id, publicId } = (await (await saved).json()).data;
    expect((await guest.get("/studio")).status()).toBe(404);
    await page.getByRole("button", { name: "发布", exact: true }).click();
    await expect(
      page.getByText("已发布 · #" + publicId, { exact: true }),
    ).toBeVisible();
    for (const url of ["/studio", "/archives/" + publicId + "/"]) {
      await page.goto(url);
      await expect(
        page.locator('link[rel="alternate"][type="text/markdown"]'),
      ).toHaveAttribute("href", origin + "/archives/" + publicId + ".md");
      await expect(page.locator("main.ink-page-profile")).toContainText(
        "独立页面正文",
      );
      await expect(
        page.locator(".ink-back,.ink-meta,.ink-keywords"),
      ).toHaveCount(0);
      await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
        "href",
        origin + "/studio",
      );
      await expect(
        page
          .getByRole("navigation", { name: "站点导航" })
          .getByRole("link", { name: "工作室简介" }),
      ).toHaveAttribute("aria-current", "page");
    }
    await page.goto("/admin/posts");
    const md = "/archives/" + publicId + ".md";
    expect(await (await guest.get(md)).text()).toContain(origin + "/studio");
    expect(await (await guest.get("/llms.txt")).text()).toContain(origin + md);
    expect(await (await guest.get("/sitemap.xml")).text()).toContain(
      origin + "/studio",
    );
    expect(await (await guest.get("/rss.xml")).text()).not.toContain(
      "工作室简介",
    );
    await expect(page.getByText("工作室简介")).toHaveCount(0);
    const other = await api.post("/api/v1/posts", {
      headers,
      data: {
        type: "page",
        title: "项目目录",
        slug: "项目",
        pageNav: true,
        pageTemplate: "wide",
        visibility: "public",
      },
    });
    const second = (await other.json()).data;
    expect(
      (
        await api.post("/api/v1/posts/" + second.id + "/publish", {
          headers,
          data: { version: 1 },
        })
      ).ok(),
    ).toBe(true);
    await page.goto("/admin/pages");
    const items = page.locator(".bulk article");
    await expect(items).toHaveCount(2);
    await items.nth(1).dragTo(items.first());
    await expect(page.getByRole("status")).toHaveText("顺序已保存");
    await page.reload();
    await expect(items.first()).toContainText("项目目录");
    await page.goto("/项目");
    expect(
      (await guest.get("/archives/" + second.publicId + ".md")).status(),
    ).toBe(200);
    await expect(page.locator(".ink-page-wide")).toBeVisible();
    const menu = page.getByRole("navigation", { name: "站点导航" });
    await expect(menu).toHaveText(/项目目录\s*工作室简介/);
    expect(
      (
        await api.post("/api/v1/posts/" + id + "/unpublish", {
          headers,
          data: { version: 2 },
        })
      ).ok(),
    ).toBe(true);
    expect((await guest.get("/studio")).status()).toBe(404);
    await page.goto("/");
    expect((await api.get(md)).status()).toBe(404);
    expect(await (await guest.get("/llms.txt")).text()).not.toContain(
      origin + md,
    );
    expect(await (await guest.get("/sitemap.xml")).text()).not.toContain(
      origin + "/studio",
    );
    await expect(menu.getByRole("link", { name: "工作室简介" })).toHaveCount(0);
  });
}
