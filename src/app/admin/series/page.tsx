import { guard } from "../access";
import { manageSeries } from "@/modules/content/series";
import Manager from "./manager";
import "./style.css";
export const metadata = { title: "专栏管理 · InkNest" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await guard();
  const { id } = await searchParams;
  const data = manageSeries();
  const current = data.groups.find((g) => g.id === Number(id));
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <section>
        <h1>专栏管理</h1>
        <p>
          按教学顺序编排文章。草稿、非公开和回收站中的文章会保留位置，读者只能看到已发布的公开文章。
        </p>
        <Manager
          key={current ? current.id + ":" + current.version : "new"}
          {...data}
          current={current}
        />
      </section>
    </main>
  );
}
