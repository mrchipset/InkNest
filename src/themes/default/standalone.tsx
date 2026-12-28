import { Reader } from "@/app/reader";
import type { readPublic } from "@/modules/content/service";
import { contentPath } from "@/modules/content/model";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "./shell";
type Page = NonNullable<ReturnType<typeof readPublic>>;
export function Standalone({ post }: { post: Page }) {
  return (
    <Shell site={siteSettings()} active={contentPath(post)}>
      <main className="ink-story ink-page">
        <Reader post={post} />
      </main>
    </Shell>
  );
}
