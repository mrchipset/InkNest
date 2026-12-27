import { checkEditor } from "./editor";
import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from "@playwright/test";

export async function checkContent(
  page: Page,
  guest: APIRequestContext,
  origin: string,
) {
  const api = page.context().request;
  const headers = { origin, "x-cms-request": "1" };
  const prefix = "/api/v1/posts";
  const path = "/archives/1/";
  await test.step("create draft, assign terms and preview", async () => {
    expect((await guest.get(prefix)).status()).toBe(401);
    await page.getByRole("link", { name: "内容管理" }).click();
    await page.getByRole("link", { name: "新建内容" }).click();
    await page.getByLabel("标题", { exact: true }).fill("初稿");
    await page.getByLabel("可见性").selectOption("public");
    await page
      .getByLabel("正文", { exact: true })
      .fill("一段文字\n<script>plain text</script>");
    for (const label of ["分类", "标签"]) {
      await page.getByLabel("新建" + label).fill("测试" + label);
      await page.getByRole("button", { name: "添加" + label }).click();
      await expect(page.getByLabel("测试" + label)).toBeChecked();
    }
    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.getByText("草稿 · #1")).toBeVisible();
    const preview = page.getByText("预览已保存内容");
    const url = (await preview.getAttribute("href"))!;
    expect((await guest.get(url, { maxRedirects: 0 })).status()).toBe(307);
    const html = await (await api.get(url)).text();
    expect(html).toContain("初稿");
    expect(html).not.toContain("<script>plain text</script>");
    expect((await guest.get(path, { maxRedirects: 0 })).status()).toBe(404);
  });
  await test.step("publish and change metadata without changing canonical", async () => {
    await page.getByRole("button", { name: "发布", exact: true }).click();
    await expect(page.getByText("已发布 · #1")).toBeVisible();
    for (const link of [path, "/archives/1"]) {
      const response = await guest.get(link, { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain('rel="canonical" href="' + origin + path + '"');
      expect(html).toContain("测试分类");
      expect(html).toContain("测试标签");
    }
    await page.getByLabel("标题", { exact: true }).fill("改名后");
    await page.getByLabel("别名").fill("changed");
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH");
    await page.getByText("保存修改").click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByText("保存修改")).toBeEnabled();
    const response = await guest.get("/api/v1/public/posts/1");
    expect((await response.json()).data).toMatchObject({
      title: "改名后",
      slug: "changed",
      canonicalUrl: origin + path,
    });
    expect(await (await guest.get("/")).text()).toContain("改名后");
    await test.step("customize the public site and browse on mobile", async () => {
      expect(
        (
          await guest.patch("/api/v1/appearance", { headers, data: {} })
        ).status(),
      ).toBe(401);
      const reader = await page.context().newPage();
      try {
        await reader.goto("/admin/appearance");
        await reader.getByLabel("站点名称").fill("Test Nest");
        await reader.getByText("保存外观").click();
        await expect(reader.getByRole("status")).toHaveText("外观设置已保存");
        await reader.setViewportSize({ width: 390, height: 844 });
        await reader.goto("/");
        await expect(reader.locator(".ink-brand")).toHaveText("Test Nest");
        const mode = reader.locator(".ink-actions button");
        await mode.click();
        await mode.click();
        await reader.reload();
        await expect(mode).toHaveAttribute("data-mode", "dark");
        await mode.click();
        await expect(mode).toHaveAttribute("data-mode", "system");
        await reader.getByLabel("搜索文章").click();
        await reader.getByLabel("关键词").fill("一段文字");
        await reader.getByRole("button", { name: "搜索" }).click();
        await reader.getByRole("link", { name: "改名后" }).click();
        await expect(reader.locator(".reading h1")).toHaveText("改名后");
        expect(
          await reader.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(390);
        await reader.locator(".reading .ink-meta a").first().click();
        await expect(reader.locator(".ink-entry h3")).toHaveText("改名后");
      } finally {
        await reader.close();
      }
    });
    await page.getByText("撤回草稿").click();
    await expect(page.getByText("草稿 · #1")).toBeVisible();
    expect((await guest.get(path)).status()).toBe(404);
  });
  await test.step("private notes stay out of HTML, API and metadata", async () => {
    const secret = "internal-only-" + crypto.randomUUID();
    const result = await api.post(prefix, {
      headers,
      data: {
        type: "note",
        title: secret,
        seoTitle: secret,
        contentJson: [{ type: "paragraph", content: secret }],
      },
    });
    expect(result.status()).toBe(200);
    const { id, publicId, version } = (await result.json()).data;
    expect(
      (
        await api.post(prefix + "/" + id + "/publish", {
          headers,
          data: { version },
        })
      ).status(),
    ).toBe(200);
    for (const url of [
      "/archives/" + publicId + "/",
      "/api/v1/public/posts/" + publicId,
      "/",
      "/api/v1/public/posts",
    ]) {
      const response = await guest.get(url, { maxRedirects: 0 });
      expect(response.status()).toBe(
        url === "/" || url.endsWith("posts") ? 200 : 404,
      );
      expect(await response.text()).not.toContain(secret);
    }
  });
  await checkEditor(page, guest, origin);
  await page.goto("/admin");
}
