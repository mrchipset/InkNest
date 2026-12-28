import { pageMenu } from "@/modules/content/pages";
import { Traffic } from "@/app/traffic";
import { cookies } from "next/headers";
import { Mode } from "./mode";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Settings } from "./manifest";
import "./theme.css";
import "./series.css";
import "./reading.css";
import "./navigation.css";
export function Brand({ site }: { site: Settings }) {
  return (
    <Link className="ink-brand" prefetch={false} href="/">
      {site.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={"/api/v1/site-logo?v=" + site.logo.split("/")[4]}
          alt=""
          width="38"
          height="38"
          style={{ objectFit: "contain" }}
        />
      ) : (
        <svg
          viewBox="0 0 40 40"
          width="38"
          height="38"
          aria-hidden="true"
          fill="currentColor"
        >
          <path d="M2 9 18 17 36 3 28 23 20 27 14 36 15 24ZM3 20l10 6-1 6-9-5zm17 11 7-5 10-2-3 6-13 5z" />
          <path d="m19 20 11-10-10 14z" fill="var(--paper)" />
        </svg>
      )}
      {site.name}
    </Link>
  );
}
export async function Shell({
  site,
  active,
  track = active,
  children,
}: {
  site: Settings;
  active: string;
  track?: number | string | false;
  children: ReactNode;
}) {
  const code = site.policeFiling.normalize("NFKC").replace(/\D/g, "");
  return (
    <div className="ink" data-theme="ink">
      {track !== false && <Traffic page={track} />}
      <header className="ink-bar">
        <div className="ink-wrap">
          <Brand site={site} />
          <nav aria-label="站点导航">
            {pageMenu(site.menu).map(({ href, label }) => (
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
          <div className="ink-actions">
            <Mode initial={(await cookies()).get("ink_mode")?.value} />
            <Link href="/search" aria-label="搜索文章" className="ink-icon">
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="M15 15l6 6" />
              </svg>
            </Link>
          </div>
        </div>
      </header>
      {children}
      <footer className="ink-foot">
        <div className="ink-wrap">
          <span>
            © {new Date().getFullYear()} {site.name}
          </span>
          {(site.icpFiling || site.policeFiling) && (
            <div className="ink-filings">
              {site.icpFiling && (
                <a
                  href="https://beian.miit.gov.cn/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {site.icpFiling}
                </a>
              )}
              {site.policeFiling && (
                <a
                  href={
                    "https://beian.mps.gov.cn/#/query/webSearch" +
                    (code ? "?code=" + code : "")
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {site.policeFiling}
                </a>
              )}
            </div>
          )}
          <a href="/rss.xml">RSS</a>
          <Link href="/admin" prefetch={false}>
            站点管理
          </Link>
        </div>
      </footer>
    </div>
  );
}
