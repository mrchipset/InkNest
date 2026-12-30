# InkNest · 墨巢

**你的文字，你的知识，你的空间。**

[English](./README.md) · 简体中文

[![CI](https://github.com/mrchipset/InkNest/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mrchipset/InkNest/actions/workflows/ci.yml)
[![MIT 许可](https://img.shields.io/badge/license-MIT-176653)](LICENSE)

[Docker 部署](docs/DEPLOYMENT.zh.md) · [版本发布](https://github.com/mrchipset/InkNest/releases) · [参与贡献](CONTRIBUTING.md)

InkNest 是一款可自托管的个人内容管理系统。你可以用同一个编辑器写博客、发布独立页面，也可以把不想公开的想法留在私人笔记里。正文存入 SQLite，图片保存在自己的磁盘上。

**[v1.0.0-rc.1 候选版](docs/releases/v1.0.0-rc.1.md#中文说明)** 建议在独立环境中试用。[Typecho 导入工具](docs/MIGRATION.zh.md) 支持 SQLite 快照、完整迁移演练、增量导入、验证及批次回滚。新内容默认导入为私密草稿。

[系统设置与诊断](docs/USAGE.zh.md#系统设置与诊断)支持站点时区、上传限制、日志筛选、数据库与磁盘检查、诊断报告导出及备份保留策略。服务每 15 秒检查定时发布，无需读者访问。自动清理默认关闭。

在 [专栏管理](docs/USAGE.zh.md#专栏与系列教程) 中编排章节、选择首页推荐。读者可以从 `/series` 浏览专栏，按章节连续阅读并在本地保存进度。

![InkNest 首页及示例文章](docs/images/home.png)

[配置写作 Agent](docs/MCP.zh.md)，通过本地 MCP 和 HTTPS 上传配图、提交私密草稿，由管理员接管审核。

## 主要功能

- **[阅读技术文章](docs/USAGE.zh.md#阅读技术文章)**　支持本地续读、字体与版宽设置、专注模式、手机目录、代码行链接、图片缩放和 Markdown 导出。

- **[访问统计与仪表盘](docs/USAGE.zh.md#访问统计与仪表盘)**　登录后台查看浏览量、访客、来源和热门内容，单独分析 Agent、爬虫、Markdown 和索引请求。统计默认保留 90 天，可手动关闭。

- **块编辑器**　输入 `/` 可插入标题、列表、引用、代码、表格和图片，也可以导入、导出 Markdown。
- **草稿与历史版本**　停止输入后自动保存草稿。刷新页面可在当前标签页恢复未提交的修改，也可以查看历史版本并恢复为草稿。
- **可见性控制**　文章和页面可设为公开、仅链接或私密。拿到“仅链接”地址的人都能阅读，私人笔记则始终只有自己可见。
- **独立页面**　在 `/admin/pages` 创建 `/about`、`/projects` 等页面，选择主题模板、加入导航并拖拽排序。详见[页面管理](docs/USAGE.zh.md#独立页面)。
- **永久链接**　文章发布在 `/archives/1/` 后，修改标题或别名都不会改变地址。
- **媒体库**　直接粘贴截图或拖入图片，自动生成 WebP 展示图和缩略图。正文或历史版本仍在引用的图片不能删除。

## 知识库

迁移数据库后，登录并进入 `/admin/knowledge`。笔记和集合仅登录可见，笔记无法发布或定时发布。支持目录拖拽、全局图谱、笔记检查、Markdown 批量导入导出与 Obsidian 文件夹导入。用 `[[标题]]`、`[[别名|显示文字]]` 或 `[[#42]]` 建立双向链接，创建缺失笔记，查看关系图，按顺序整理集合。后台搜索与公开搜索使用独立的 SQLite FTS5 索引。详见[使用指南](docs/USAGE.zh.md#知识库)。

## 前台与外观

读者可在 `/archives` 按月浏览，在 `/categories` 和 `/tags` 筛选文章，或用 `/search` 搜索标题、摘要和正文。这些列表只收录已发布的公开文章。阅读页提供目录、阅读进度、上一篇和下一篇，以及按标签和分类匹配的相关文章。顶部按钮可在跟随系统、浅色和深色之间切换。

进入 `/admin/appearance` 修改站名、首页标题、简介、Logo 和导航。保存 Logo 时系统会公开一份缩略图副本。要取消展示，请在这里恢复默认图标并保存。

[主题定制指南](docs/THEMES.zh.md) 从添加「关于我」导航开始，演示如何修改深浅色配色、制作纯文字横幅，以及如何维护独立的主题目录。

<details>
<summary>查看文章阅读页</summary>

![带文章目录和 Markdown 代码示例的阅读页](docs/images/reader.png)

</details>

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

在后台「系统维护」中创建、校验和恢复整站备份。恢复需要维护模式和当前管理员密码，成功后重新登录并重新配置 Agent 令牌。详见[后台维护与恢复](docs/DEPLOYMENT.zh.md#后台维护与恢复)。

使用容器部署时请参阅 [Docker Compose 指南](docs/DEPLOYMENT.zh.md)，了解首次启动、持久化卷、版本升级和数据恢复。

InkNest 采用 Next.js App Router、TypeScript、Drizzle ORM、SQLite、BlockNote 和 Sharp，部署时运行一个常驻 Node.js 进程。

- `pnpm env:init` 会生成带随机密钥的 `.env`。已有该文件时跳过此步，配置项见[环境变量示例](./.env.example)。
- 将 `APP_URL` 设为站点对外使用的 HTTPS 地址，末尾不加斜杠。将 `DATA_DIR` 放在持久化磁盘上，避开公开静态目录。
- 按顺序执行 `pnpm db:migrate`、`pnpm db:check`、`pnpm build` 和 `pnpm start`。
- `pnpm backup:create` 仅生成 SQLite 快照。[整站备份与恢复演练](docs/DEPLOYMENT.zh.md#整站备份与恢复演练)使用 `pnpm backup:export`、`pnpm backup:verify` 和 `pnpm backup:restore`，恢复只写入新目录。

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

M7.0 支持 [SEO、GEO 和 RSS](docs/USAGE.zh.md#公开内容分发)。Agent 可以通过 `/llms.txt` 发现公开文章和独立页面，无需令牌即可读取 Markdown 正文。读者可以订阅 `/rss.xml`。内置 AI 写作与知识库问答安排在 V1.0 之后的 M9。

设计文档包含尚未实现的功能，实际进度以开发路线图为准。
