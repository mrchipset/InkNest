import "./style.css";
import "katex/dist/katex.min.css";
export const metadata = {
  title: "Personal CMS",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
