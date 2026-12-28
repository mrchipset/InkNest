import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
export async function checkReading(page: Page, origin: string) {
  await test.step("read, navigate, copy and print a technical article", async () => {
    const api = page.context().request,
      headers = { origin, "x-cms-request": "1" };
    const buffer = await sharp({
      create: { width: 900, height: 350, channels: 3, background: "#238770" },
    })
      .png()
      .toBuffer();
    const pic = await api.post("/api/v1/media/upload", {
      headers,
      multipart: { file: { name: "photo.png", mimeType: "image/png", buffer } },
    });
    const { url } = (await pic.json()).data;
    const cell = (text: string) => [{ type: "text", text, styles: {} }];
    const code = (language: string, content: string) => ({
      type: "codeBlock",
      props: { language },
      content,
    });
    const photo = (caption: string) => ({
      type: "image",
      props: { caption, url },
    });
    const heading = (content: string, level = 2) => ({
      type: "heading",
      props: { level },
      content,
    });
    const source = Array.from(
      { length: 47 },
      (_, i) => "const v" + i + " = " + i + ";",
    ).join("\n");
    const data = {
      title: "开发板调试指南",
      visibility: "public",
      contentSchemaVersion: 2,
      contentJson: [
        heading("硬件连接"),
        { type: "paragraph", content: "连接串口与开发板，确认供电正常。" },
        heading("示例程序", 3),
        code("js file=demo.js {2,4-6} group=demo", source),
        code("python group=demo", "print(42)"),
        {
          type: "table",
          content: {
            type: "tableContent",
            columnWidths: [null, null],
            headerRows: 1,
            rows: [
              { cells: [cell("引脚"), cell("功能")] },
              { cells: [cell("PA1"), cell("TX")] },
            ],
          },
        },
        photo("接线示意"),
        photo("测试结果"),
        code("mermaid", "flowchart LR\n A --> B"),
        heading("启动日志"),
        ...Array.from({ length: 30 }, (_, i) => ({
          type: "paragraph",
          content: "第 " + i + " 次测试。" + "复位后观察启动日志。".repeat(12),
        })),
      ],
    };
    const created = await api.post("/api/v1/posts", { headers, data });
    expect(created.ok()).toBeTruthy();
    const p = (await created.json()).data;
    expect(
      (
        await api.post("/api/v1/posts/" + p.id + "/publish", {
          headers,
          data: { version: 1 },
        })
      ).ok(),
    ).toBeTruthy();
    const go = () => page.goto(p.canonicalUrl);
    await go();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await expect(page.locator("#section-1")).toHaveCount(1);
    await expect(page.locator('[id="h-硬件连接"]')).toBeVisible();
    await button("阅读设置").click({ timeout: 8000 });
    await button("18px").click();
    await button("紧凑").first().click();
    await button("完成").click();
    await expect(page.locator(".ink-prose")).toHaveCSS("font-size", "18px");
    await button("专注阅读").click();
    await expect(page.locator(".ink-bar")).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.locator(".ink-bar")).toBeVisible();
    await expect(page.locator(".code-line[data-mark=true]")).toHaveCount(4);
    await button("展开全部 47 行").click();
    await button("换行").click();
    await button("全屏查看代码").click();
    await expect(page.getByRole("dialog", { name: "代码预览" })).toBeVisible();
    await button("退出全屏").click();
    await button("python").click();
    await expect(page.locator(".code-sample:visible code")).toHaveText(
      "print(42)",
    );
    await button("demo.js").click();
    await button("全屏查看表格").click();
    await expect(page.getByRole("dialog", { name: "表格预览" })).toContainText(
      "PA1",
    );
    await page.keyboard.press("Escape");
    await button("放大图片").first().click();
    await button("放大一级").click();
    await expect(button("还原图片")).toHaveText("125%");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("dialog", { name: "图片预览" })).toContainText(
      "测试结果",
    );
    await button("关闭预览").click();
    await button("全屏查看流程图").click();
    await expect(page.locator("dialog[open] .diagram img")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("link", { name: "下载 Markdown" }),
    ).toHaveAttribute("href", "/archives/" + p.publicId + ".md");
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: (s: string) => (document.body.dataset.copy = s) },
      }),
    );
    await button("复制 Markdown 正文").click();
    await expect(page.locator("body")).toHaveAttribute(
      "data-copy",
      /file=demo.js/,
    );
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".ink-bar")).toBeHidden();
    await expect(page.locator(".code-sample:visible")).toHaveCount(2);
    await page.emulateMedia({ media: "screen" });
    await page.setViewportSize({ width: 390, height: 844 });
    await button("目录").click();
    await page
      .getByRole("dialog", { name: "章节导航" })
      .getByText("启动日志")
      .click();
    await expect(page.getByRole("dialog", { name: "章节导航" })).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(390);
    await page.evaluate(() =>
      window.scrollTo(0, document.body.scrollHeight * 0.55),
    );
    const key = "inknest:position:" + p.publicId;
    await expect
      .poll(() => page.evaluate((k) => localStorage.getItem(k), key))
      .toBeTruthy();
    await page.goto("/archives");
    await go();
    await expect(page.locator(".ink-prose")).toHaveCSS("font-size", "18px");
    await button("继续阅读").click();
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(500);
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.goto("/admin/posts/" + p.id);
    await button("Markdown 源码").click();
    await expect(page.getByLabel("编辑 Markdown 源码")).toHaveValue(
      /file=demo.js/,
    );
  });
}
