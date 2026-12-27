# InkNest · 墨巢

**你的文字，你的知识，你的空间。**

[English](./README.md) · 简体中文

InkNest 是一款可自托管的个人内容管理系统。你可以用同一个编辑器写博客、发布独立页面，也可以把不想公开的想法留在私人笔记里。正文存入 SQLite，图片保存在自己的磁盘上。

**当前为迁移测试版，已完成 M0–M4。** [Typecho 导入工具](docs/MIGRATION.zh.md) 支持 SQLite 快照、模拟迁移、增量导入、验证及批次回滚。新内容默认导入为私密草稿。

## 主要功能

- **块编辑器**　输入 `/` 可插入标题、列表、引用、代码、表格和图片，也可以导入、导出 Markdown。
- **草稿与历史版本**　停止输入后自动保存草稿。刷新页面可在当前标签页恢复未提交的修改，也可以查看历史版本并恢复为草稿。
- **可见性控制**　文章和页面可设为公开、仅链接或私密。拿到“仅链接”地址的人都能阅读，私人笔记则始终只有自己可见。
- **永久链接**　文章发布在 `/archives/1/` 后，修改标题或别名都不会改变地址。
- **媒体库**　直接粘贴截图或拖入图片，自动生成 WebP 展示图和缩略图。正文或历史版本仍在引用的图片不能删除。

## 本地启动

准备好 **Node.js 22.23.3** 和 **pnpm 10.19.0**，首次安装时克隆仓库并执行以下命令。

```sh
git clone https://github.com/mrchipset/InkNest.git
cd InkNest
pnpm install --frozen-lockfile
pnpm env:init
pnpm db:migrate
pnpm db:check
pnpm owner:setup
pnpm dev
```

打开[管理后台](http://localhost:3000/admin)，输入 `pnpm owner:setup` 在终端显示的初始化码，创建唯一的管理员账号并登录。初始化码在 15 分钟内有效。以后启动只需执行 `pnpm dev`。

试着[新建一篇文章](http://localhost:3000/admin/posts/new)，将可见性设为**公开**，输入标题和正文。看到“已保存”后点击**发布**，就能在[网站首页](http://localhost:3000/)看到文章。修改已发布的文章时，需要手动保存才会更新线上内容。

## 部署与备份

InkNest 采用 Next.js App Router、TypeScript、Drizzle ORM、SQLite、BlockNote 和 Sharp，部署时运行一个常驻 Node.js 进程。

- `pnpm env:init` 会生成带随机密钥的 `.env`。已有该文件时跳过此步，配置项见[环境变量示例](./.env.example)。
- 将 `APP_URL` 设为站点对外使用的 HTTPS 地址，末尾不加斜杠。将 `DATA_DIR` 放在持久化磁盘上，避开公开静态目录。
- 按顺序执行 `pnpm db:migrate`、`pnpm db:check`、`pnpm build` 和 `pnpm start`。
- **数据库和图片都需要备份。** `pnpm backup:create` 只生成 SQLite 快照，请同时备份 `DATA_DIR/uploads/`。

## 开发与测试

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

[使用指南](./docs/USAGE.zh.md) · [开发路线图](./docs/TASKS.md) · [架构](./docs/ARCHITECTURE.md) · [数据库](./docs/DATABASE.md) · [API 设计](./docs/API.md)

设计文档包含尚未实现的功能，实际进度以开发路线图为准。
