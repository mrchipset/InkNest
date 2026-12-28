import { documents, absolute, output } from "@/modules/content/discovery";
import { declaration, xml } from "@/modules/content/xml";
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
  return output(
    declaration +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.join("\n") +
      "\n</urlset>\n",
    "application/xml",
  );
}
