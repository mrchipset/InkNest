import pathTools from "node:path";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { checkEditor } from "./editor";
import { checkAnalytics } from "./analytics";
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
    expect((await api.get("/archives/1.md")).status()).toBe(404);
  });
  await test.step("publish and change metadata without changing canonical", async () => {
    await page.getByRole("button", { name: "发布", exact: true }).click();
    await expect(page.getByText("已发布 · #1")).toBeVisible();
    const md = await guest.get("/archives/1.md", { maxRedirects: 0 });
    expect(md.status()).toBe(200);
    expect(md.headers()["content-type"]).toContain("text/markdown");
    expect(md.headers()["cache-control"]).toContain("no-store");
    expect(await md.text()).toContain("一段文字");
    expect(await (await guest.get("/llms.txt")).text()).toContain(
      origin + "/archives/1.md",
    );
    expect(await (await guest.get("/robots.txt")).text()).toContain(
      origin + "/sitemap.xml",
    );
    for (const url of ["/rss.xml", "/sitemap.xml"]) {
      const xml = await (await guest.get(url)).text();
      expect(xml).toContain(origin + path);
      expect(
        await page.evaluate(
          (source) =>
            new DOMParser()
              .parseFromString(source, "application/xml")
              .querySelector("parsererror")?.textContent ?? "",
          xml,
        ),
      ).toBe("");
    }
    for (const url of ["/feed", "/feed/", "/api/v1/public/feed.xml"]) {
      const redirect = await guest.get(url, { maxRedirects: 0 });
      expect(redirect.status()).toBe(308);
      expect(redirect.headers().location).toContain("/rss.xml");
    }
    for (const link of [path, "/archives/1"]) {
      const response = await guest.get(link, { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain('rel="canonical" href="' + origin + path + '"');
      expect(html).toContain("测试分类");
      expect(html).toContain("测试标签");
      expect(html).toContain('type="text/markdown"');
      expect(html).toContain('property="og:title"');
      expect(html).toContain("application/ld+json");
    }
    await page.getByLabel("标题", { exact: true }).fill("改名后");
    await page.getByLabel("别名").fill("changed");
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH");
    await page.getByText("保存修改").click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByText("保存修改")).toBeEnabled();
    expect(await (await guest.get("/archives/1.md")).text()).toContain(
      "改名后",
    );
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
        await reader.getByLabel("ICP备案号").fill("京ICP备12345678号-1");
        await reader
          .getByLabel("公安备案号")
          .fill("京公网安备 11000000000000 号");
        await reader.getByText("保存外观").click();
        await expect(reader.getByRole("status")).toHaveText("外观设置已保存");
        await reader.setViewportSize({ width: 390, height: 844 });
        await reader.goto("/");
        await expect(reader.locator(".ink-brand")).toHaveText("Test Nest");
        const filings = reader.locator(".ink-filings");
        await expect(filings.getByText("京ICP备12345678号-1")).toHaveAttribute(
          "href",
          "https://beian.miit.gov.cn/",
        );
        await expect(
          filings.getByText("京公网安备 11000000000000 号"),
        ).toHaveAttribute(
          "href",
          "https://beian.mps.gov.cn/#/query/webSearch?code=11000000000000",
        );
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
        await reader.goto("/admin/appearance");
        await expect(reader.getByLabel("ICP备案号")).toHaveValue(
          "京ICP备12345678号-1",
        );
        await reader.getByLabel("ICP备案号").fill("");
        await reader.getByLabel("公安备案号").fill("");
        await reader.getByText("保存外观").click();
        await expect(reader.getByRole("status")).toHaveText("外观设置已保存");
        await reader.goto("/");
        await expect(filings).toHaveCount(0);
      } finally {
        await reader.close();
      }
    });
    await checkAnalytics(page, origin);
    await page.getByText("撤回草稿").click();
    await expect(page.getByText("草稿 · #1")).toBeVisible();
    expect((await guest.get(path)).status()).toBe(404);
    expect(
      (await (await api.get("/api/v1/analytics/top-posts")).json()).data,
    ).toEqual([]);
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
    ).toBe(422);
    for (const url of [
      "/collections",
      "/api/v1/public/collections",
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
  await test.step("create a private target, navigate backlinks, search and curate collections", async () => {
    for (const endpoint of [
      "knowledge/search",
      "knowledge/unresolved",
      "knowledge/tree",
      "knowledge/graph",
      "collections",
    ]) {
      expect((await guest.get("/api/v1/" + endpoint)).status()).toBe(401);
    }
    expect(
      (
        await guest.post("/api/v1/knowledge/reindex", { headers, data: {} })
      ).status(),
    ).toBe(401);
    const source = await api.post(prefix, {
      headers,
      data: {
        title: "知识来源",
        type: "note",
        contentJson: [
          { type: "paragraph", content: "请参考 [[测试知识目标|参考]]" },
        ],
      },
    });
    const { id } = (await source.json()).data;
    await page.goto("/admin/knowledge");
    await page.getByRole("link", { name: "未解析链接" }).click();
    await page
      .locator(".kb-row")
      .filter({ hasText: "测试知识目标" })
      .getByText("创建私密笔记")
      .click();
    await expect(page.getByLabel("标题", { exact: true })).toHaveValue(
      "测试知识目标",
    );
    await expect(page.getByLabel("可见性")).toBeDisabled();
    await page
      .getByLabel("正文", { exact: true })
      .fill("仅供内部回顾的读书卡片");
    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.locator(".kb-links")).toContainText("知识来源");
    await expect(page.getByRole("button", { name: /发布/ })).toHaveCount(0);
    await page.getByText("查看关系图").click();
    await expect(page.locator(".kb-map svg a")).toHaveCount(2);
    await page.goto("/admin/posts/" + id + "/preview");
    await expect(
      page.getByRole("link", { name: "参考", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "参考", exact: true }).hover();
    await expect(page.getByRole("tooltip")).toContainText("读书卡片");
    await page.goto("/admin/knowledge");
    await page.getByLabel("知识库关键词").fill("读书卡片");
    await page.getByRole("button", { name: "搜索" }).click();
    await expect(page.locator(".kb-row")).toHaveCount(1);
    await expect(page.locator(".kb-row")).toContainText("测试知识目标");
    expect(
      await (
        await guest.get("/search?q=" + encodeURIComponent("读书卡片"))
      ).text(),
    ).not.toContain("测试知识目标");
    await page.getByRole("link", { name: "集合", exact: true }).click();
    await page.getByLabel("集合名称", { exact: true }).fill("知识库示例");
    await page.getByLabel("集合别名").fill("demo-set");
    await page.getByRole("button", { name: "创建集合" }).click();
    await page.getByLabel("查找集合成员").fill("测试知识目标");
    await page.getByRole("button", { name: "查找", exact: true }).click();
    await page
      .locator(".kb-manage .kb-row")
      .filter({ hasText: "测试知识目标" })
      .getByRole("button", { name: "添加", exact: true })
      .click();
    await page.getByRole("button", { name: "保存成员" }).click();
    await expect(page.getByRole("status")).toHaveText("成员顺序已保存");
    await page.reload();
    await expect(page.locator(".kb-manage ol")).toContainText("测试知识目标");
    expect(
      (await guest.get("/api/v1/public/collections/demo-set")).status(),
    ).toBe(404);
  });
  await test.step("complete wiki references and exchange private Markdown", async () => {
    await page.goto("/admin/posts/new?note=");
    const editor = page.getByLabel("正文", { exact: true });
    await editor.click();
    await page.keyboard.insertText("[[测试知识目标");
    await expect(page.getByRole("listbox", { name: "笔记链接" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(editor).toContainText(/\[\[#\d+\|测试知识目标\]\]/);
    await page.getByLabel("标题", { exact: true }).fill("补全笔记");
    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.locator(".kb-links")).toContainText("测试知识目标");
    await page.goto("/admin/knowledge?view=transfer");
    await page.getByLabel("批量选择 Markdown 文件").setInputFiles(
      ["Alpha", "Beta"].map((name) => ({
        name: name + ".md",
        mimeType: "text/markdown",
        buffer: Buffer.from(name === "Alpha" ? "[[Beta|参考]]" : "测试正文"),
      })),
    );
    await expect(page.getByRole("status")).toContainText("已导入 2 篇", {
      timeout: 15000,
    });
    const vault = test.info().outputPath("Vault");
    for (const [sub, file, body] of [
      ["Books", "Reading.md", "[[../Notes/Private.md|原文]]"],
      ["Notes", "Private.md", "Vault 目录测试"],
      [".obsidian", "Hidden.md", "不导入配置"],
    ]) {
      await mkdir(pathTools.join(vault, sub), { recursive: true });
      await writeFile(pathTools.join(vault, sub, file), body);
    }
    await page.bringToFront();
    await page.getByLabel("导入 Obsidian Vault 目录").setInputFiles(vault);
    await expect(page.getByText(/将导入 2 篇私密笔记/)).toBeVisible();
    await page.getByRole("button", { name: "确认导入目录" }).click();
    await expect(page.getByRole("status")).toContainText(
      "已导入 2 篇，跳过 0 篇",
      { timeout: 15000 },
    );
    const download = page.waitForEvent("download");
    await page.getByText("导出全部笔记 ZIP").click();
    const zip = unzipSync(await readFile(await (await download).path()));
    expect(strFromU8(zip["Books/Reading.md"])).toContain(
      "[[Notes/Private|原文]]",
    );
    expect(Object.keys(zip).some((s) => s.includes("Hidden"))).toBe(false);
    expect(strFromU8(zip["Alpha.md"])).toContain("[[Beta|参考]]");
    expect(strFromU8(zip["补全笔记.md"])).toContain("测试知识目标");
    await page.getByRole("link", { name: "全局图谱" }).click();
    await expect(page.locator(".kb-map ol")).toContainText("Alpha");
    await page.getByRole("link", { name: "笔记目录" }).click();
    await expect(page.locator(".kb-folder").first()).toContainText("Beta");
    const source = page.locator(".kb-row").filter({ hasText: "Beta" });
    const target = page.locator("summary").filter({ hasText: "Books" });
    await source.dragTo(target);
    await expect(page.getByRole("status")).toHaveText("目录已更新");
    await page.reload();
    await expect(
      page.locator(".kb-folder").filter({
        has: page.locator(":scope > summary", { hasText: "Books" }),
      }),
    ).toContainText("Beta");
  });
  await page.goto("/admin");
}
