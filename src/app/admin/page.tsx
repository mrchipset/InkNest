import { cookies } from "next/headers";
import { current, needsSetup } from "@/modules/auth/service";
import Dashboard from "./analytics/dashboard";
import Panel from "./panel";
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const session = current((await cookies()).get("cms_session")?.value);
  if (session) return <Dashboard period={(await searchParams).days} />;
  return (
    <main>
      <header>
        <b aria-hidden="true">I</b>InkNest
      </header>
      <Panel setup={needsSetup()} sessions={[]} />
    </main>
  );
}
