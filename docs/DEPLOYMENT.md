# Deploy InkNest with Docker Compose

Use a Linux x86-64 host, Docker Compose v2 or newer, one application instance and persistent local storage. Run the commands from one deployment directory in a POSIX shell. The default port binds to `127.0.0.1:3000` for a reverse proxy on the same host.

## First start

Download `compose.yaml` from the matching GitHub Release into an empty directory. It selects a versioned GHCR image. You can also build from a checkout.

```sh
umask 077
test ! -e .env && printf 'APP_URL=http://localhost:3000\nAPP_SECRET=%s\nSITE_TIMEZONE=UTC\n' "$(openssl rand -hex 32)" > .env
```

Keep any existing `.env`. Set `APP_URL` to the exact browser origin such as `https://blog.example.org`, without a path or trailing slash. Local testing can use `http://localhost:3000`. Keep the random 64-character hexadecimal `APP_SECRET` stable and store an encrypted backup separately. Set `SITE_TIMEZONE` to your preferred timezone.

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --wait
docker compose exec inknest pnpm owner:setup
```

Open `/admin` on that origin and enter the setup code within 15 minutes. Create the owner only once. For startup issues, run `docker compose ps` and `docker compose logs --tail 100 inknest`.

### Local builds

If the package is unavailable or you maintain your own theme, run these commands in the checkout instead of pulling and starting the published image. On first start, also run `docker compose exec inknest pnpm owner:setup`. To persist the selection across shells, add `INKNEST_IMAGE=inknest:local` to the deployment environment file.

```sh
docker build -t inknest:local .
export INKNEST_IMAGE=inknest:local
docker compose up -d --wait --pull never
```

## Data and configuration

- The named volume `inknest-data` mounts at `/data`. It holds `database/cms.sqlite`, `uploads/` and `site.json` after the first appearance save. The container runs as a non-root user. Your development `./data` is separate.
- Keep the directory or Compose project name stable. A new project usually gets a new volume. Avoid `docker compose down -v` on a real site because it deletes volumes.
- Set `INKNEST_PORT` to change the host port. Update your proxy and health check commands accordingly. Terminate HTTPS at the proxy, forward the original host and protocol, allow upload bodies larger than 20 MiB and bypass caching for admin routes, sessions and private media.
- For Typecho, follow the [migration guide in Chinese](MIGRATION.zh.md). Inspect a read-only snapshot before importing. Keep backups outside the build context.

```sh
docker compose run --rm --no-deps -v "$PWD/imports/typecho:/source:ro" inknest pnpm migration:inspect --source /source
```

## Back up before an upgrade

Create a verified SQLite snapshot, then stop the service briefly to copy the entire data directory, including uploads, appearance settings and any WAL files. Archive mode requires permission to preserve numeric user and group IDs. If copying fails, investigate and run `docker compose start inknest` to bring the original site back.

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

Keep a copy on separate storage alongside the old Compose file and protected environment settings. The SQLite snapshot alone cannot restore uploads or appearance settings.

## Upgrade and restore

Use the new Compose file or change `INKNEST_IMAGE` to the intended version, for example `ghcr.io/mrchipset/inknest:0.4.5-beta`. A fixed tag stays on that version. For a local build, rebuild and skip the pull.

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --wait
docker compose exec -T inknest pnpm db:check
curl -fsS http://127.0.0.1:3000/api/v1/system/health
```

Startup initializes new databases, backs up existing databases before a pending migration and checks current databases on restart. Verify login, old permalinks and images.

For recovery, use the old Compose file and configuration with **a new project name and a fresh volume**. Set `dest` to the absolute backup path and stop the original service or choose a free port. Avoid running an older image against an upgraded database.

```sh
docker compose create inknest
docker compose cp -a "$dest/." inknest:/data/
docker compose up -d --wait
docker compose exec -T inknest pnpm db:check
```

Verify posts, media, appearance and sign-in before switching traffic. Keep the old volume until recovery is confirmed.
