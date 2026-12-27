# M0 / M1 实施记录

采用单进程 Next.js App Router、严格 TypeScript、Drizzle 和本地 SQLite。路由调用服务，仓储负责 SQL。只建立 users、sessions 与迁移账本。运行目录必须持久化，不能公开提供下载。

首次设置通过本机 CLI 生成临时凭证，网页提交管理员密码。数据库唯一约束保证只有一个管理员。登录采用 Argon2id，Cookie 只存随机令牌，数据库只存其 HMAC。写请求严格校验 Origin 并要求自定义请求头。单进程限流在重启后重置。

已有库迁移前使用 SQLite 在线备份并验证。M1 只覆盖数据库，含媒体的整站恢复留给 M8。尚无 Typecho 副本及真实 URL 样本，暂不决定 public_id 类型、路径或尾斜杠。编辑器、媒体、AI、统计均未启用。

## 认证约定

所有接口位于 /api/v1/auth，写请求携带与 APP_URL 一致的 Origin 及 X-CMS-Request 请求头（值为 1）。有请求体时使用 application/json。接口返回统一的 data 或 error，每次响应带 X-Request-Id，日志不记录请求体或令牌。

| 方法与路径 | 说明 |
| --- | --- |
| POST /setup | 增补的一次性初始化接口，提交 code、username、password，成功后关闭 |
| POST /login | 提交 username、password，创建 7 天固定期限会话 |
| GET /me | 返回当前用户 ID 与用户名 |
| GET /sessions | 返回有效会话与当前会话标识 |
| DELETE /sessions/:id | 按 UUID 撤销会话 |
| POST /logout | 删除当前会话并清除 Cookie |
| POST /password | 提交 currentPassword、newPassword，成功后撤销全部会话，仅提供 API |

登录、设置和改密各自采用每分钟 10 次的进程内限流，失败和成功均计数。单管理员共用登录额度，外部请求可能暂时耗尽额度，部署时可在反向代理按来源额外限流。Cookie 使用 HttpOnly 和 SameSite=Strict，HTTPS 自动设置 Secure。更换 APP_SECRET 会使已有会话和设置码失效。签发多个初始化码时，未过期的码在首次设置完成前均有效。

目前使用普通 CSS 完成管理页。BlockNote Core 和 Sharp 仅安装依赖。M2 起根路由展示公开文章。仅校验已启用模块的配置。

## M2 内容与永久链接

空库从 1 开始，使用 SQLite AUTOINCREMENT，不预留任何站点编号。M4 在同一事务中显式插入原 cid 到 public_ids 和 posts.public_id，记录来源映射，导入后新编号自动超过最大已分配值。旧站 routingTable 生成 /archives/{cid}/，正则接受可选尾斜杠，两个形式均直接响应，canonical 固定带斜杠。未核验线上代理行为。正式导入前对最新快照再做冲突检查，不能覆盖新内容。

草稿默认私密，笔记强制私密。公开列表只展示公开文章，未列出内容仅可通过直链查看。M2 使用纯文本段落块作为 BlockNote 子集，预览与阅读页共用渲染器。完整块编辑器和历史版本留给 M3。

### M2 实现边界

- posts.id 为内部 UUID，public_ids.id 是从 1 开始的独立自增序列。创建内容和分配编号同事务完成。禁止 API 指定 publicId，触发器禁止改号。删除仅移入回收站，恢复为原编号的草稿。部署旧站时可将数据导入全新目标库，避免开发数据占用原编号。
- 服务端按状态、时间、类型、可见性和删除标记过滤。公开页面与文章共用数字路径，页面不进文章列表。仅链接内容带 noindex，任何持链接者均能访问。公开分类和标签仅取自列出的文章。
- 定时发布通过 API 设置 UTC 毫秒时间，首次到期后的内容查询触发状态更新，无独立后台计时器。改动使用 version 做乐观锁，关联写入失败会回滚。已发布文章保存后立即更新。
- 数据库版本 0001_content.sql 不读取 Typecho 文件。自动化测试以合成数据模拟编号写入和冲突，M4 才做真实导入与逐条核对。

## M3 块编辑器和图片

使用已安装的 BlockNote Core，自定义中文工具栏。v1 段落读取兼容，编辑时写入 v2。草稿防抖保存，已发布和已定时内容仅手动提交，避免编辑时直接上线。当前标签页暂存未发送的编辑，冲突保留现场。原图仅限管理员访问。公开阅读按当前可访问正文引用授权，历史版本只阻止删除，不授予公开访问权限。历史恢复只覆盖标题、摘要、正文和正文版本，不修改可见性和永久编号。

## M3 已实现的接口

- POST /api/v1/media/upload 使用 multipart/form-data，文件字段 file。服务端限制流长度，用 Sharp 检查格式、尺寸并解码，临时目录完成后原子重命名，失败清理。存储键仅保存在服务端。
- GET /api/v1/media 支持 q、page、pageSize。GET、PATCH、DELETE /api/v1/media/{id} 分别获取详情、更新 altText、删除未引用文件。GET /api/v1/media/{id}/references 列出正文和历史引用。
- GET /api/v1/media/{id}/file 支持 variant=display、thumb、original。图片按当前发布状态授权，禁止公开访问 original，响应使用 no-store。图片不经过 Next 图片缓存。
- GET /api/v1/posts/{id}/revisions 获取版本列表。GET /api/v1/posts/{id}/revisions/{revisionId} 获取快照。POST /api/v1/posts/{id}/revisions/{revisionId}/restore 提交当前 version，恢复时同步生成回退快照。
- contentSchemaVersion=2，contentJson 存储 BlockNote 块树，最多 4000 块、12 层。外部输入拒绝不支持的块及非媒体库图片。数据库已有未知格式时显示占位并禁止编辑覆盖。旧版段落保持可读。
- 数据库 0002_media_revisions.sql 新增 post_revisions、media、media_variants、media_references。文章保存、旧版快照、当前与历史图片引用共用 SQLite 事务。迁移没有变动 public_ids 或 Typecho 副本。
