import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
export async function checkEditor(
  page: Page,
  guest: APIRequestContext,
  origin: string,
) {
  const api = page.context().request;
  const headers = { origin, "x-cms-request": "1" };
  const editor = page.getByRole("textbox", { name: "正文", exact: true });
  const title = page.getByLabel("标题", { exact: true });
  let url = "",
    id = "";
  await test.step("slash commands support search, keyboard selection, cancellation and click", async () => {
    await page.goto("/admin/posts/new");
    await editor.click();
    const menu = page.getByRole("listbox", { name: "插入命令" });
    await page.keyboard.press("F1");
    await expect(
      page.getByRole("dialog", { name: "快捷键帮助" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await editor.click();
    await page.keyboard.type("/");
    await expect(menu).toBeVisible({ timeout: 2500 });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(
      editor.locator('[data-content-type="heading"][data-level="2"]'),
    ).toHaveCount(1);
    await page.keyboard.type("Title");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/h3");
    await expect(menu.getByRole("option", { name: "三级标题" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(
      editor.locator('[data-content-type="heading"][data-level="3"]'),
    ).toHaveCount(1);
    await page.keyboard.type("Sub");
    await page.getByRole("button", { name: "专注写作" }).click();
    await page.getByRole("button", { name: "大纲", exact: true }).click();
    await page
      .getByRole("navigation", { name: "文章大纲" })
      .getByText("Sub")
      .click();
    await page.keyboard.press("End");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "专注写作" })).toBeVisible();
    await page.getByRole("button", { name: "Markdown 源码" }).click();
    await expect(page.getByLabel("编辑 Markdown 源码")).toHaveValue(/### Sub/);
    await page.getByRole("button", { name: "取消", exact: true }).click();
    await editor.getByText("Sub", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    await page.keyboard.insertText("引用");
    await menu.getByRole("option", { name: "引用", exact: true }).click();
    await expect(editor.locator('[data-content-type="quote"]')).toHaveCount(1);
    await expect(editor).not.toContainText("/");
    await page.keyboard.insertText("／");
    await expect(menu).toBeVisible();
    await page.keyboard.type("media");
    await menu.getByRole("option", { name: "媒体库" }).click();
    await expect(page.getByLabel("按文件名查找")).toBeVisible();
    await page.getByRole("button", { name: "列表视图" }).click();
    await expect(page.locator(".media-list")).toHaveCount(1);
    await page.getByRole("button", { name: "网格视图" }).click();
    await page.getByRole("button", { name: "媒体库", exact: true }).click();
    await editor.click();
    await page.keyboard.type("/abc");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(editor).toContainText("/abc");
    await page.evaluate(() => sessionStorage.removeItem("cms-draft:new"));
  });
  await test.step("render formulas and flowcharts from Markdown", async () => {
    await page.goto("/admin/posts/new");
    await editor.click();
    await page.getByRole("button", { name: "Markdown 源码" }).click();
    await page
      .getByLabel("编辑 Markdown 源码")
      .fill("```math\nx^2\n```\n\n```mermaid\nflowchart LR\nA --> B\n```");
    await page.getByRole("button", { name: "应用并返回实时预览" }).click();
    await expect(editor.locator(".katex")).toHaveCount(1);
    await expect
      .poll(() =>
        editor
          .locator(".diagram img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await page.evaluate(() => sessionStorage.removeItem("cms-draft:new"));
  });
  await test.step("callouts support compact syntax, title, body and slash commands", async () => {
    await page.goto("/admin/posts/new");
    await editor.click();
    await page.keyboard.type(">[!danger] Backup");
    const box = editor.locator('.callout[data-tone="red"]');
    await expect(box).toContainText("> [!danger] Backup", { timeout: 2000 });
    await page.keyboard.press("Enter");
    await page.keyboard.type("Save first");
    await expect(box).toContainText("Save first", { timeout: 2000 });
    await page.keyboard.press("Enter");
    await page.keyboard.type("/tip");
    await page.keyboard.press("Enter");
    await expect(editor.locator('.callout[data-tone="teal"]')).toHaveCount(1, {
      timeout: 2000,
    });
    await title.fill("提示块测试");
    await expect(box.locator(".callout-syntax")).toBeHidden();
    await expect(page.getByText(/已保存 · v/)).toBeVisible({ timeout: 7000 });
    const preview = await api.get(page.url() + "/preview");
    expect(await preview.text()).toContain(
      'class="callout-body"><span>Save first</span>',
    );
    await page.reload();
    await expect(box.locator(".callout-title")).toHaveText("Backup");
    await box.locator(".callout-title").click();
    await expect(box).toContainText("> [!danger]");
    await title.focus();
    await expect(
      editor.locator('.callout[data-tone="teal"] .callout-title'),
    ).toHaveText("技巧");
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator('input[accept=".md,.markdown"]').setInputFiles({
      name: "notes.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("> [!warning] Warning\n> **Read** this"),
    });
    const warning = editor.locator('.callout[data-tone="amber"]');
    await expect(warning.locator(".callout-title")).toHaveText("Warning");
    await expect(warning.locator("strong")).toHaveText("Read");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "导出 Markdown" }).click();
    const content = await (await download).createReadStream();
    let md = "";
    for await (const chunk of content) md += chunk;
    expect(md).toContain("> [!warning] Warning");
    expect(md).toContain("> **Read** this");
    await page.goto("/admin/posts/new");
    await editor.click();
    await editor.evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text/plain", ">[!note] Notes\n> First line\n> Second line");
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await title.focus();
    const note = editor.locator('.callout[data-tone="blue"]');
    await expect(note.locator(".callout-title")).toHaveText("Notes");
    await expect(note).toContainText("Second line");
    await page.evaluate(() => sessionStorage.removeItem("cms-draft:new"));
  });
  await test.step("paste and drop images, autosave, preview, publish, withdraw", async () => {
    await page.goto("/admin/posts/new");
    await title.fill("图文草稿");
    await page.getByLabel("可见性").selectOption("public");
    await editor.click();
    await page.keyboard.type("Image example");
    for (const kind of ["paste", "drop"]) {
      const upload = page.waitForResponse(
        (r) => r.url().endsWith("/media/upload"),
        { timeout: 6000 },
      );
      await editor.evaluate(async (el, kind) => {
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 18;
        const image = await new Promise<Blob>((resolve) =>
          canvas.toBlob((b) => resolve(b!)),
        );
        const data = new DataTransfer();
        data.items.add(new File([image], "photo.png", { type: "image/png" }));
        el.dispatchEvent(
          kind === "paste"
            ? new ClipboardEvent("paste", {
                clipboardData: data,
                bubbles: true,
                cancelable: true,
              })
            : new DragEvent("drop", {
                dataTransfer: data,
                bubbles: true,
                cancelable: true,
              }),
        );
      }, kind);
      const response = await upload;
      expect(response.status()).toBe(200);
      url = (await response.json()).data.url;
      await expect(editor.locator("img")).toHaveCount(kind === "paste" ? 1 : 2);
    }
    await expect(page.getByText(/已保存 · v/)).toBeVisible({ timeout: 7000 });
    id = page.url().split("/").pop()!;
    const post = (await (await api.get("/api/v1/posts/" + id)).json()).data;
    expect(
      post.contentJson.filter((b: { type: string }) => b.type === "image"),
    ).toHaveLength(2);
    expect((await guest.get(url)).status()).toBe(404);
    expect((await api.get(url)).headers()["content-type"]).toBe("image/webp");
    expect(
      (await api.delete(url.replace("/file", ""), { headers })).status(),
    ).toBe(409);
    const preview = await page.context().newPage();
    await preview.goto("/admin/posts/" + id + "/preview");
    await preview.getByText("手机", { exact: true }).click();
    await expect(preview.locator("figure img")).toHaveCount(2);
    await expect
      .poll(() =>
        preview
          .locator("figure img")
          .first()
          .evaluate((e: HTMLImageElement) => e.naturalWidth),
      )
      .toBe(24);
    await preview.close();
    await page.getByRole("button", { name: "发布", exact: true }).click();
    await expect(page.getByText(/已发布 · #/)).toBeVisible();
    expect((await guest.get(url)).status()).toBe(200);
    expect((await guest.get(url + "?variant=original")).status()).toBe(404);
    expect(await (await guest.get(post.canonicalUrl)).text()).toContain(url);
    await page.getByText("撤回草稿").click();
    await expect(page.getByText(/草稿 · #/)).toBeVisible();
    expect((await guest.get(url)).status()).toBe(404);
  });
  await test.step("recover local changes, round-trip Markdown and restore revision", async () => {
    await title.fill("本地内容");
    await expect(page.getByText("待保存", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByText("恢复本地草稿").click();
    await expect(title).toHaveValue("本地内容");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "导出 Markdown" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("article.md");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByLabel("导入 Markdown").setInputFiles({
      name: "test.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("## Imported\\n\\n**Hello**".replaceAll("\\n", "\n")),
    });
    await expect(editor).toContainText("Imported");
    await page.getByText("保存修改").click();
    await expect(page.getByText(/已保存 · v/)).toBeVisible();
    await page.getByText("历史版本", { exact: true }).click();
    await page
      .getByRole("button", { name: /查看版本/ })
      .first()
      .click();
    await page
      .getByRole("button", { name: "恢复为草稿" })
      .click({ trial: true });
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "恢复为草稿" }).click();
    await expect(editor.locator("img")).toHaveCount(2);
  });

  await test.step("stale edits keep the local copy, including after a reload", async () => {
    const other = await page.context().newPage();
    await other.goto(page.url());
    await expect(
      other.getByRole("textbox", { name: "正文", exact: true }),
    ).toBeVisible();
    await title.fill("另一个窗口先保存");
    await page.getByText("保存修改").click();
    await expect(page.getByText(/已保存 · v/)).toBeVisible();
    await other.getByLabel("标题", { exact: true }).fill("尚未提交的标题");
    await other.getByText("保存修改").click();
    await expect(other.getByText(/版本冲突/)).toBeVisible();
    await other.reload();
    await expect(other.getByText(/服务器版本已变化/)).toBeVisible();
    await other.getByText("恢复本地草稿").click();
    await expect(other.getByLabel("标题", { exact: true })).toHaveValue(
      "尚未提交的标题",
    );
    await expect(other.getByText("保存修改")).toBeDisabled();
    expect(
      (await (await api.get("/api/v1/posts/" + id)).json()).data.title,
    ).toBe("另一个窗口先保存");
    await other.close();
  });
  await test.step("offline recovery, media library, table and formatted blocks", async () => {
    await page.context().setOffline(true);
    await title.fill("断网时的编辑");
    await expect(page.getByText(/离线，等待/)).toBeVisible();
    await page.context().setOffline(false);
    await expect(page.getByText(/已保存 · v/)).toBeVisible({ timeout: 7000 });
    await editor.click();
    await page.getByRole("button", { name: "表格", exact: true }).click();
    await page.getByRole("button", { name: "媒体库", exact: true }).click();
    await page
      .getByRole("button", { name: "插入", exact: true })
      .first()
      .click();
    await expect(editor.locator("img")).toHaveCount(3);
    await page.getByText("保存修改").click();
    await expect(page.getByText(/已保存 · v/)).toBeVisible();
    await page.reload();
    await expect(editor.locator("table")).toHaveCount(1);
    await expect(editor.locator("img")).toHaveCount(3);
    await page.goto("/admin/media");
    await expect(page.locator(".pic")).toHaveCount(2);
    await page.getByText("引用", { exact: true }).first().click();
    await expect(page.locator("main").getByRole("status")).toContainText(
      "断网时的编辑",
    );
    expect((await guest.get("/api/v1/media")).status()).toBe(401);
  });

  await test.step("italic Markdown markers follow the caret and stay out of saved content", async () => {
    const text = (text: string, styles = {}) => ({
      type: "text",
      text,
      styles,
    });
    const italic = { italic: true };
    const result = await api.post("/api/v1/posts", {
      headers,
      data: {
        title: "行内预览",
        visibility: "public",
        contentSchemaVersion: 2,
        contentJson: [
          {
            type: "paragraph",
            content: [
              text("前文 "),
              text("斜体", italic),
              text("加粗", { ...italic, bold: true }),
              text("文字", italic),
              text(" 普通 "),
              text("其他", italic),
              text(" 后文"),
            ],
          },
        ],
      },
    });
    const post = (await result.json()).data;
    const endpoint = "/api/v1/posts/" + post.id;
    await page.goto("/admin/posts/" + post.id);
    const marks = editor.locator(".md-inline");
    await expect(editor).toContainText("斜体加粗文字");
    await expect(marks).toHaveCount(0);
    await editor.locator("strong").first().click();
    await expect(editor).toContainText("*斜体**加粗**文字* 普通 其他");
    await expect(marks).toHaveCount(4);
    await page.keyboard.press("End");
    await expect(marks).toHaveCount(0);
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
    // Wait for the closing marker to render before moving inside the word.
    await expect(marks).toHaveCount(2);
    await page.keyboard.press("ArrowLeft");
    await expect(editor).toContainText("普通 *其他* 后文");
    // Chromium delivers selectionchange on the next frame. Allow ProseMirror
    // to record the new caret before moving focus to another field.
    await editor.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(await editor.evaluate(() => getSelection()?.anchorOffset)).toBe(1);
    await title.focus();
    await expect(marks).toHaveCount(0);
    await expect(page.getByText("已保存 · v1")).toBeVisible();
    await editor.focus();
    await expect(marks).toHaveCount(2);
    await page.keyboard.insertText("中");
    await expect(editor).toContainText("*其中他*");
    await expect(page.getByText("已保存 · v2")).toBeVisible({ timeout: 7000 });
    const saved = (await (await api.get(endpoint)).json()).data;
    expect(JSON.stringify(saved.contentJson)).not.toContain("*");
    expect(saved.contentJson[0].content).toContainEqual(text("其中他", italic));
    const preview = await (
      await api.get("/admin/posts/" + post.id + "/preview")
    ).text();
    expect(preview).toContain("<em>其中他</em>");
    expect(
      (
        await api.post(endpoint + "/publish", { headers, data: { version: 2 } })
      ).ok(),
    ).toBeTruthy();
    expect(await (await guest.get(post.canonicalUrl)).text()).toContain(
      "<em>其中他</em>",
    );
  });

  await test.step("Markdown reveals only the focused style, block or table", async () => {
    const text = (text: string, styles = {}) => ({
      type: "text",
      text,
      styles,
    });
    const blocks = [
      {
        type: "paragraph",
        content: [
          text("粗体示例", { bold: true }),
          text(" 与 "),
          text("删掉文字", { strike: true }),
          text(" 和 "),
          text("划线文字", { underline: true }),
          text(" 与 "),
          text("hello", { code: true }),
          text(" "),
          {
            type: "link",
            href: "https://example.org/path",
            content: [text("链接文字")],
          },
        ],
      },
      { type: "heading", props: { level: 2 }, content: "二级标题" },
      { type: "bulletListItem", content: "列表项" },
      { type: "numberedListItem", content: "第一项" },
      { type: "numberedListItem", content: "第二项" },
      { type: "checkListItem", props: { checked: true }, content: "已完成" },
      { type: "quote", content: "引文" },
      { type: "codeBlock", props: { language: "js" }, content: "const n = 1" },
      {
        type: "table",
        content: {
          type: "tableContent",
          columnWidths: [null, null],
          rows: [
            { cells: [[text("名称")], [text("大小")]] },
            { cells: [[text("图片", { bold: true })], [text("小图")]] },
          ],
        },
      },
      { type: "image", props: { url, caption: "样图" } },
      { type: "divider" },
      { type: "paragraph", content: "普通文字" },
    ];
    const response = await api.post("/api/v1/posts", {
      headers,
      data: { title: "全部格式", contentSchemaVersion: 2, contentJson: blocks },
    });
    expect(response.ok()).toBeTruthy();
    const item = (await response.json()).data;
    await page.goto("/admin/posts/" + item.id);
    const marker = editor.locator(".md-block");
    const codeBlock = editor.locator('[data-content-type="codeBlock"]');
    await expect(codeBlock.locator(".hljs-keyword")).toHaveText("const");
    await expect(
      codeBlock.getByRole("button", { name: "复制代码" }),
    ).toBeVisible();
    await expect(codeBlock.getByLabel("代码语言")).toHaveValue("js");
    await expect(codeBlock).toHaveCSS("background-color", "rgb(243, 247, 245)");
    await expect(codeBlock.locator("code")).toHaveCSS(
      "color",
      "rgb(24, 52, 47)",
    );
    const checks = [
      ["粗体示例", "**粗体示例**"],
      ["删掉文字", "~~删掉文字~~"],
      ["划线文字", "<u>划线文字</u>"],
      ["hello", "`hello`"],
      ["链接文字", "[链接文字](https://example.org/path)"],
      ["二级标题", "## 二级标题"],
      ["列表项", "- 列表项"],
      ["第二项", "2. 第二项"],
      ["已完成", "- [x] 已完成"],
      ["引文", "> 引文"],
      ["const", "```js\nconst n = 1\n```"],
    ];
    for (const [label, source] of checks) {
      await editor
        .getByText(label, { exact: true })
        .first()
        .click({ timeout: 3000 });
      await expect(editor).toContainText(source, { timeout: 2000 });
    }
    await expect(codeBlock.locator("code")).toHaveCSS(
      "caret-color",
      "rgb(18, 98, 77)",
    );
    await editor.getByText("小图", { exact: true }).click();
    await expect(marker).toHaveText(
      "| 名称 | 大小 |\n| --- | --- |\n| **图片** | 小图 |",
    );
    await page.keyboard.press("End");
    await page.keyboard.insertText("片");
    await expect(marker).toContainText("小图片");
    await page.getByRole("button", { name: "居中对齐" }).click();
    await expect(
      editor.locator('td[data-text-alignment="center"]'),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "下方插入行" }).click();
    await expect(editor.locator("tr")).toHaveCount(3);
    await page.getByRole("button", { name: "右侧插入列" }).click();
    await expect(editor.locator("tr").first().locator("td,th")).toHaveCount(3);
    await editor.locator("img").click();
    await expect(marker).toHaveText("![样图](" + url + ")");
    await page.getByRole("button", { name: "放大图片" }).click();
    await page
      .getByRole("button", { name: "关闭预览" })
      .click({ timeout: 3000 });
    await page.getByLabel("图片宽度").fill("320");
    await editor.locator("hr").click();
    await expect(marker).toHaveText("---");
    await editor.getByText("普通文字", { exact: true }).click();
    await expect(editor.locator(".md-marker")).toHaveCount(0);
    // Separate table and image edits can span multiple autosave intervals.
    await expect(page.getByText(/已保存 · v([2-9]|\d{2,})$/)).toBeVisible({
      timeout: 7000,
    });
    const doc = (await (await api.get("/api/v1/posts/" + item.id)).json()).data
      .contentJson;
    expect(JSON.stringify(doc)).not.toMatch(/\*\*|~~|\| --- |<u>|## /);
    expect(JSON.stringify(doc)).toContain("小图片");
    expect(doc).toContainEqual(
      expect.objectContaining({
        type: "image",
        props: expect.objectContaining({ previewWidth: 320 }),
      }),
    );
    expect(JSON.stringify(doc)).toContain('"textAlignment":"center"');
  });
  await test.step("article code keeps exact source and theme-aware highlighting", async () => {
    const source = 'const tag: string = "<script>hello</script>";\n\t// 示例';
    const result = await api.post("/api/v1/posts", {
      headers,
      data: {
        title: "阅读页代码示例",
        visibility: "public",
        contentSchemaVersion: 2,
        contentJson: [
          {
            type: "codeBlock",
            props: { language: "typescript" },
            content: [{ type: "text", text: source, styles: {} }],
          },
          {
            type: "codeBlock",
            props: { language: "python" },
            content: "def sample():\n    return 42",
          },
          {
            type: "codeBlock",
            props: { language: "unknown" },
            content: "  <test>\n  42",
          },
        ],
      },
    });
    const post = (await result.json()).data;
    await page.goto("/admin/posts/" + post.id + "/preview");
    const sample = page.locator(".reading .code-sample").first();
    const keyword = sample.locator(".hljs-keyword").first();
    await expect(keyword).toHaveCSS("color", "rgb(129, 56, 153)");
    await expect(sample).toHaveCSS("background-color", "rgb(243, 247, 245)");
    await page.getByRole("button", { name: "深色模式" }).click();
    await expect(keyword).toHaveCSS("color", "rgb(228, 183, 255)");
    await expect(sample).toHaveCSS("background-color", "rgb(35, 56, 53)");
    await page.getByRole("button", { name: "浅色模式" }).click();
    expect(
      (
        await api.post("/api/v1/posts/" + post.id + "/publish", {
          headers,
          data: { version: post.version },
        })
      ).ok(),
    ).toBeTruthy();
    await page.goto(post.canonicalUrl);
    await expect(keyword).toHaveText("const");
    await expect(keyword).toHaveCSS("color", "rgb(129, 56, 153)");
    const mode = page.locator(".ink-actions button");
    await mode.click();
    await mode.click();
    await expect(keyword).toHaveCSS("color", "rgb(227, 169, 255)");
    await expect(sample).toHaveCSS("background-color", "rgb(16, 25, 24)");
    await mode.click();
    await expect(keyword).toHaveCSS("color", "rgb(129, 56, 153)");
    expect(await sample.locator("code").textContent()).toBe(source);
    await expect(sample.locator("script")).toHaveCount(0);
    await expect(
      page.locator(".code-sample").nth(1).locator(".hljs-keyword").first(),
    ).toHaveText("def");
    expect(
      await page.locator(".code-sample").last().locator("code").textContent(),
    ).toBe("  <test>\n  42");
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (s: string) => {
            document.body.dataset.copied = s;
          },
        },
      }),
    );
    await sample.getByRole("button", { name: "复制代码" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-copied", source);
  });
  await test.step("filter drafts, trash selected items and restore from trash", async () => {
    await page.goto("/admin/posts");
    await page.getByRole("button", { name: "深色模式" }).click();
    await expect(page.locator("html")).toHaveClass(/admin-dark/);
    await page.getByRole("button", { name: "浅色模式" }).click();
    await page.getByLabel("搜索标题").fill("全部格式");
    await page.getByLabel("所有状态").selectOption("draft");
    await page.getByRole("button", { name: "筛选" }).click();
    await expect(page.locator("article")).toHaveCount(1);
    await page.getByLabel("本页全选").check();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /批量移入回收站/ }).click();
    await expect(page.locator("article")).toHaveCount(0);
    await page.goto("/admin/posts?scope=trash");
    await page.getByLabel("选择 全部格式").check();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /批量恢复到草稿/ }).click();
    await expect(page.getByLabel("选择 全部格式")).toHaveCount(0);
  });
}
