import { Standalone } from "@/themes/default/standalone";
import Hover from "../../../knowledge/hover";
import Width from "./width";
import { guard, loadPost } from "../../../access";
import { Reader } from "../../../../reader";
export default async function Preview({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await guard();
  const post = loadPost((await params).id);
  if (post.type === "page")
    return (
      <>
        <Hover />
        <Standalone post={post} preview />
      </>
    );
  return (
    <main id="main-content" tabIndex={-1} className="book preview">
      <header>
        <a href={"/admin/posts/" + post.id}>← 返回编辑</a>仅管理员预览
      </header>
      <Hover />
      <Width>
        <Reader preview post={post} />
      </Width>
    </main>
  );
}
