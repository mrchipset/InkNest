"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
const routes = [
  ["/admin", "仪表盘"],
  ["/admin/posts", "内容管理"],
  ["/admin/posts/new", "写文章"],
  ["/admin/series", "专栏管理"],
  ["/admin/pages", "页面管理"],
  ["/admin/knowledge", "知识库"],
  ["/admin/media", "媒体库"],
  ["/admin/posts?scope=trash", "回收站"],
  ["/admin/appearance", "站点外观"],
  ["/admin/agents", "Agent 管理"],
  ["/admin/maintenance", "系统维护"],
  ["/admin/system", "系统设置与诊断"],
  ["/admin/account", "账号与会话"],
  ["/", "查看站点 ↗"],
];
export default function Sidebar({
  maintenance = false,
}: {
  maintenance?: boolean;
}) {
  const path = usePathname(),
    params = useSearchParams();
  const active =
    path === "/admin/posts/new" && params.get("type") === "page"
      ? "/admin/pages"
      : path === "/admin/posts" && params.get("scope") === "trash"
        ? path + "?scope=trash"
        : path;
  return (
    <nav className="admin-menu" aria-label="后台导航">
      <strong>InkNest</strong>
      {routes
        .filter(
          ([href]) =>
            !maintenance ||
            href === "/admin/maintenance" ||
            href === "/admin/system",
        )
        .map(([href, label]) => (
          <Link
            key={href}
            prefetch={false}
            href={href}
            aria-current={active === href ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
    </nav>
  );
}
