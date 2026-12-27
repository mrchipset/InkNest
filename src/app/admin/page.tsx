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
      <Panel
        setup={needsSetup()}
        username={session?.username}
        sessions={session ? list(session) : []}
      />
    </main>
  );
}
