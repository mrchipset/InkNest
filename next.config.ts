import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  serverExternalPackages: ["better-sqlite3", "@node-rs/argon2"],
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      ...[
        "/feed",
        "/feed/",
        "/rss",
        "/rss/",
        "/feed.xml",
        "/api/v1/public/feed.xml",
      ].map((source) => ({ source, destination: "/rss.xml", permanent: true })),
      {
        source: "/api/v1/public/sitemap.xml",
        destination: "/sitemap.xml",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/series/:id(\\d+).md", destination: "/api/series/:id" },
      { source: "/archives/:id(\\d+).md", destination: "/api/markdown/:id" },
    ];
  },
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/admin/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "img-src 'self' data: blob:",
          },
        ],
      },
    ];
  },
  poweredByHeader: false,
};
export default config;
