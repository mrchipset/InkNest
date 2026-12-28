# 定制 InkNest 前台主题

[中文首页](../README_zh.md) · [使用指南](USAGE.zh.md) · [English](THEMES.md)

M4.5 内置「墨色山川」。想把首页改成自己的博客，可以从下面三种做法中选一种。

| 想改什么 | 从哪里开始 | 生产环境何时生效 |
| --- | --- | --- |
| 站名、首页文案、Logo、导航 | 后台 → 站点外观 | 保存后刷新前台 |
| 配色、字体、间距、隐藏插画 | 在主题目录添加样式文件 | 重新构建并重启 |
| 页头、文章列表、目录、推荐布局 | 修改组件或维护独立的主题目录 | 重新构建并重启 |

当前应用在构建时导入一套主题。后台暂不支持上传主题包、切换主题或粘贴 CSS。读者切换的浅色、深色和跟随系统是同一套主题的三种显示模式。

## 1. 配置自己的首页

登录 [本地后台的站点外观](http://localhost:3000/admin/appearance)。部署后访问自己域名下的 `/admin/appearance`。

1. 将「站点名称」填为「林间」，「首页标题」填为「林间开发笔记」，「站点简介」填为「记录我在 Linux 和嵌入式开发中遇到的问题」。站名出现在页头和页脚，首页浏览器标题会显示「林间开发笔记 · 林间」。站名和首页标题必填，分别最多 36 和 50 个字符，简介可留空，最多 140 个字符。
2. 在「媒体库」上传图标，回到「站点外观」点击「从媒体库选择」。保存后，访客可通过 `/api/v1/site-logo` 读取所选图片的 WebP 缩略图副本。原图权限保持不变。删除媒体库原图后副本仍会显示，需点击「恢复默认图标」并保存才能移除。
3. 点击「添加导航」，填入名称和地址。用「上移」调整顺序。导航保留 1–8 项，名称最多 16 个字符，地址最多 300 个字符且不能重复。站内地址用单个 `/` 开头，外部地址用 `https://`，避免空白和反斜杠。
4. 点击「保存外观」，看到「外观设置已保存」后点击「查看首页」。用退出登录的浏览器窗口检查每个链接。

在「网站备案」中可分别填写完整的 ICP 备案号和公安备案号，每项最多 64 个字符。保存后，全站页脚会显示填写的号码并链接到相应查询入口。公安备案查询链接会自动提取号码中的数字。留空或清空后保存即可隐藏对应项，无需填写网址或 HTML。

也可以在「页面管理」勾选「加入顶部导航」。自动导航使用页面当前地址，按页面顺序显示在手动链接之后。若同一页面已有手动链接，建议只保留一种配置。

例如，先发布一篇公开的「关于我」页面，再复制它的永久链接。假设编号为 42，可以这样设置导航。

| 名称 | 地址 |
| --- | --- |
| 首页 | `/` |
| 归档 | `/archives` |
| 关于我 | `/archives/42/` |
| GitHub | `https://github.com/your-name` |

请替换示例编号和用户名。导航对所有访客可见，放入「仅链接」文章的地址会公开这条链接。

## 2. 做一套蓝色主题

先按 [使用指南](USAGE.zh.md) 完成本地安装。在仓库根目录运行 `pnpm dev`，打开 [首页](http://localhost:3000/)。建议将自己的样式单独放在一个文件里，方便以后合并上游更新。

在 [src/themes/default/](../src/themes/default/) 新建 `custom.css`，写入以下内容。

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

打开 [shell.tsx](../src/themes/default/shell.tsx)，找到已有的 `theme.css` 导入，在它下面加一行。最终顺序如下。

```tsx
import "./theme.css";
import "./custom.css";
```

刷新首页，当前导航、标签和山景会变蓝。打开文章，宽度超过 900 像素时正文为 18 像素，手机保留默认字号。依次点击页头的显示模式按钮，检查两套颜色。

- `light-dark(浅色值, 深色值)` 配合主题的 `color-scheme` 工作。保留 [mode.tsx](../src/themes/default/mode.tsx) 和原有的模式选择器。前台偏好保存在 `ink_mode` Cookie，后台深色模式独立设置。
- `--paper` 和 `--ink` 控制纸面与正文，`--dim` 和 `--line` 控制辅助文字与分隔线，`--accent` 和 `--tint` 控制强调色与浅底。首页渐变使用 `--soft` 和 `--sky`，首页大标题使用 `--serif`。
- 用 `.ink` 限定前台样式。代码高亮、提示块和插画的太阳有各自的颜色，修改强调色不会同步改变所有元素。避免直接覆盖全局 `body`、`button` 或 `pre`，以免影响后台编辑器。

### 可选：改成纯文字横幅

把下面这段追加到 `custom.css`。它会隐藏插画、放宽文案区域，并去掉手机端为山景预留的空白。删除这段即可恢复插画。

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

## 3. 修改布局或维护独立主题

| 想修改的部分 | 对应源码 |
| --- | --- |
| 页头、导航、页脚、默认图标 | [shell.tsx](../src/themes/default/shell.tsx) |
| 首页组合、统计、侧栏位置 | [首页路由](../src/app/page.tsx) |
| 山景、帆船和太阳 | [landscape.tsx](../src/themes/default/landscape.tsx) |
| 文章列表、分页、分类和标签 | [feed.tsx](../src/themes/default/feed.tsx) |
| 正文与块渲染，后台预览也会使用 | [reader.tsx](../src/app/reader.tsx)、[blocks.tsx](../src/app/blocks.tsx) |
| 目录、阅读进度、上一篇与下一篇、相关文章 | [outline.tsx](../src/themes/default/outline.tsx)、[neighbors.tsx](../src/themes/default/neighbors.tsx)、[related.tsx](../src/themes/default/related.tsx) |
| 默认值、字段校验与保存 | [manifest.ts](../src/themes/default/manifest.ts)、[site.ts](../src/modules/themes/site.ts)、[后台表单](../src/app/admin/appearance/appearance.tsx) |

如果只改几处样式，保留上面的 `custom.css` 即可。如果准备长期维护自己的组件，可以在 Git 分支中按以下步骤复制主题。

1. 将整个 `src/themes/default/` 复制为 `src/themes/blue/`，保留原目录。修改新目录里 `manifest.ts` 的 `id` 和 `name`，例如 `blue` 和「蓝调」。同步修改新 `shell.tsx` 的 `data-theme="blue"`，保留 `className="ink"` 供现有样式使用。
2. 在仓库根目录运行 `git grep -n '@/themes/default/' -- src`。用编辑器把应用中的导入前缀改为 `@/themes/blue/`。检查首页、阅读页、归档、分类标签共用页、搜索、后台外观表单和 `src/modules/themes/site.ts`。最后再运行一次搜索，确认没有遗漏。只改 `manifest.id` 不会切换导入路径。
3. 保持组件导出、参数和设置字段兼容。新增设置时，同时更新校验规则、默认值和后台表单，为旧配置提供默认值或迁移步骤。现有设置采用严格校验，直接增删必填字段可能导致旧配置无法读取。
4. 沿用路由提供的公开数据和永久链接。主题组件只负责展示，避免直接读取数据库或密钥。保留目录锚点、代码复制按钮、图片访问路径和键盘焦点样式。

## 4. 检查、部署与恢复

- 用手机和桌面检查首页、`/archives`、`/categories`、`/tags` 和 `/search`。再选一篇包含长标题、目录、代码、表格和图片的文章，检查深浅色、横向滚动和目录跳转。
- 在仓库根目录依次执行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 和 `pnpm test:e2e`。浏览器安装见 [使用指南](USAGE.zh.md)。端到端测试会校验默认代码配色，主动更换高亮颜色时也要核对相应断言。
- 部署源码修改时，发布包含自定义文件的版本，执行 `pnpm build` 后重启运行 `pnpm start` 的服务。若要撤销样式示例，移除 `custom.css` 的导入并重新构建。独立主题可以切回原来的导入路径。
- 首次保存外观后，`DATA_DIR/site.json` 会保存设置和 Logo 副本。已有配置优先于 `manifest.ts` 的 `defaults`。[整站导出](DEPLOYMENT.zh.md#整站备份与恢复演练)包含该文件和媒体库文件，`pnpm backup:create` 仅备份 SQLite。主题源码随 Git 版本部署。恢复时使用与该版本兼容的配置，避免把站点数据提交到公开仓库。
## 自定义页面模板

在 `src/themes/default/manifest.ts` 的 `pageTemplates` 中增加模板标识和后台名称，例如 `portfolio: "作品集"`。然后在 `standalone.tsx` 的 `templates` 中注册同名组件。组件可读取 `post`，用 `children` 渲染已有的标题、简介和正文。

```tsx
portfolio: ({ children }) => (
  <main className="ink-page ink-portfolio">{children}</main>
),
```

在 `theme.css` 里编写对应样式。重新构建后在页面编辑器选择模板并预览。模板标识存入数据库，已移除的模板会回退到默认布局。
