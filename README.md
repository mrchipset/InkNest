# Personal CMS — Codex Handoff

This bundle contains the implementation baseline for a single-owner, self-hosted Personal CMS.

## Product decisions
- Personal use, one owner account in V1.
- One persistent Node.js application; SQLite and local filesystem storage.
- Next.js App Router + React + TypeScript + Drizzle ORM.
- BlockNote block editor; canonical structured JSON, Markdown import/export.
- Private knowledge notes, wikilinks/backlinks, FTS5 search.
- Optional AI assistant and privacy-minimized first-party analytics.
- Typecho migration is read-only against the source database.
- **Legacy public URLs must remain ID-based and unchanged.**

## Documents
- `docs/PRD.md` — product requirements and acceptance criteria.
- `docs/ARCHITECTURE.md` — architecture, module boundaries and key decisions.
- `docs/DATABASE.md` — SQLite schema and migration rules.
- `docs/API.md` — REST API contract.
- `docs/DEVELOPMENT.md` — setup, coding, testing, deployment and backup.
- `docs/TASKS.md` — phased implementation backlog.
- `CODEX_START.md` — instructions for Codex.

## Important URL rule
The intended canonical article route is `/archives/{publicId}/`, preserving Typecho's numeric `cid` where possible. Before implementing routing, inspect the supplied Typecho config and actual URLs to verify the exact path prefix, trailing slash and permalink settings. Do not switch to slug-based canonical URLs. Slugs are metadata only.

## How to use
1. Extract this ZIP into a new Git repository.
2. Open the repository in Codex.
3. Ask Codex to read `CODEX_START.md` and all files under `docs/`.
4. Have Codex implement Milestone 0 and M1 only, then review before proceeding.
5. Keep the Typecho source database and uploads untouched; work from copies.

## M0 / M1 本地启动

使用 Node.js 22.23.3 和 pnpm 10.19.0。在仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm env:init
pnpm db:migrate
pnpm db:check
pnpm owner:setup
pnpm dev
```

已有 .env 时跳过 env:init，该命令拒绝覆盖原文件。owner:setup 只用于首次设置，生成的码 15 分钟内有效。打开 http://localhost:3000/admin ，粘贴初始化码并设置用户名和 12–128 位密码，随后登录。后续启动只需 pnpm dev。健康检查地址为 /api/v1/system/health 。

环境变量使用根目录 .env 或进程环境，避免在 .env.local 单独覆盖，确保 CLI 和 Next.js 配置一致。APP_SECRET 为随机生成的 32 字节十六进制密钥。生产部署设 APP_URL 为外部 HTTPS 源地址，不带末尾斜杠。只允许本机回环使用 HTTP。按顺序运行 pnpm build 和 pnpm start，部署单个 Node 进程，持久化 DATA_DIR。不要将数据库或备份目录配置到公开静态目录。

### 数据库与验证

更改 schema 后用 pnpm db:generate 生成并审查编号 SQL，提交 drizzle 目录含 meta。已有库在 pnpm db:migrate 前自动备份到 DATA_DIR/backups 并检查完整性和外键。可单独运行 pnpm backup:create 创建 SQLite 快照。当前测试会将快照复制到独立路径并重新打开验证。整站备份留待 M8。

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

E2E 使用独立数据库和 3197 端口，Windows 检测到标准路径的 Chrome 时使用该浏览器。测试账号不会写入开发库。详见 [实施记录](IMPLEMENTATION_NOTES.md)。

## M2 内容管理

已有 M1 数据库先执行 pnpm db:migrate 和 pnpm db:check。启动后从 /admin 登录，进入 /admin/posts。新建文章，选择公开，输入标题与正文，可添加分类、标签。保存草稿后可预览，再点击发布。首页 / 显示公开文章。笔记固定私密。正文暂用纯文本段落，保存为版本 1 的段落块数组。

空库的第一条内容编号为 1，示例地址 /archives/1/。文章、页面和笔记共用序列。编辑标题及别名不影响地址。测试使用独立数据库。未来导入 Typecho 时应在导入前检查编号冲突。

### 内容接口

管理接口沿用认证 Cookie、Origin 和 X-CMS-Request 请求头，前缀 /api/v1。POST /posts 至少提供 title，默认创建私密草稿。可传 type、visibility、slug、excerpt、contentJson、categoryIds、tagIds、seoTitle、seoDescription 和 allowComments。

```json
{"title":"第一篇文章","visibility":"public","contentJson":[{"type":"paragraph","content":"正文"}]}
```

- GET /posts 支持 page、pageSize、q、sort 和 scope=trash。GET /posts/{id} 与 /posts/{id}/preview 使用内部 UUID。
- PATCH 或 DELETE /posts/{id}、POST /posts/{id}/publish、unpublish、restore、schedule 均需在 JSON 体中携带当前 version。冲突返回 409。schedule 额外提供 scheduledAt。
- /categories 和 /tags 支持查询和创建，指定 /{id} 可查看、修改或删除。创建时传 name 和 slug。分类可设置 parentId。
- GET /public/posts 和 /public/posts/{publicId} 提供公开列表和详情。GET /public/categories 和 /public/tags 提供公开分类和标签。

## M3 编辑与媒体

从 M2 升级时先执行 pnpm db:migrate 和 pnpm db:check。迁移只新增四张表。已有 v1 正文仍可阅读。进入 /admin/posts/new，工具栏可切换段落、标题、列表、引用和代码块，也能插入表格、分隔线、链接与图片。

- 填写标题并停止输入 1.8 秒后，草稿自动保存。首次保存会创建内容并分配编号。已发布或定时内容须手动保存，保存发布中的文章会直接更新线上版本。
- 当前标签页在 sessionStorage 暂存未提交修改，刷新后可选择恢复或丢弃。关闭标签页可能清除暂存。在共享设备上请先保存或丢弃暂存并关闭标签页。冲突时不会覆盖服务器，请先导出 Markdown 并另存标题等字段，再合并到新版本。
- 上传可选择文件、粘贴截图或拖入图片。支持 JPEG、PNG、WebP、GIF，默认最多 20 MiB、4000 万像素，MAX_UPLOAD_BYTES 可调低。展示图最长边 1920 像素，缩略图最长边 360 像素。动态图的展示图取首帧，原文件保留。
- /admin/media 可查找图片、编辑插入时的默认说明、查询引用、下载原图和删除未引用图片。公开及仅链接文章的当前插图可通过图片地址访问。设为私密或撤回后，若没有其他已发布的非私密内容引用，访客将无法再通过该地址读取图片。仅管理员可读取原图。
- 预览使用已保存版本，可切换自适应、手机及平板宽度。导入 Markdown 会要求确认替换正文，图片请先放入媒体库。导出仅包含正文与图片链接，部分块样式会简化。
- 历史版本可查看和恢复标题、摘要和正文。恢复会将内容转为草稿并保留当前快照，需要再次发布。历史记录保留图片引用，会阻止永久删除。
- 备份时请同时保存 DATA_DIR/uploads 和 SQLite 快照。当前 backup:create 仅保存数据库。M8 再实现整站打包。

浏览器测试默认启动生产构建。可设置 E2E_DEV=1 后执行 pnpm test:e2e，使用开发服务器和独立测试库。
