#!/usr/bin/env bash
set -euo pipefail
# Use an isolated project so this check never mounts a site's volume.
export COMPOSE_FILE=compose.yaml
export COMPOSE_PROJECT_NAME="inknest-test-$(openssl rand -hex 6)"
export INKNEST_IMAGE="${1:?Supply a local image tag}"
export INKNEST_PORT=3297
export APP_URL="http://127.0.0.1:$INKNEST_PORT"
export APP_SECRET="$(openssl rand -hex 32)"
cleanup() {
  if [ "$?" -ne 0 ]; then docker compose logs --tail 60 inknest; fi
  docker compose down --volumes
}
trap cleanup EXIT
docker compose up -d --wait --wait-timeout 120 --pull never --no-build
docker compose exec -T inknest pnpm db:check
docker compose exec -T inknest pnpm owner:setup >/dev/null
docker compose exec -T inknest pnpm migration:inspect --help
docker compose exec -T inknest sh -ec '
  test "$(id -u)" != 0
  test ! -e /app/.env
  test ! -e /app/legacy
  test ! -e /app/.git
  test ! -e /app/data
  test ! -e /app/imports
  test ! -e /app/.playwright
  test -f /data/database/cms.sqlite
  touch /data/volume-check
'
curl -fsS "$APP_URL/api/v1/system/health"
curl -fsS "$APP_URL/" >/dev/null
docker compose up -d --force-recreate --wait --wait-timeout 120 --pull never --no-build
docker compose exec -T inknest test -f /data/volume-check
docker compose exec -T inknest test ! -d /data/backups

# Stream only the portable bundle to a new container without the source volume.
docker compose exec -T inknest pnpm backup:export /tmp/bundle
docker compose exec -T inknest tar -C /tmp -cf - bundle |
  docker run --rm -i --network none -e APP_URL -e APP_SECRET \
    -e DATA_DIR=/tmp/restored -e DATABASE_URL=file:/tmp/restored/database/cms.sqlite \
    "$INKNEST_IMAGE" sh -ec '
      tar -C /tmp -xf -
      pnpm backup:verify /tmp/bundle
      pnpm backup:restore /tmp/bundle /tmp/restored
      pnpm db:prepare
      pnpm db:check
    '
curl -fsS "$APP_URL/api/v1/system/health"
