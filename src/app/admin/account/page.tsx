import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { current, list } from "@/modules/auth/service";
import Panel from "../panel";
export default async function Account() {
  const session = current((await cookies()).get("cms_session")?.value);
  if (!session) redirect("/admin");
  return (
    <main id="main-content" tabIndex={-1}>
      <Panel
        setup={false}
        username={session.username}
        sessions={list(session)}
      />
    </main>
  );
}
