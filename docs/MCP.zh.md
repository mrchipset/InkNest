# 用 Agent 给 InkNest 写草稿

[English](MCP.md) · [接口说明](API.md) · [Codex 工作区配置与 Agent 写稿流程](AGENT-WORKFLOW.zh.md)

## 1. 准备站点

升级站点时先备份，运行 `pnpm db:migrate` 和 `pnpm db:check`，再构建和启动。Docker 容器启动时会执行数据库准备。线上请将 `APP_URL` 配置为站点的 HTTPS 源地址。反向代理应覆盖 `X-Forwarded-Proto` 为实际连接协议，仅让可信代理访问应用端口。仅本机开发允许使用 `http://localhost:3000` 等回环地址。

在 [Agent 管理](http://localhost:3000/admin/agents) 点击「新建 Agent」。每个写作助手使用独立身份。默认令牌有效 90 天，每个 UTC 自然日可新建 20 篇草稿、上传 100 MiB 原图，可单独关闭上传。上传还受全站 `MAX_UPLOAD_BYTES` 限制。

创建或重新生成时仅显示一次令牌。用客户端的秘密管理功能将其注入 MCP 子进程的 `INKNEST_TOKEN` 环境变量。不要将令牌提交到 Git、写入文章、放进提示词或共享管理员 Cookie。停用可以恢复，撤销立即使令牌失效。轮换不会重置归属与用量。管理页显示最近 100 条操作，数据库最多保留 10000 条，不记令牌和请求正文。

## 2. 连接本地 MCP

在 Agent 所在电脑安装 Node.js 22.23.3 或兼容版本。在项目根目录执行 `pnpm install --frozen-lockfile`。也可以单独复制 `packages/mcp-server` 并在其中执行 `npm install`。不需要复制数据库或启动本地 CMS。

以下为 stdio 配置示意。替换路径与域名，另外通过客户端安全传入 `INKNEST_TOKEN`。如果客户端过滤环境变量，请显式允许传入该变量。Windows 可使用 `C:/repo/InkNest/packages/mcp-server/index.mjs` 形式的绝对路径。

```json
{
  "mcpServers": {
    "inknest": {
      "command": "node",
      "args": ["/absolute/path/to/InkNest/packages/mcp-server/index.mjs"],
      "env": {
        "INKNEST_URL": "https://blog.example.org",
        "INKNEST_ASSETS_DIR": "/absolute/path/to/article-assets"
      }
    }
  }
}
```

仅授权专门的素材目录，避免指向用户主目录或仓库根目录。省略 `INKNEST_ASSETS_DIR` 可只写文字。请把 MCP 作为本地进程运行，直接启动 `node`，无需开放 MCP 端口。切勿给同一 Agent 额外授予管理员、数据库或服务器文件权限。

## 3. 写稿与审核

可以这样告诉 Agent：

> 用 list_categories 和 list_tags 查询公开分类与标签。把本次开发记录写成 Markdown，用素材目录里的 diagram.png 配图。调用 create_draft 并返回审核链接，不要发布。

`create_draft` 参数示例：

```json
{
  "title": "Linux 设备树入门",
  "slug": "linux-device-tree",
  "excerpt": "从一个最小示例开始。",
  "markdown": "## 设备树结构\n\n![结构图](./diagram.png)\n\n> [!tip] 提示\n> 先保存原始文件。"
}
```

图片路径相对素材目录。MCP 会上传本地 PNG、JPEG、WebP 或 GIF，替换正文里的图片路径，并跳过代码示例。禁止远程抓图、绝对路径和越界访问。同一 Agent 的相同文件复用媒体记录。图片和草稿分别提交，草稿失败后可重试，未引用的图片也可由管理员在媒体库清理。

在「Agent 管理 → 待接管草稿」或返回的 `reviewUrl` 查看已保存的稿件。查看时仍允许 Agent 继续写作。点击「接管并审核」后它就失去该稿的读写权。若版本改变，请刷新后先重读再接管。审核正文、链接和素材，保存可见性后由管理员决定是否发布。接管本身不会发布，撤回文章也不会重新授权。

## 4. 工具与排错

以下 HTTP 路径相对于 `/api/v1/agent`。

| MCP | HTTP |
| --- | --- |
| `create_draft` | POST `/drafts` |
| `update_draft` | PATCH `/drafts/{id}` |
| `get_draft` | GET `/drafts/{id}` |
| `list_drafts` | GET `/drafts?page=1` |
| `upload_image` | POST `/images` |
| `search_posts` | GET `/posts?q=Linux&page=1` |
| `list_categories` | GET `/categories` |
| `list_tags` | GET `/tags` |

更新时传入 `id`、最新 `version` 和要修改的字段。传入 `markdown` 会替换全文。分类、标签使用公开条目的名称、别名或 ID 数组。无匹配时可省略，由管理员后补。私密笔记、独立页面、全量媒体和发布接口都不开放。

- 401 请核对令牌、有效期和启用状态。
- 403 请检查 HTTPS 代理设置和上传权限。
- 404 通常表示草稿不属于该 Agent、已接管或已删除。
- 409 请先读取最新版，合并后再提交。请求超时先检查草稿列表，避免重复新建。
- 413 或 422 请检查图片大小、Markdown、图片来源和分类标签。正文不接受原始 HTML。
- 429 请核对每日额度。
