import { absolute, output } from "@/modules/content/discovery";
export const dynamic = "force-dynamic";
export function GET() {
  return output(
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /admin",
      "Disallow: /search",
      "Disallow: /api/",
      "Allow: /api/v1/media/",
      "Allow: /api/v1/site-logo",
      "",
      "Sitemap: " + absolute("/sitemap.xml"),
      "",
    ].join("\n"),
    "text/plain",
  );
}
