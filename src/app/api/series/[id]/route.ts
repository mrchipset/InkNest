import { publicSeries } from "@/modules/content/series";
import { numberId } from "@/modules/content/model";
import { output, absolute, markdownPath } from "@/modules/content/discovery";
import { label } from "@/modules/content/markdown";
export const dynamic = "force-dynamic";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = numberId.safeParse((await params).id);
  const g = id.success && publicSeries({ id: id.data })[0];
  if (!g) return output(undefined, "text/markdown");
  const canonical = absolute("/series/" + g.id);
  const res = output(
    [
      "# " + label(g.title),
      canonical,
      label(g.description),
      g.items
        .map(
          (p, i) =>
            i +
            1 +
            ". [" +
            label(p.title) +
            "](" +
            absolute(markdownPath(p.publicId)) +
            ")",
        )
        .join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n") + "\n",
    "text/markdown",
  );
  res.headers.set("Link", "<" + canonical + '>; rel="canonical"');
  return res;
}
