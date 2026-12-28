import { documents, absolute, output } from "@/modules/content/discovery";
import { declaration, xml } from "@/modules/content/xml";
import { siteSettings } from "@/modules/themes/site";
export const dynamic = "force-dynamic";
export function GET() {
  const site = siteSettings();
  const channel = [
    "<title>" + xml(site.name) + "</title>",
    "<link>" + xml(absolute("/")) + "</link>",
    "<description>" + xml(site.description || site.title) + "</description>",
    "<language>zh-CN</language>",
    '<atom:link href="' +
      xml(absolute("/rss.xml")) +
      '" rel="self" type="application/rss+xml"/>',
  ];
  for (const row of documents("post", 20)) {
    const link = xml(row.canonical);
    channel.push(
      "<item>",
      "<title>" + xml(row.title) + "</title>",
      "<link>" + link + "</link>",
      "<guid>" + link + "</guid>",
      "<pubDate>" + new Date(row.publishedAt!).toUTCString() + "</pubDate>",
      // RSS item descriptions carry HTML inside XML. Encode plain text for both layers.
      "<description>" + xml(xml(row.excerpt || row.title)) + "</description>",
      "</item>",
    );
  }
  return output(
    declaration +
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n' +
      channel.join("\n") +
      "\n</channel></rss>\n",
    "application/rss+xml",
  );
}
