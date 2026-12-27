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
    await page.getByRole("button", { name: "媒体库", exact: true }).click();
    await editor.click();
    await page.keyboard.type("/abc");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(editor).toContainText("/abc");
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
}

