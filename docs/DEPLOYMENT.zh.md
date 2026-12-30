# 用 Docker Compose 部署 InkNest

适用于 Linux x86-64、Docker Compose v2 或更新版本。以下命令在同一部署目录的 POSIX Shell 中执行。使用单个应用实例和本地持久磁盘。示例默认只监听宿主机的 `127.0.0.1:3000`，由同一台主机的反向代理提供公网 HTTPS。

## 首次部署

从 GitHub 下载包含 Dockerfile 的最新源码包并解压，或克隆仓库。以下命令在包含 `Dockerfile` 和 `compose.yaml` 的源码根目录运行，单独下载 Compose 文件无法构建。

```sh
umask 077
test ! -e .env && printf 'APP_URL=http://localhost:3000\nAPP_SECRET=%s\nSITE_TIMEZONE=UTC\n' "$(openssl rand -hex 32)" > .env
```

已有 `.env` 时保留原文件。将 `APP_URL` 改为浏览器访问的完整源地址，例如 `https://blog.example.org`，不要带路径或末尾斜杠。本地测试可用 `http://localhost:3000`。保持 `APP_SECRET` 为固定的 64 位十六进制随机字符串，单独保管并备份。站点时区可设为 `Asia/Shanghai`。

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec inknest pnpm owner:setup
```

打开 `APP_URL` 对应站点的 `/admin`，在 15 分钟内输入终端显示的初始化码并创建管理员。仅首次部署需要此步骤。启动异常时运行 `docker compose ps` 和 `docker compose logs --tail 100 inknest`。

## 配置和数据

- Compose 将命名卷 `inknest-data` 挂载到 `/data`。数据库位于 `/data/database/cms.sqlite`，媒体位于 `/data/uploads/`，首次保存外观后生成 `/data/site.json`。容器以非 root 用户运行。宿主机开发目录的 `./data` 不会自动导入。
- 保持部署目录名或 Compose 项目名稳定。新项目通常会分配新卷。不要对正式站点执行 `docker compose down -v`，这会删除卷。
- 改宿主机端口时设置 `INKNEST_PORT` 并同步修改反向代理和健康检查命令。代理应转发原始 Host 和协议，为上传预留超过 20 MiB 的请求体限制，避免缓存后台、会话接口和私有媒体。
- 导入 Typecho 时，按[迁移指南](MIGRATION.zh.md)准备独立源目录。使用只读挂载先检查，确认后再按指南导入。不要把源站快照放入镜像。

```sh
docker compose run --rm --no-deps -v "$PWD/imports/typecho:/source:ro" inknest pnpm migration:inspect --source /source
```

## 后台维护与恢复

M8.2 增加[系统设置与诊断](USAGE.zh.md#系统设置与诊断)。部署级设置保存在 `DATA_DIR/.inknest-settings.json`，切换内容实例后继续生效。服务器进程启动后负责定时发布，无需另配 cron。使用单实例常驻 Node 服务。运行日志写入 `DATA_DIR/.inknest-events.jsonl`，达到约 512 KiB 后轮转并保留一份旧日志。后台创建的整站备份在 `backups/` 下另有对应的隐藏登记文件，删除登记文件会使该备份脱离自动清理。整站内容导出不含这些部署文件，跨主机迁移时请单独保存设置并重新确认清理策略。不要将运行日志公开发布。

从 M8.1 开始，管理员可进入 `/admin/maintenance`（系统维护）。页面列出 `DATA_DIR/backups/` 下的整站备份目录。目录名以英文字母或数字开头，只使用字母、数字、下划线和连字符，最多 120 个字符。迁移前自动生成的单个 SQLite 快照与整站备份分开保存和使用。只有可信的站点运维人员可以往此目录写文件。

1. 点击「创建备份」。系统会自动校验新备份，再显示创建时间、大小和文件数。已有备份可随时点击「校验」。备份以明文保存在同一个磁盘，仍需单独加密保存异机副本。
2. 停止外部导入、数据库迁移和文件同步。确认有空间存放一份恢复前备份和一份恢复实例，再点击「进入维护模式」。首页、文章和普通 API 暂时返回 HTTP 503。管理员仍可从 `/admin` 登录并进入维护页。登录、退出、维护操作和健康检查仍可用。若系统提示有操作进行中，请等它完成后重试。
3. 选中整站备份，点击「恢复」，输入**当前管理员密码**。系统校验来源，自动创建并复核一份 `before-` 开头的恢复前备份，在新目录恢复数据，检查管理员身份、数据库及媒体。仅接受同一管理员 ID 的备份。
4. 恢复成功后站点自动开放。用当前账号和密码重新登录，核对文章、图片、专栏、知识库权限和外观。旧会话全部失效，恢复库的 Agent 令牌全部撤销并停用。按需在 Agent 管理中重新生成令牌并启用，更新调用端的凭据。
5. 如果检查未通过，原站保持选中，维护模式继续生效。检查原因后可重试或点击「退出维护模式」。切换成功后若要撤回，再次开启维护模式，选择页面标出的「恢复前备份」执行恢复。切换期间网络断开时，先刷新维护页确认状态，避免重复操作。

部署仍使用原来的 `DATA_DIR` 和 `DATABASE_URL`。恢复实例位于 `DATA_DIR/instances/<编号>/`，`.inknest-state.json` 记录当前实例与维护状态。切换通过原子替换状态文件完成，应用按需重新打开数据库，重启后沿用相同选择。不要删除或单独覆盖状态文件，也不要编辑旧库来修改线上数据。原目录和历史实例不会自动清理。整卷迁移必须包含隐藏文件。只运行一个站点进程，并使用支持本地 SQLite 文件锁的持久卷。

## 整站备份与恢复演练

适用于 M8.0 及之后的代码。使用与导出时相同的 Git 版本、依赖和迁移文件进行恢复。备份是一个目录，包含独立的 SQLite 快照、库中登记的原图及衍生图、已有的 `site.json`、数据目录中已有的 `themes/` 和 `plugins/` 文件，以及记录应用版本、数据库迁移版本、文件大小与 SHA-256 的 `manifest.json`。主题源码随 Git 部署。日志、旧备份、无数据库记录的散落文件、环境变量与项目源码不在备份中。

命令在项目根目录执行。示例使用默认的本地数据目录。目标的父目录必须存在且可写，每次选择未使用过的名称。SQLite 支持在线快照，媒体和外观文件逐个复制。需要同一时点的完整副本时，先暂停写入，避免同时删除媒体、修改外观或执行迁移。

```sh
pnpm backup:export ./data/backup-01
pnpm backup:verify ./data/backup-01
pnpm backup:restore ./data/backup-01 ./data/rehearsal-01
```

校验会检查清单、文件内容、迁移历史、数据库完整性、外键、媒体路径和原图校验值。恢复会在目标旁创建临时目录，重新验证后才改名。遇到缺图、内容损坏、符号链接、迁移版本不一致或目标已存在时命令失败，不切换当前站点。不要手动改清单绕过错误。先核对程序版本，再从可信副本重试。

要核查恢复结果，可在独立进程中指定恢复目录。无论原数据库文件名是什么，恢复后统一放在 `database/cms.sqlite`。以下 POSIX 命令只对这次检查生效。

```sh
DATA_DIR=./data/rehearsal-01 DATABASE_URL=file:./data/rehearsal-01/database/cms.sqlite pnpm db:check
```

Docker Compose 可在已挂载的数据卷内完成同样的演练。下面的命令不会替换运行中的数据库。

```sh
docker compose exec -T inknest pnpm backup:export /data/backup-01
docker compose exec -T inknest pnpm backup:verify /data/backup-01
docker compose exec -T inknest pnpm backup:restore /data/backup-01 /data/rehearsal-01
docker compose exec -T -e DATA_DIR=/data/rehearsal-01 -e DATABASE_URL=file:/data/rehearsal-01/database/cms.sqlite inknest pnpm db:check
docker compose cp inknest:/data/backup-01 ./backup-01
```

备份含私有内容、用户资料、会话与访问凭据的数据库记录，默认没有加密。仅从可信来源恢复，校验和不能证明来源。将备份移至加密的异机存储，单独保管原环境配置和应用源码，不要放进公开目录或 Git。正式切换前还应独立启动副本，验证登录、公开文章、图片、私密访问限制与外观。当前 CLI 不负责停止原站和自动回滚。

## 上线前在干净环境验收

1. 保留当前部署版本、Compose 项目名、卷名、环境配置和最后一次校验通过的整站备份。记录站点时区、上传上限、清理策略以及待发布队列。恢复端启动会处理到期任务，演练时不要接入生产流量。
2. 在独立主机或隔离的 Docker 环境构建对应版本。下列冒烟测试需要 Bash、OpenSSL、curl、Docker Compose 和空闲的本机 3297 端口。脚本自动生成独立项目名和密钥，验证首次安装、重建持久化、备份及无网络新容器恢复，结束后清理测试项目和测试卷。

```sh
docker build -t inknest:check .
bash scripts/docker-smoke.sh inknest:check
```

3. 旧站迁移先运行[完整演练](MIGRATION.zh.md#正式导入前先演练)。已有 InkNest 站点则将可信备份传到恢复主机。在仓库根目录准备与备份匹配的依赖和独立环境配置，确认目标目录不存在、端口空闲。以下示例仅在子 Shell 生效，假设备份位于仓库外的私有目录且已运行 `pnpm build`。使用临时密钥，限制监听地址，独立浏览器配置中登录，避免同主机不同端口共用 Cookie。

```sh
(
  set -eu
  umask 077
  export APP_URL=http://127.0.0.1:3298
  export APP_SECRET="$(openssl rand -hex 32)"
  export DATA_DIR="$PWD/data/recovered-check"
  export DATABASE_URL="file:$DATA_DIR/database/cms.sqlite"
  mkdir -p "$PWD/data"
  pnpm backup:verify ../backup-01
  pnpm backup:restore ../backup-01 "$DATA_DIR"
  pnpm db:prepare
  pnpm db:check
  pnpm start -H 127.0.0.1 -p 3298
)
```

4. 用匿名窗口核对公开文章、独立页面、旧链接、图片和站点外观。在搜索、RSS、站点地图、`/llms.txt` 和 Markdown 入口检查私有内容不可见。直接打开私有文章和未公开图片也应失败。用管理员登录核对知识库、草稿、原图与系统诊断。检查窄屏和键盘操作，用 Tab 和 Enter 跳过导航进入主要内容。
5. 记录程序版本、文件数量、校验结果与异常。任何一步失败都保持原站路由和数据卷不变，检查原站健康接口和登录，从可信副本重试。切换前停止原站写入并重新导出、核验最新数据，恢复生产域名和独立保管的配置。切换后如有新写入，回退前先保存增量，避免丢失。演练目录含私有数据，停服后及时清理。

## 升级前备份

先创建并验证 SQLite 快照，再短暂停机复制整个数据目录，包含上传、外观、数据库及其 WAL 文件。以下归档复制示例需要有权限保留卷内文件的 UID 和 GID。若复制中断，检查备份后用 `docker compose start inknest` 启动原站。

```sh
set -e
umask 077
dest="backup-$(date +%Y%m%d-%H%M%S)"
mkdir "$dest"
docker compose exec -T inknest pnpm backup:create
docker compose stop inknest
docker compose cp -a inknest:/data/. "$dest/"
docker compose start inknest
test -s "$dest/database/cms.sqlite"
```

把备份移到另一块磁盘，另存旧版 Compose 文件和加密保管的环境配置。只复制数据库不能恢复图片和站点外观。

## 升级与恢复

备份后更新同一目录中的源码，保留 `.env` 和项目名，再重新构建。

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T inknest pnpm db:check
curl -fsS http://127.0.0.1:3000/api/v1/system/health
```

启动时会初始化新库或在迁移前备份已有库，普通重启只检查当前库。升级后抽查登录、历史文章链接和图片。

恢复时，使用旧版完整源码、旧配置和**全新的项目名及数据卷**。设置 `dest` 为备份目录的绝对路径，确保原站已停止或改用空闲端口。不要将旧版本程序直接连到已升级的数据库。

```sh
docker compose build inknest
docker compose create inknest
docker compose cp -a "$dest/." inknest:/data/
docker compose up -d --wait
docker compose exec -T inknest pnpm db:check
```

验证文章、图片、外观和管理员登录后再切换流量，保留原卷直到确认恢复完成。
