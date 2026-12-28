# Customize the InkNest public theme

[Home](../README.md) · [简体中文](THEMES.zh.md)

InkNest M4.5 ships with one built-in theme, 墨色山川. Choose the smallest change that fits your site.

| Goal | Where to start | When visitors see it |
| --- | --- | --- |
| Change the name, homepage text, logo or menu | Admin → 站点外观 (Appearance) | Refresh after saving |
| Change colors, typography, spacing or hide the artwork | Add a stylesheet to the theme | Rebuild and restart |
| Redesign the header, feed, outline or recommendations | Edit components or maintain a separate theme directory | Rebuild and restart |

The application imports one theme at build time. The admin has no theme installer, theme picker or custom CSS field. System, light and dark are display modes within the same theme.

## 1. Personalize the homepage

Sign in and open [Appearance on localhost](http://localhost:3000/admin/appearance) or visit `/admin/appearance` on your domain.

1. Set **站点名称** (site name) to “Pine”, **首页标题** (homepage title) to “Pine Field Notes” and **站点简介** (description) to “Experiments with Linux and embedded systems.” The name appears in the header and footer. The browser title reads “Pine Field Notes · Pine”. The name and title are required and allow up to 36 and 50 characters respectively. The optional description allows 140.
2. Upload an icon in **媒体库** (Media), return to Appearance and click **从媒体库选择** (choose from library). Saving publishes a WebP thumbnail copy at `/api/v1/site-logo`. The original retains its permissions. Deleting it leaves the published copy in place. To remove that copy, choose **恢复默认图标** (restore default icon) and save.
3. Click **添加导航** (add link) and use **上移** (move up) to reorder links. Keep 1–8 items with labels up to 16 characters and unique destinations up to 300 characters. Use a single leading slash for local paths or `https://` for external links. Avoid whitespace and backslashes.
4. Click **保存外观** (save), wait for **外观设置已保存**, then open **查看首页** (view homepage). Check each link in a signed-out window.

Under **网站备案**, enter the complete ICP and public security filing numbers as plain text (up to 64 characters each). The footer links each number to its lookup service. The public security link uses the digits from the filing number. Clear either field and save to hide it. Existing configurations default to empty fields.

For example, publish a public About page and copy its permalink. If its ID is 42, your menu could look like this.

| Label | Destination |
| --- | --- |
| Home | `/` |
| Archive | `/archives` |
| About | `/archives/42/` |
| GitHub | `https://github.com/your-name` |

Replace the sample ID and username. Visitors can see every menu destination, including any unlisted link you add.

## 2. Create a blue color scheme

Complete the [local setup](../README.md), run `pnpm dev` from the repository root and open the [homepage](http://localhost:3000/). A separate file keeps your overrides easy to review when merging updates.

Create `custom.css` in [src/themes/default/](../src/themes/default/) with the following contents.

```css
.ink {
  --paper: light-dark(#fbfcff, #101827);
  --ink: light-dark(#172b47, #e6eeff);
  --dim: light-dark(#475d79, #b6c7e2);
  --line: light-dark(#d5dfed, #344967);
  --accent: light-dark(#2256ad, #90bcff);
  --tint: light-dark(#e5efff, #203757);
  --soft: light-dark(#f0f5ff, #162640);
  --sky: light-dark(#dceaff, #223d63);
  --serif: Georgia, "Songti SC", SimSun, serif;
}

.ink .ink-art {
  color: light-dark(#254d80, #091527);
}

@media (min-width: 901px) {
  .ink .ink-prose {
    font-size: 18px;
    line-height: 1.9;
  }
}
```

In [shell.tsx](../src/themes/default/shell.tsx), add the second import immediately after the existing stylesheet import.

```tsx
import "./theme.css";
import "./custom.css";
```

Refresh the homepage. The active menu item, tags and mountains should now be blue. Open a post. Above 900 pixels the body text should be 18 pixels, while phones retain the original size. Cycle through the header display modes to check both palettes.

- `light-dark()` takes the light value first and the dark value second. Keep the existing `color-scheme` rules and [mode.tsx](../src/themes/default/mode.tsx). The public preference uses the `ink_mode` cookie. The admin has its own preference.
- `--paper` and `--ink` set the page and text colors. `--dim` and `--line` style secondary text and dividers. `--accent` and `--tint` style highlights and tinted backgrounds. The banner gradient uses `--soft` and `--sky`. Its title uses `--serif`.
- Scope overrides to `.ink` to protect the editor from global changes to `body`, `button` or `pre`. Syntax highlighting, callouts and the sun in the illustration have separate colors.

### Optional text-only banner

Append these rules to `custom.css` to hide the landscape, widen the text and reclaim the space reserved for the illustration on phones. Remove this block to bring the landscape back.

```css
.ink .ink-art {
  display: none;
}

.ink .ink-hero :is(h1, p) {
  max-width: 100%;
}

.ink .ink-hero .ink-wrap {
  padding-block: 32px;
}
```

## 3. Change the layout or maintain a separate theme

| Area | Source |
| --- | --- |
| Header, navigation, footer and default icon | [shell.tsx](../src/themes/default/shell.tsx) |
| Homepage layout, counts and sidebar placement | [Homepage route](../src/app/page.tsx) |
| Mountains, sailboat and sun | [landscape.tsx](../src/themes/default/landscape.tsx) |
| Feed, pagination and topics | [feed.tsx](../src/themes/default/feed.tsx) |
| Article rendering shared with admin previews | [reader.tsx](../src/app/reader.tsx), [blocks.tsx](../src/app/blocks.tsx) |
| Outline, progress, nearby and related posts | [outline.tsx](../src/themes/default/outline.tsx), [neighbors.tsx](../src/themes/default/neighbors.tsx), [related.tsx](../src/themes/default/related.tsx) |
| Defaults, validation and storage | [manifest.ts](../src/themes/default/manifest.ts), [site.ts](../src/modules/themes/site.ts), [admin form](../src/app/admin/appearance/appearance.tsx) |

For a small visual change, keep the CSS override. For a long-lived component redesign, work on a Git branch and follow these steps.

1. Copy all of `src/themes/default/` to `src/themes/blue/`. Keep the original directory. In the copy, set `manifest.id` to `blue` and `manifest.name` to “Blue”. Update the copied shell to use `data-theme="blue"`. Keep `className="ink"` so existing selectors still match.
2. Run `git grep -n '@/themes/default/' -- src` from the repository root. In your editor, change the application import prefix to `@/themes/blue/`. Check the homepage, reader, archive, shared topic page, search, admin form and `src/modules/themes/site.ts`. Repeat the search to catch missed imports. Editing the manifest ID alone leaves the imports unchanged.
3. Preserve component exports, props and settings compatibility. For new settings, update the schema, defaults and admin form together. Provide defaults or a migration for existing files. Strict validation can reject saved configurations when required fields change.
4. Use the public data and permalinks supplied by the routes. Keep database and secret access outside theme components. Preserve heading anchors, copy buttons, image access paths and visible keyboard focus.

## 4. Verify, deploy and recover

- Check the homepage, `/archives`, `/categories`, `/tags` and `/search` on desktop and mobile. Try a long post with headings, code, tables and images. Check both palettes, horizontal scrolling and outline links.
- Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm test:e2e` in order. See the [README](../README.md) for browser setup. The browser tests check exact syntax colors. Review those assertions if you intentionally change the code palette.
- Deploy the revision containing the custom files, run `pnpm build` and restart the service running `pnpm start`. To undo the CSS example, remove the custom import and rebuild. To switch back from a separate theme, restore the original imports and rebuild.
- The first appearance save writes settings and the logo copy to `DATA_DIR/site.json`. Saved values take precedence over the manifest defaults. Use `pnpm backup:export <bundle>` to include this file and registered uploads. The `pnpm backup:create` command only captures SQLite. Deploy theme source through Git. Restore a compatible settings file and keep site data out of public repositories.
## Standalone page templates

In `src/themes/default/manifest.ts`, add a stable key and editor label to `pageTemplates`. Register the matching component in `templates` in `standalone.tsx`, then style it in `theme.css`. The component receives `post` and the rendered `children`. For example, use `portfolio: ({ children }) => <main className="ink-page ink-portfolio">{children}</main>`. Rebuild and select the template in the page editor. Preview and public URLs share the layout. Missing templates fall back to the default.

Automatic page links appear after manual links in page order. Only published public pages with the navigation option enabled qualify.
