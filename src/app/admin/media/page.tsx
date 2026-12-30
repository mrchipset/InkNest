import Link from "next/link";
import { guard } from "../access";
import Library from "./library";
export default async function Media() {
  await guard();
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <header>
        <Link href="/admin/posts">← 内容管理</Link>
      </header>
      <section>
        <h1>媒体库</h1>
        <Library />
      </section>
    </main>
  );
}
