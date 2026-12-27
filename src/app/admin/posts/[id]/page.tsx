import Link from "next/link";
import { guard, loadPost } from "../../access";
import { terms } from "@/modules/content/service";
import Editor from "../editor";
export default async function EditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await guard();
  const { id } = await params;
  const post = id === "new" ? undefined : loadPost(id);
  return (
    <main className="desk">
      <header>
        <Link prefetch={false} href="/admin/posts">
          ← 内容管理
        </Link>
        {post ? "编辑内容" : "新建内容"}
      </header>
      {post?.unsupported ? (
        <p role="alert">
          当前版本无法编辑这些块。原始内容已保留，请升级编辑器。
        </p>
      ) : (
        <Editor
          post={post}
          categories={terms("categories")}
          tags={terms("tags")}
        />
      )}
    </main>
  );
}
