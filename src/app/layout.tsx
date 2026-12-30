import "./style.css";
import "katex/dist/katex.min.css";
export const metadata = {
  title: "InkNest",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <a className="skip-content" href="#main-content">
          跳到主要内容
        </a>
        {children}
      </body>
    </html>
  );
}
