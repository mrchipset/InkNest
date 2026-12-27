import Theme from "./theme";
export const metadata = {
  title: "管理中心 · Personal CMS",
  robots: { index: false, follow: false },
};
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Theme />
      {children}
    </>
  );
}
