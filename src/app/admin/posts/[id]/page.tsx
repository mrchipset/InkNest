import { pending } from "@/modules/agent/review";
import Claim from "../../agents/claim";
import { Reader } from "../../../reader";
import Link from "next/link";
import { guard, loadPost } from "../../access";
import { terms } from "@/modules/content/service";
import Editor from "../editor";
import { config } from "@/core/config";
export default async function EditPage({
  params,
  searchParams,
}: {
  searchParams: Promise<{ note?: string; type?: string }>;
  params: Promise<{ id: string }>;
}) {
  const owner = await guard();
  const { id } = await params;
  const requested = (await searchParams).note;
  const note =
    id === "new" && typeof requested === "string"
      ? requested.slice(0, 200)
      : undefined;
  const post = id === "new" ? undefined : loadPost(id);
  const review = post ? pending(owner, post.id)[0] : null;
  const page = post
    ? post.type === "page"
    : note === undefined && (await searchParams).type === "page";
  const isNote = post?.type === "note" || note !== undefined;
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <header>
        <Link
          prefetch={false}
          href={
            page ? "/admin/pages" : isNote ? "/admin/knowledge" : "/admin/posts"
          }
        >
          ← {page ? "页面管理" : isNote ? "知识库" : "内容管理"}
        </Link>
        {page
          ? post
            ? "编辑页面"
            : "新建页面"
          : post
            ? "编辑内容"
            : note !== undefined
              ? "新建私密笔记"
              : "新建内容"}
      </header>
      {review && post ? (
        <section>
          <h2>
            来自 {review.writer} 的私密草稿 · v{post.version}
          </h2>
          <p>接管后 Agent 将不能再读取或修改这篇草稿。接管不会发布文章。</p>
          <Claim id={id} version={post.version} />
          <Reader preview post={post} />
        </section>
      ) : post?.unsupported ? (
        <p role="alert">
          当前版本无法编辑这些块。原始内容已保留，请升级编辑器。
        </p>
      ) : (
        <Editor
          timezone={config().SITE_TIMEZONE}
          key={id + ":" + String(note) + page}
          page={page}
          note={note}
          post={post}
          categories={terms("categories")}
          tags={terms("tags")}
        />
      )}
    </main>
  );
}
