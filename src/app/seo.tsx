import type { Metadata } from "next";
import {
  absolute,
  markdownPath,
  documentImages,
} from "@/modules/content/discovery";
import type { readPublic } from "@/modules/content/service";
import { siteSettings } from "@/modules/themes/site";
import { flatten } from "@/modules/editor/blocks";
type Document = NonNullable<ReturnType<typeof readPublic>>;
const feeds = () => ({ "application/rss+xml": absolute("/rss.xml") });
export function homeMetadata(page?: string): Metadata {
  const site = siteSettings(),
    title = site.title + " · " + site.name;
  const canonical = absolute(
    page && /^[1-9]\d*$/.test(page) && page !== "1" ? "/?page=" + page : "/",
  );
  return {
    title,
    description: site.description,
    alternates: { canonical, types: feeds() },
    openGraph: {
      type: "website",
      siteName: site.name,
      title,
      description: site.description,
      url: canonical,
      images: site.logo ? [absolute("/api/v1/site-logo")] : [],
    },
  };
}
export function documentMetadata(row: Document): Metadata {
  const title = row.seoTitle || row.title,
    description = row.seoDescription || row.excerpt;
  const published = row.visibility === "public";
  const canonical = new URL(row.canonicalUrl).href;
  const common = {
    title,
    description,
    robots: { index: published, follow: published },
  };
  if (!published) return { ...common, alternates: { canonical } };
  const site = siteSettings();
  const files = documentImages(row.id);
  const image = flatten(row.contentJson).find(
    (b) => b.type === "image" && files.has(b.props!.url!),
  )?.props?.url;
  const images = image
    ? [absolute(image)]
    : site.logo
      ? [absolute("/api/v1/site-logo")]
      : [];
  return {
    ...common,
    alternates: {
      canonical,
      types: {
        ...feeds(),
        "text/markdown": absolute(markdownPath(row.publicId)),
      },
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: site.name,
      images,
      ...(row.type === "post"
        ? {
            type: "article",
            publishedTime: new Date(row.publishedAt!).toISOString(),
            modifiedTime: new Date(row.updatedAt).toISOString(),
            tags: row.tags.map((t) => t.name),
          }
        : { type: "website" }),
    },
  };
}
export function StructuredData({ row }: { row?: Document }) {
  if (row && row.visibility !== "public") return null;
  const site = siteSettings();
  const obj = row
    ? {
        "@type": row.type === "page" ? "WebPage" : "BlogPosting",
        name: row.title,
        headline: row.title,
        url: new URL(row.canonicalUrl).href,
        description: row.seoDescription || row.excerpt,
        datePublished: new Date(row.publishedAt!).toISOString(),
        dateModified: new Date(row.updatedAt).toISOString(),
        isPartOf: { "@type": "WebSite", name: site.name, url: absolute("/") },
      }
    : {
        "@type": "WebSite",
        name: site.name,
        url: absolute("/"),
        description: site.description,
      };
  const json = JSON.stringify({
    "@context": "https://schema.org",
    ...obj,
  }).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
