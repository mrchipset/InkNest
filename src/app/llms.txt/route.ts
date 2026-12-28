import { documents, output, absolute } from "@/modules/content/discovery";
import { track } from "@/modules/analytics/track";
import { label } from "@/modules/content/markdown";
import { seriesDirectory } from "@/modules/content/series";
import { siteSettings } from "@/modules/themes/site";

export const dynamic = "force-dynamic";
const size = 20;
function links(rows: ReturnType<typeof documents>) {
  return rows
    .map((row) => {
      const summary = label(row.excerpt.slice(0, 120));
      return (
        "- [" +
        label(row.title) +
        "](" +
        row.markdown +
        ")" +
        (summary ? ": " + summary : "")
      );
    })
    .join("\n");
}
export function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("page") ?? "1";
  if (!/^[1-9]\d{0,5}$/.test(raw)) return output(undefined, "text/plain");
  const page = Number(raw),
    site = siteSettings();
  const posts = documents("post", size + 1, (page - 1) * size);
  if (page > 1 && !posts.length) return output(undefined, "text/plain");
  const pages = page === 1 ? documents("page") : [];
  const sections = [
    "# " + label(site.name),
    "> " + label(site.description || site.title),
  ];
  if (pages.length) sections.push("## 独立页面", links(pages));
  const groups = page === 1 ? seriesDirectory() : [];
  if (groups.length)
    sections.push(
      "## 专栏",
      groups
        .map(
          (g) =>
            "- [" +
            label(g.title) +
            "](" +
            absolute("/series/" + g.id + ".md") +
            ")",
        )
        .join("\n"),
    );
  if (posts.length)
    sections.push(
      page === 1 ? "## 最新文章" : "## 文章归档 · " + page,
      links(posts.slice(0, size)),
    );
  const more = ["- [全部文章](" + absolute("/archives") + ")"];
  if (page > 1) more.push("- [首页索引](" + absolute("/llms.txt") + ")");
  if (posts.length > size)
    more.push("- [下一页](" + absolute("/llms.txt?page=" + (page + 1)) + ")");
  sections.push("## Optional", more.join("\n"));
  track(request);
  return output(sections.join("\n\n") + "\n", "text/plain");
}
