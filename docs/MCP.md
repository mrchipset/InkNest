# InkNest Writer MCP

[中文](MCP.zh.md) · [API](API.md)

Run `pnpm db:migrate` and `pnpm db:check` before starting an upgraded CMS. Configure an HTTPS origin in `APP_URL`. At the TLS proxy overwrite the forwarded protocol header and restrict direct access to the application port. Plain HTTP is for loopback development only.

Create an identity under **Agent 管理 → 新建 Agent**. Defaults are 90 days, 20 new drafts and 100 MiB of original images per UTC day. Uploads can be disabled. Store the single-display token in your client's secret store. Inject it as `INKNEST_TOKEN` into the MCP process separately from the example below. Never expose the owner cookie, repository secrets or database to a writer. Rotation invalidates the previous token without changing quotas or ownership.

Use Node 22.23.3 or compatible. Run `pnpm install --frozen-lockfile` at the repository root, or copy just `packages/mcp-server` and run `npm install` in that directory. Start the local stdio process with absolute paths. No incoming port is required. Restrict the optional assets directory to files intended for upload.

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

Example input for `create_draft` with a diagram in the configured folder:

```json
{
  "title": "Linux 设备树入门",
  "slug": "linux-device-tree",
  "excerpt": "从一个最小示例开始。",
  "markdown": "## 设备树结构\n\n![结构图](./diagram.png)\n\n> [!tip] 提示\n> 先保存原始文件。"
}
```

The adapter uploads local PNG, JPEG, WebP and GIF files and rewrites Markdown image destinations. It does not fetch remote images. Each upload is separate from the draft. Repeated identical images reuse that writer's record. Inspect the draft list before retrying an interrupted create. Use `id`, the latest `version` and changed fields for updates. Markdown replaces the complete body. Categories and tags are arrays of public names, slugs or IDs.

Open the returned `reviewUrl` or the pending queue under **Agent 管理**. Viewing alone leaves access intact. **接管并审核** transfers the reviewed version to the owner and removes writer access. On a conflict, reread before taking over. Review the content and images, choose visibility, then publish manually. Writers cannot publish, delete, access private notes, manage pages or enumerate the media library.

Paths below are relative to `/api/v1/agent`. See the API guide for error handling.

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
