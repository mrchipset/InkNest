import { documents, absolute, output } from "@/modules/content/discovery";
import { declaration, xml } from "@/modules/content/xml";
import { seriesDirectory } from "@/modules/content/series";
export const dynamic = "force-dynamic";
export function GET() {
  const urls = ["/", "/archives", "/categories", "/tags"].map(
    (path) => "<url><loc>" + xml(absolute(path)) + "</loc></url>",
  );
  for (const row of documents()) {
    urls.push(
      "<url><loc>" +
        xml(row.canonical) +
        "</loc><lastmod>" +
        new Date(row.updatedAt).toISOString() +
        "</lastmod></url>",
    );
  }
  const groups = seriesDirectory();
  if (groups.length)
    for (const path of ["/series", ...groups.map((g) => "/series/" + g.id)])
      urls.push("<url><loc>" + xml(absolute(path)) + "</loc></url>");
  return output(
    declaration +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.join("\n") +
      "\n</urlset>\n",
    "application/xml",
  );
}
