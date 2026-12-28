import { readPublic } from "@/modules/content/service";
import { track } from "@/modules/analytics/track";
import { documentImages, output } from "@/modules/content/discovery";
import { label, markdownBody } from "@/modules/content/markdown";
import { wikiTargets } from "@/modules/knowledge/service";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const row = readPublic((await params).id, true);
  if (!row) return output(undefined, "text/markdown");
  const canonical = new URL(row.canonicalUrl).href;
  const markdown =
    [
      "# " + label(row.title),
      [
        "- Source: " + canonical,
        "- Published: " + new Date(row.publishedAt!).toISOString(),
        "- Updated: " + new Date(row.updatedAt).toISOString(),
      ].join("\n"),
      label(row.excerpt),
      markdownBody(
        row.contentJson,
        canonical,
        documentImages(row.id),
        wikiTargets(row.id, false),
      ),
    ]
      .filter(Boolean)
      .join("\n\n") + "\n";
  const response = output(markdown, "text/markdown");
  response.headers.set("Link", "<" + canonical + '>; rel="canonical"');
  track(request, row.publicId);
  return response;
}
