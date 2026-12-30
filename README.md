# InkNest

**Your words. Your knowledge. Your space.**

English · [简体中文](./README_zh.md)

[![CI](https://github.com/mrchipset/InkNest/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mrchipset/InkNest/actions/workflows/ci.yml)
[![License MIT](https://img.shields.io/badge/license-MIT-176653)](LICENSE)

[Docker deployment](docs/DEPLOYMENT.md) · [Releases](https://github.com/mrchipset/InkNest/releases) · [Contributing](CONTRIBUTING.md)

InkNest is a self-hosted CMS for one person. Write public posts, publish standalone pages, and keep private notes in the same editor. Your content lives in SQLite and your images stay on your own disk.

**[v1.0.0-rc.1 · Release candidate](docs/releases/v1.0.0-rc.1.md)** is ready for testing on a separate installation. The interface is in Simplified Chinese. The [Typecho migration CLI](docs/MIGRATION.zh.md) supports SQLite snapshots, migration rehearsals, incremental imports, verification and rollback. New entries default to private drafts.

At `/admin/system`, owners can set the site timezone and upload ceiling, inspect disk and database health, export a diagnostic report, and review recent events. The running server checks scheduled posts and pages every 15 seconds, even without visitors. Automatic pruning of registered manual backups is off by default.

Owners can create and verify local backups at `/admin/maintenance`. Restoring requires maintenance mode and the current password. InkNest saves a verified recovery copy, checks the new instance and switches the active directory. Sign in again and reissue any required Agent tokens after restoring. [Recovery guide in Chinese](docs/DEPLOYMENT.zh.md#后台维护与恢复)

Curate tutorials at `/admin/series`, feature up to six on the homepage and browse all public series at `/series`. Each series has an ordered Markdown index, chapter navigation and reading progress stored in the reader’s browser.

[Featured series preview](docs/images/series-home.png) · [Mobile chapter list](docs/images/series-mobile.png)

![InkNest homepage with sample articles](docs/images/home.png)

[Connect a writing agent](docs/MCP.md) to submit private Markdown drafts and local images for owner review.

## What you can do

- **Read technical articles.** Resume a long post, set typography, focus on the text, navigate code by line, zoom images and export public Markdown. Preferences and reading positions stay in the browser.

- **View traffic.** The owner dashboard at `/admin` shows daily page views, estimated visitors, referrers and popular content. It tracks AI agents, crawlers and Markdown requests separately from reader views. [Analytics](docs/API.md#analytics) defaults to 90 days of retention and can be disabled.

- **Write in blocks.** Type `/` for headings, lists, quotes, code, tables, and images. Import and export Markdown.
- **Keep your drafts.** Drafts autosave after you pause. Recover unsent edits in the same browser tab, review earlier versions, and restore a revision as a draft.
- **Choose who can read.** Posts and pages can be public, unlisted, or private. Anyone with an unlisted link can read it. Notes are always private.
- **Manage standalone pages.** Open `/admin/pages` to create `/about` or `/projects`, choose a theme template and reorder automatic menu links. The numeric URL stays available.
- **Keep links stable.** A post at `/archives/1/` keeps its address when you change its title or slug.
- **Manage images.** Paste a screenshot or drop an image into the editor. InkNest creates WebP previews and prevents deletion while a post or revision still references the file.

## Knowledge base

After migrating the database, open `/admin/knowledge`. Write `[[Title]]`, `[[slug|label]]` or `[[#42]]` in the editor. Saved references appear alongside backlinks. Create missing notes, explore up to three levels of connections and organize ordered collections. Notes and collections require sign-in. Notes cannot be published or scheduled. Organize folders, inspect the global graph, import Markdown or an Obsidian folder and export notes as a ZIP. Admin and public search use separate SQLite FTS5 indexes.

## Public site

Browse monthly archives at `/archives`, explore `/categories` and `/tags`, or search titles, summaries and body text at `/search`. Only published public posts appear in these lists. The reader includes a heading outline, progress indicator, nearby posts and topic recommendations. The header cycles through system, light and dark modes.

Open `/admin/appearance` to change the name, homepage title, introduction, logo and navigation. Saving a logo publishes a copy of its thumbnail. Clear it here to remove the public copy.

[Customize your theme](docs/THEMES.md) with a sample menu, light and dark palettes, a text-only banner or your own component directory.

<details>
<summary>Preview the article reader</summary>

![Reader with an outline and a Markdown code sample](docs/images/reader.png)

</details>

## Run locally

Use **Node.js 22.23.3** and **pnpm 10.19.0**. For a fresh installation, clone the repository and run the setup commands.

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

Open [the admin page](http://localhost:3000/admin) and enter the setup code printed by `pnpm owner:setup`. It expires after 15 minutes. Create your only administrator account, then sign in. For later starts, run `pnpm dev`.

To publish your first post, open [the editor](http://localhost:3000/admin/posts/new), choose **公开** (public), enter a title and some text, and wait for **已保存** (saved). Select **发布** (publish) and visit [your homepage](http://localhost:3000/). Edits to published posts require an explicit save.

## Hosting and backups

For a container deployment, follow the [Docker Compose guide](docs/DEPLOYMENT.md). It covers initial setup, the named volume, version upgrades and recovery.

InkNest runs as a single Node.js process using Next.js App Router, TypeScript, Drizzle ORM, SQLite, BlockNote, and Sharp.

- `pnpm env:init` creates `.env` with a random secret. Skip this step if the file already exists. See [the environment template](./.env.example).
- Set `APP_URL` to your public HTTPS origin without a trailing slash. Keep `DATA_DIR` on persistent storage outside the public web root.
- Run `pnpm db:migrate`, `pnpm db:check`, `pnpm build`, then `pnpm start`.
- `pnpm backup:create` captures SQLite only. For a portable backup, run `pnpm backup:export ./data/backup-01`, then `pnpm backup:verify ./data/backup-01`. Restore to a **new directory** with `pnpm backup:restore ./data/backup-01 ./data/rehearsal-01`. Keep secrets and the matching source revision separately. [Recovery guide in Chinese](docs/DEPLOYMENT.zh.md#整站备份与恢复演练)

## Development

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

[Roadmap](./docs/TASKS.md) · [Architecture](./docs/ARCHITECTURE.md) · [Database](./docs/DATABASE.md) · [API design](./docs/API.md) · [Usage guide in Chinese](./docs/USAGE.zh.md)

M7.0 adds [public distribution](docs/API.md#public-distribution). Agents can follow `/llms.txt` to read public posts and pages in Markdown without credentials. Readers can subscribe at `/rss.xml`. Built-in AI writing assistance and knowledge Q&A are planned for M9 after V1.0.

The design documents also describe planned features. See the roadmap for implementation status.
