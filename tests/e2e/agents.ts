import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
export async function checkAgents(
  page: Page,
  guest: APIRequestContext,
  base: string,
) {
  await test.step("connect a real stdio writer, upload and review without publication rights", async () => {
    await page.goto("/admin/agents");
    await page.getByText("＋ 新建 Agent").click();
    await page.getByLabel("Agent 名称").fill("Test Writer");
    await page.getByRole("button", { name: "创建并生成令牌" }).click();
    const secret = await page.getByLabel("一次性令牌").inputValue();
    await page.getByText("已保存，关闭").click();
    const headers = { authorization: "Bearer " + secret };
    expect((await guest.get("/api/v1/agents", { headers })).status()).toBe(401);
    expect(
      (await guest.get("/api/v1/knowledge/tree", { headers })).status(),
    ).toBe(401);
    expect(
      (await page.context().request.get("/api/v1/agent/drafts")).status(),
    ).toBe(401);
    expect(
      (
        await guest.post("/api/v1/agent/drafts", {
          headers,
          data: { title: "Invalid", markdown: "test", visibility: "public" },
        })
      ).status(),
    ).toBe(422);
    const assets = test.info().outputPath("AgentAssets");
    await mkdir(assets, { recursive: true });
    await sharp({
      create: { width: 10, height: 10, channels: 3, background: "blue" },
    })
      .png()
      .toFile(path.join(assets, "blue.png"));
    const client = new Client({ name: "inknest-test", version: "1" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [path.resolve("packages/mcp-server/index.mjs")],
      env: {
        INKNEST_TOKEN: secret,
        INKNEST_URL: base,
        INKNEST_ASSETS_DIR: assets,
      },
    });
    try {
      await client.connect(transport);
      expect(
        (await client.listTools()).tools.map((t) => t.name).sort(),
      ).toEqual([
        "create_draft",
        "get_draft",
        "list_categories",
        "list_drafts",
        "list_tags",
        "search_posts",
        "update_draft",
        "upload_image",
      ]);
      async function call(name: string, args: Record<string, unknown> = {}) {
        const res = await client.callTool({ name, arguments: args });
        const text = (res.content as { text: string }[])[0].text;
        if (res.isError) throw Error(text);
        return JSON.parse(text);
      }
      for (const name of [
        "list_tags",
        "list_categories",
        "search_posts",
        "list_drafts",
      ])
        expect(Array.isArray(await call(name))).toBe(true);
      const image = await call("upload_image", { path: "blue.png" });
      expect((await guest.get(image.url)).status()).toBe(404);
      const p = await call("create_draft", {
        title: "MCP Example",
        markdown: "# Draft\n\n![Blue](./blue.png)",
      });
      expect(p.markdown).toContain(image.url);
      expect(p.reviewUrl).toBe(base + "/admin/posts/" + p.id);
      expect((await call("get_draft", { id: p.id })).version).toBe(1);
      expect(
        (
          await guest.post("/api/v1/agent/drafts/" + p.id + "/publish", {
            headers,
            data: { version: 1 },
          })
        ).status(),
      ).toBe(404);
      await page.goto(p.reviewUrl);
      await expect(
        page.getByRole("button", { name: "接管并审核" }),
      ).toBeVisible();
      await call("update_draft", {
        id: p.id,
        version: 1,
        title: "MCP Revision",
      });
      await page.getByRole("button", { name: "接管并审核" }).click();
      await expect(
        page.getByText("草稿已修改或已接管，请刷新后重新确认"),
      ).toBeVisible();
      await page.reload();
      await page.getByRole("button", { name: "接管并审核" }).click();
      await expect(page.getByLabel("标题", { exact: true })).toHaveValue(
        "MCP Revision",
      );
      expect(
        (await guest.get("/api/v1/agent/drafts/" + p.id, { headers })).status(),
      ).toBe(404);
      expect((await call("list_drafts")).length).toBe(0);
      await page.goto("/admin/agents");
      await expect(page.getByText(/owner.claim/)).toBeVisible();
      await page.locator("summary").filter({ hasText: "Test Writer" }).click();
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "撤销令牌" }).click();
      await expect(
        page.locator("summary").filter({ hasText: "Test Writer" }),
      ).toContainText("已撤销");
      expect(
        (await guest.get("/api/v1/agent/drafts", { headers })).status(),
      ).toBe(401);
    } finally {
      await client.close();
    }
  });
}
