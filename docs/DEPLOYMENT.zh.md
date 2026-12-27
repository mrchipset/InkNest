# 用 Docker Compose 部署 InkNest

适用于 Linux x86-64、Docker Compose v2 或更新版本。以下命令在同一部署目录的 POSIX Shell 中执行。使用单个应用实例和本地持久磁盘。示例默认只监听宿主机的 `127.0.0.1:3000`，由同一台主机的反向代理提供公网 HTTPS。

## 首次部署

从对应的 GitHub Release 下载 `compose.yaml`，放入空目录。该文件默认使用固定版本的 GHCR 镜像。也可以在仓库根目录从源码构建。

```sh
umask 077
test ! -e .env && printf 'APP_URL=http://localhost:3000\nAPP_SECRET=%s\nSITE_TIMEZONE=UTC\n' "$(openssl rand -hex 32)" > .env
```

已有 `.env` 时保留原文件。将 `APP_URL` 改为浏览器访问的完整源地址，例如 `https://blog.example.org`，不要带路径或末尾斜杠。本地测试可用 `http://localhost:3000`。保持 `APP_SECRET` 为固定的 64 位十六进制随机字符串，单独保管并备份。站点时区可设为 `Asia/Shanghai`。

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --wait
docker compose exec inknest pnpm owner:setup
```

打开 `APP_URL` 对应站点的 `/admin`，在 15 分钟内输入终端显示的初始化码并创建管理员。仅首次部署需要此步骤。启动异常时运行 `docker compose ps` 和 `docker compose logs --tail 100 inknest`。

### 使用本地镜像

若镜像尚未公开、需要自定义主题或希望自己构建，在源码根目录执行以下命令，替换上面的拉取和启动步骤。首次启动后仍需执行 `docker compose exec inknest pnpm owner:setup`。将 `INKNEST_IMAGE=inknest:local` 写入部署用的 `.env` 可跨终端保留选择。

```sh
docker build -t inknest:local .
export INKNEST_IMAGE=inknest:local
docker compose up -d --wait --pull never
```

## 配置和数据

- Compose 将命名卷 `inknest-data` 挂载到 `/data`。数据库位于 `/data/database/cms.sqlite`，媒体位于 `/data/uploads/`，首次保存外观后生成 `/data/site.json`。容器以非 root 用户运行。宿主机开发目录的 `./data` 不会自动导入。
- 保持部署目录名或 Compose 项目名稳定。新项目通常会分配新卷。不要对正式站点执行 `docker compose down -v`，这会删除卷。
- 改宿主机端口时设置 `INKNEST_PORT` 并同步修改反向代理和健康检查命令。代理应转发原始 Host 和协议，为上传预留超过 20 MiB 的请求体限制，避免缓存后台、会话接口和私有媒体。
- 导入 Typecho 时，按[迁移指南](MIGRATION.zh.md)准备独立源目录。使用只读挂载先检查，确认后再按指南导入。不要把源站快照放入镜像。

```sh
docker compose run --rm --no-deps -v "$PWD/imports/typecho:/source:ro" inknest pnpm migration:inspect --source /source
```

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

使用新版本的 Compose 文件或更新 `INKNEST_IMAGE`，例如 `ghcr.io/mrchipset/inknest:0.4.5-beta`。固定版本标签不会自动跟随其他版本。自建镜像需要重新构建并跳过拉取。

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --wait
docker compose exec -T inknest pnpm db:check
curl -fsS http://127.0.0.1:3000/api/v1/system/health
```

启动时会初始化新库或在迁移前备份已有库，普通重启只检查当前库。升级后抽查登录、历史文章链接和图片。

恢复时，使用旧版本的 Compose 文件、旧配置和**全新的项目名及数据卷**。设置 `dest` 为备份目录的绝对路径，确保原站已停止或改用空闲端口。不要将旧版本程序直接连到已升级的数据库。

```sh
docker compose create inknest
docker compose cp -a "$dest/." inknest:/data/
docker compose up -d --wait
docker compose exec -T inknest pnpm db:check
```

验证文章、图片、外观和管理员登录后再切换流量，保留原卷直到确认恢复完成。
