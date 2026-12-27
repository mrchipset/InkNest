import Theme from "./theme";
import { cookies } from "next/headers";
import { current } from "@/modules/auth/service";
import Sidebar from "./sidebar";
export const metadata = {
  title: "管理中心 · Personal CMS",
  robots: { index: false, follow: false },
};
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const signedIn = current((await cookies()).get("cms_session")?.value);
  return (
    <>
      <Theme />
      {signedIn ? (
        <div className="admin-shell">
          <Sidebar />
          <div className="admin-main">{children}</div>
        </div>
      ) : (
        children
      )}
    </>
  );
}
