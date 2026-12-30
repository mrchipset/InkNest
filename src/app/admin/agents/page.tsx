import Link from "next/link";
import { pending } from "@/modules/agent/review";
import { guard } from "../access";
import { dashboard } from "@/modules/agent/identity";
import Manager from "./manager";
import "./style.css";
export const metadata = { title: "Agent 管理 · InkNest" };
export default async function Agents() {
  const owner = await guard();
  const queue = pending(owner);
  return (
    <main id="main-content" tabIndex={-1} className="desk">
      <Manager
        data={dashboard(owner)}
        queue={
          <>
            <h2>待接管草稿 · {queue.length}</h2>
            {queue.map((p) => (
              <article key={p.id}>
                <Link href={"/admin/posts/" + p.id}>{p.title}</Link>
                <small>
                  {p.writer} · v{p.version}
                </small>
              </article>
            ))}
          </>
        }
      />
    </main>
  );
}
