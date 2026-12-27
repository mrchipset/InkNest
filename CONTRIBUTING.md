# Contributing to InkNest

Issues and pull requests are welcome in English or Chinese. For a large change, open an issue first and describe the use case.

## Develop locally

1. Follow [the setup guide](README.md) or [中文指南](README_zh.md) using Node from `.nvmrc` and the pnpm version in `package.json`.
2. Work on a branch with synthetic posts and images. Keep personal exports, SQLite files, secrets and test reports out of commits.
3. Preserve numeric permalinks and visibility rules. Test as a signed-out visitor. Private notes and unlisted posts must stay out of public discovery.
4. Add a regression test. For schema changes, generate and review a Drizzle migration and try it against a disposable database.

## Before opening a pull request

Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm test:e2e`. Install Chromium once with `pnpm exec playwright install chromium`. Browser tests use port 3197. For container changes, run `docker build -t inknest:test .` and `bash scripts/docker-smoke.sh inknest:test` with port 3297 free.

Use focused commits with English subjects. Describe the change, tests, compatibility impact and any deployment steps. Include sanitized screenshots for UI changes. Update the English and Chinese guides together.

Do not post secrets or private site data in issues. For sensitive reports use a private channel with the maintainer. Contributions are licensed under the [MIT License](LICENSE).
