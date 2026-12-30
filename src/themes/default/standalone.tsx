import { Reader } from "@/app/reader";
import type { readPublic } from "@/modules/content/service";
import { contentPath } from "@/modules/content/model";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "./shell";
import type { PageTemplate } from "./manifest";
import type { ReactNode, ComponentType } from "react";

type Page = NonNullable<ReturnType<typeof readPublic>>;
type Props = { post: Page; children: ReactNode };
const templates: Record<PageTemplate, ComponentType<Props>> = {
  default: ({ children }) => (
    <main id="main-content" tabIndex={-1} className="ink-story ink-page">
      {children}
    </main>
  ),
  wide: ({ children }) => (
    <main id="main-content" tabIndex={-1} className="ink-page ink-page-wide">
      {children}
    </main>
  ),
  profile: ({ children }) => (
    <main
      id="main-content"
      tabIndex={-1}
      className="ink-story ink-page ink-page-profile"
    >
      {children}
    </main>
  ),
};

export function Standalone({
  post,
  preview = false,
}: {
  post: Page;
  preview?: boolean;
}) {
  const key = post.pageTemplate ?? "default";
  const Layout = Object.hasOwn(templates, key)
    ? templates[key as PageTemplate]
    : templates.default;
  return (
    <Shell
      site={siteSettings()}
      active={contentPath(post)}
      track={!preview && post.visibility === "public" && post.publicId}
    >
      {preview && (
        <div className="ink-wrap">
          <a href={"/admin/posts/" + post.id}>← 返回编辑</a> · 仅管理员预览
        </div>
      )}
      <Layout post={post}>
        <Reader post={post} preview={preview} />
      </Layout>
    </Shell>
  );
}
