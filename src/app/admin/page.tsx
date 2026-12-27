import Link from "next/link";
import { cookies } from "next/headers";
import { current, list, needsSetup } from "@/modules/auth/service";
import Panel from "./panel";
export default async function Admin() {
  const session = current((await cookies()).get("cms_session")?.value);
  return (
    <main>
      <header>
        <b aria-hidden="true">P</b>Personal CMS
      </header>
      {session && (
        <nav className="dashboard">
          <Link prefetch={false} className="action" href="/admin/posts">
            内容管理
          </Link>
          <Link prefetch={false} href="/">
            查看站点
          </Link>
        </nav>
      )}
      <Panel
        setup={needsSetup()}
        username={session?.username}
        sessions={session ? list(session) : []}
      />
    </main>
  );
}
