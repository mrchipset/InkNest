import Link from "next/link";
import { guard } from "../access";
import { listPages } from "@/modules/content/pages";
import PageList from "./list";
export const metadata = { title: "页面管理 · InkNest" };
export default async function Pages() {
  await guard();
  const pages = listPages();
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <section>
        <nav>
          <h1>页面管理 · {pages.length}</h1>
          <Link className="action end" href="/admin/posts/new?type=page">
            新建页面
          </Link>
        </nav>
        <p>适合关于、友情链接和项目展示等固定内容。页面不进入文章归档。</p>
        <PageList key={JSON.stringify(pages)} initial={pages} />
      </section>
    </main>
  );
}
