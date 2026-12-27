# 使用指南

[返回中文首页](../README_zh.md)

从旧站导入文章、分类和媒体请参照 [Typecho 迁移指南](MIGRATION.zh.md)。

使用容器运行时请先阅读 [Docker Compose 部署、升级与恢复](DEPLOYMENT.zh.md)。下文的本地启动步骤适用于源码开发。

## 安装与首次启动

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

E2E 使用独立数据库和 3197 端口，Windows 检测到标准路径的 Chrome 时使用该浏览器。测试账号不会写入开发库。详见 [实施记录](../IMPLEMENTATION_NOTES.md)。

Playwright 将每次运行的数据库、上传文件和外观设置保存在 `.playwright/runs/<UUID>/`。测试结果写入 `.playwright/test-results/`，HTML 报告写入 `.playwright/report/`。运行 `pnpm exec playwright show-report .playwright/report` 查看报告。

各次运行的数据会保留，方便排查问题。等测试和测试服务停止后，可以删除不再需要的运行目录。整个 `.playwright/` 目录已由 Git 忽略。

## 知识库

已有站点请先运行 `pnpm db:migrate` 和 `pnpm db:check`，重启应用。迁移会为现有文档建立链接和搜索索引。Docker Compose 启动时会自动检查迁移。

1. 打开[后台知识库](http://localhost:3000/admin/knowledge)，点击「新建私密笔记」，输入标题「读书清单」，在正文写下 `参考 [[阅读方法]]`，保存草稿。
2. 在编辑器下方的「知识关联」或「知识库 → 未解析链接」找到「阅读方法」，点击「创建私密笔记」。写入正文并保存后，就能在反向链接中看到「读书清单」。未解析列表显示最近更新的 100 条记录。
3. 点击「查看关系图」探索 1–3 层关联。箭头从引用者指向目标，点击节点切换中心。单次最多展示 32 个节点和 80 条边。
4. 用「知识库 → 集合」创建集合，填写名称和唯一别名。保存设置后查找并添加成员，调整顺序，再点击「保存成员」。每个集合最多 500 项。删除集合不会删除原文。

| 写法 | 解析方式 |
| --- | --- |
| `[[阅读方法]]` | 匹配标题或内容别名。同名目标需要用编号区分 |
| `[[reading\|阅读指南]]` | 匹配 reading，在预览中显示「阅读指南」 |
| `[[#42\|阅读指南]]` | 指向编号 42，目标改名后仍有效 |

笔记始终私密。编辑器保留原始语法，保存后更新关联，预览中的已解析链接可点击。代码块、行内代码、普通超链接和转义的 `\[[示例]]` 不参与关联。建议把同一个链接写在连续文本中，不要在括号中间切换格式。

**公开边界**　公开文章中的原始文字也会出现在正文接口或自动摘要里，避免在公开内容中写入私密信息。前台仅为公开且已发布的文章或页面生成跳转。启用公开集合后，集合名称和简介会在 `/collections` 展示，成员只展示已发布的公开文章。可在「站点外观」手动添加集合导航。

**搜索**　后台搜索覆盖未删除的文章、页面和笔记，可按类型筛选。前台 `/search` 使用独立的公开索引。搜索按连续文本匹配，支持中英文和短词，不需要输入 FTS 语法。索引随保存、回收、恢复和迁移自动更新。「索引维护 → 重建索引」可手动重算。请通过应用或随附迁移工具写入内容，外部 SQLite 客户端没有注册索引触发器使用的函数。

## 定制前台主题

登录后进入「站点外观」，修改站名、首页标题、简介、Logo 和导航，点击「保存外观」。保存后刷新前台即可查看。更换配色、字体或布局请参阅[主题定制指南](THEMES.zh.md)，其中包含可以直接使用的 CSS 示例。

迁移站点时，请把首次保存外观后生成的 `DATA_DIR/site.json` 与 `DATA_DIR/uploads/` 一起备份。自定义的主题源码随应用版本部署。

## 内容管理

已有 M1 数据库先执行 pnpm db:migrate 和 pnpm db:check。启动后从 /admin 登录，进入 /admin/posts。新建文章，选择公开，输入标题与正文，可添加分类、标签。保存草稿后可预览，再点击发布。首页 / 显示公开文章。笔记固定私密。正文使用 BlockNote 块编辑器。下方 API 示例使用兼容的 v1 段落格式。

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

## 编辑与媒体

从 M2 升级时先执行 pnpm db:migrate 和 pnpm db:check。迁移只新增四张表。已有 v1 正文仍可阅读。进入 /admin/posts/new，工具栏可切换段落、标题、列表、引用和代码块，也能插入表格、分隔线、链接与图片。

- 填写标题并停止输入 1.8 秒后，草稿自动保存。首次保存会创建内容并分配编号。已发布或定时内容须手动保存，保存发布中的文章会直接更新线上版本。
- 当前标签页在 sessionStorage 暂存未提交修改，刷新后可选择恢复或丢弃。关闭标签页可能清除暂存。在共享设备上请先保存或丢弃暂存并关闭标签页。冲突时不会覆盖服务器，请先导出 Markdown 并另存标题等字段，再合并到新版本。
- 上传可选择文件、粘贴截图或拖入图片。支持 JPEG、PNG、WebP、GIF，默认最多 20 MiB、4000 万像素，MAX_UPLOAD_BYTES 可调低。展示图最长边 1920 像素，缩略图最长边 360 像素。动态图的展示图取首帧，原文件保留。
- /admin/media 可查找图片、编辑插入时的默认说明、查询引用、下载原图和删除未引用图片。公开及仅链接文章的当前插图可通过图片地址访问。设为私密或撤回后，若没有其他已发布的非私密内容引用，访客将无法再通过该地址读取图片。仅管理员可读取原图。
- 预览使用已保存版本，可切换自适应、手机及平板宽度。导入 Markdown 会要求确认替换正文，图片请先放入媒体库。导出仅包含正文与图片链接，部分块样式会简化。
- 历史版本可查看和恢复标题、摘要和正文。恢复会将内容转为草稿并保留当前快照，需要再次发布。历史记录保留图片引用，会阻止永久删除。
- 备份时请同时保存 DATA_DIR/uploads 和 SQLite 快照。当前 backup:create 仅保存数据库。M8 再实现整站打包。

浏览器测试默认启动生产构建。可设置 E2E_DEV=1 后执行 pnpm test:e2e，使用开发服务器和独立测试库。

### 在教程中插入提示块

在空段落输入 `/callout` 选择类型，或直接输入 `>[!danger] 操作前请备份`。标题写完按 Enter 开始正文，Shift + Enter 在块内换行，正文末尾按 Enter 退出。留空标题会显示对应的中文名称。光标进入提示块时可以直接修改方括号里的类型。

也可以将下面的 Markdown 粘贴到空段落。

```markdown
> [!warning] 升级之前
> 请先备份 **数据库** 和上传目录。

> [!tip]
> 在测试环境中先验证备份能否恢复。
```

支持 `note`、`info`、`tip`、`success`、`warning`、`danger`、`abstract`、`todo`、`question`、`failure`、`bug`、`example` 和 `quote`。不同提示块之间请留一个空行。

在右方括号后紧跟 `-` 或 `+` 可启用折叠。比如 `> [!tip]- 查看答案` 在阅读页默认收起，改用 `[!tip]+` 默认展开。编辑时点击正文可看到源码，编辑器中的三角按钮会更改保存的默认状态。

### M3.5 写作工具

- 在正文里按 F1 查看快捷键。点击「大纲」跳转到标题。「专注写作」会收起文章设置，按 Esc 退出。阅读时间按每分钟约 300 字估算，汉字逐字统计，连续的英文或数字按词统计。
- 「Markdown 源码」中可以下载、取消或应用修改。未应用的源码不参与自动保存。应用会重新解析全文，颜色、图片尺寸、合并单元格等信息可能丢失。需要保留这些格式时请在实时预览中编辑。
- 代码块顶部可以选择语言或复制原文。超过 30000 字符的代码保留纯文本显示。输入 `/math` 添加 KaTeX 块级公式，输入 `/mermaid` 添加流程图。也可在 Markdown 围栏中指定 `math` 或 `mermaid`。图表使用本地渲染器，支持常用流程图语法。每块最多渲染 8000 个字符，流程图最多 200 行。
- 选中图片后可拖动正文下方的宽度滑块，点击「放大图片」预览。阅读页可直接点击图片。光标放入表格后，正文下方会显示行列和对齐工具。
- 后台主题保存在当前浏览器。媒体库可切换网格和列表。内容管理可组合搜索、类型、状态和可见性筛选。「本页全选」只处理当前页。批量操作逐条校验版本，部分失败时会列出未处理的文章，已成功的操作仍然生效。恢复后文章为草稿。
