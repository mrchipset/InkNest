# 从 Typecho 导入 InkNest

当前 CLI 支持部署在域名根目录的 Typecho SQLite 站点。文章路径为 `/archives/[cid:digital]/`，独立页面为 `/[slug].html`。其他路由需先适配。源数据库以只读方式打开。迁移工具和运行时依赖随仓库提供，运行时依赖中已包含 tsx。使用 Docker 时参见[部署指南](DEPLOYMENT.zh.md)中的只读挂载示例。只部署 Next.js 构建产物时，请在带完整依赖的维护环境中挂载同一套目标数据运行命令。

## 正式导入前先演练

在仓库根目录运行以下命令。源目录结构见下一节。无需准备目标站或初始化管理员。

```sh
pnpm migration:rehearse ./imports/typecho
```

使用已构建的本地镜像时，可以只读挂载旧站导出目录。下例使用 POSIX Shell，镜像标签按实际版本替换。

```sh
docker run --rm --network none --mount "type=bind,src=$PWD/imports/typecho,dst=/source,readonly" inknest:local pnpm migration:rehearse /source
```

演练在系统临时目录生成管理员、密钥和独立数据库。它先预演和导入，再重复导入并要求零变更，校验整站备份，恢复到新目录。程序会故意破坏临时备份副本，确认恢复失败不会创建目标或影响原测试库登录。最后重新打开恢复库，对照源站复核内容，逐条检查私有草稿，并检查每张图片的原图、展示图和缩略图是否仅管理员可读。

出现错误时进程返回非零值。警告需要人工复核，尤其是被排除的评论、无法解析的站内链接和转为文本的图片。演练不会发布文章，也不会把演练库留作正式站点。预留足够空间同时存放导入库、备份和恢复副本。正常结束或抛错时程序会清理临时目录，若进程被强制终止，请检查系统临时目录中的 `inknest-rehearsal-*` 私有数据。

## 1. 分开准备源站和目标站

旧站停止写入后导出一致的 SQLite 快照和同一时点的上传目录。如果使用 WAL，请使用 SQLite 的在线备份或停写后完整备份，避免遗漏未合并的内容。复制到私有目录，保持图片原有层级。

```text
imports/typecho/
├── typecho.sqlite
├── uploads/
│   └── YYYY/MM/...
└── migration.json    可选
```

可以直接使用符合上述结构的目录。CLI 默认识别表前缀和站点 URL。多套表共存或文件名不同时，填写下列配置。所有路径都在源目录内解析。

```json
{
  "adapter": "typecho",
  "sourceId": "personal-blog",
  "database": "typecho.sqlite",
  "uploads": "uploads",
  "tablePrefix": "typecho_",
  "sourceUrl": "https://blog.example.org"
}
```

同一来源每次导入都应使用相同的 sourceId。省略时根据源站域名和路径生成。首次导入后不要改成另一套标识。不要将数据库、上传目录、报告或备份放进 public 或 Git。报告包含原作者显示名、旧 ID、文件路径和新旧映射。

在仓库根目录执行命令。目标由环境变量或 .env 中的 DATA_DIR 和 DATABASE_URL 决定。首次部署按 [使用指南](USAGE.zh.md) 安装并初始化管理员。请在生产环境重新导入最新的旧站快照，测试库的会话、测试文章、ID 映射和测试文件留在测试环境。

## 2. 检查、预演、导入

```sh
pnpm migration:inspect --source ./imports/typecho
pnpm db:migrate
pnpm db:check
pnpm migration:import --source ./imports/typecho --dry-run
```

inspect 只检查源。db:migrate 会更新目标数据库结构，已有数据库会先生成快照。dry-run 会核对目标 ID、内容转换、附件、映射和冲突，不写入业务数据或图片。请核实目标环境、errors、warnings、counts 和 publicIds。遇到目标 URL 冲突，新站已有地址优先，报告给出新地址，导入文章中的站内链接会重写。独立页面地址在目标可见时返回 308。

正式操作前备份 SQLite 和整个 uploads，暂停目标站写入。以下命令按私密草稿导入新文章和页面，方便逐篇检查。

```sh
pnpm migration:import --source ./imports/typecho
pnpm migration:verify --source ./imports/typecho
```

若希望**直接公开原站已发布且没有密码的文章和页面**，首次导入时改用下面的命令，先带相同选项预演。隐藏、私密、草稿及密码保护内容仍为私密草稿。

```sh
pnpm migration:import --source ./imports/typecho --publish --dry-run
pnpm migration:import --source ./imports/typecho --publish
pnpm migration:verify --source ./imports/typecho
```

在尚未对外开放的服务器上验证首页、旧文章 URL、图片、ZIP 下载和受限内容，再切换域名。verify 校验数据库完整性、源数据与目标记录指纹、图片原件哈希、变体路径与大小、正文图片引用和分类标签关系。HTTP、反向代理、DNS 及实际排版需要单独检查。为保留纯 JSON 报告，可用 `pnpm --silent migration:verify --source ./imports/typecho > ./data/verify.json`。退出码 0 表示成功，1 表示执行异常，2 表示发现冲突或验证失败。警告需要人工复核。

## 3. 重跑与冲突

- 相同输入会跳过映射未变化的对象。新增内容可直接重跑。源站删除的内容保留在目标并报告。默认不会批量删除。
- 对于源文章的修改，先执行 `pnpm migration:import --source ./imports/typecho --update --dry-run`，确认后移除 --dry-run。已公开文章的更新会直接生效。使用 --update 和 --publish 可将此前原样导入的私密草稿按源站状态公开。
- 已在目标手动修改、删除的记录或源分类、标签、附件的变更会阻止整批写入。请人工核对。更改来源标识来绕过检测可能造成重复。
- 写入前在 DATA_DIR/backups 创建经过校验的 SQLite 快照。导入时请记录输出的 runId。无变更时不产生新批次。冲突检查期间如有其他写入，重新预演。
- 文章归当前管理员。原作者编号与显示名保存在批次报告中。不会导入密码、会话、评论或运行 PHP 插件。部分旧主题短代码、复杂 HTML、表格样式及外链可能需要手工整理。外部资源不会自动下载。
- 附件支持 JPEG、PNG、WebP、GIF 和 ZIP，单文件受 MAX_UPLOAD_BYTES 限制。待新增的图片及变体和 ZIP 合计上限 256 MiB。动图展示使用首帧。ZIP 按原始字节保留，不解压、不执行，仅管理员或可访问当前引用文章的访客可以下载。请先检查旧站附件是否适合公开。

## 4. 回滚

将 RUN_UUID 替换为报告中的批次编号，先试运行。按批次从新到旧操作。

```sh
pnpm migration:rollback --run RUN_UUID --dry-run
pnpm migration:rollback --run RUN_UUID
pnpm db:check
```

回滚预演在临时 SQLite 副本执行。正式回滚前另存快照。批次新增内容会移除，更新的文章恢复到上次导入时的内容，复用的图片和分类保留。检查到后续编辑或共享依赖时会拒绝回滚。该批次新增的图片原件与变体移至快照旁的 .uploads 目录。请核对警告并保留快照。已发放的数字 ID 不会自动释放。若需完全复原 ID 分配状态，请在独立环境恢复迁移前的整套备份。
