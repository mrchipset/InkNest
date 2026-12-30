import { cookies } from "next/headers";
import { current, needsSetup } from "@/modules/auth/service";
import Dashboard from "./analytics/dashboard";
import Panel from "./panel";
import { redirect } from "next/navigation";
import { recoveryState } from "@/core/recovery";
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const session = current((await cookies()).get("cms_session")?.value);
  if (session && recoveryState().maintenance) redirect("/admin/maintenance");
  if (session) return <Dashboard period={(await searchParams).days} />;
  return (
    <main id="main-content" tabIndex={-1}>
      <header>
        <b aria-hidden="true">I</b>InkNest
      </header>
      <Panel setup={needsSetup()} sessions={[]} />
    </main>
  );
}
