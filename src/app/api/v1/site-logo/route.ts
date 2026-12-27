import { logoBytes } from "@/modules/themes/site";
export const dynamic = "force-dynamic";
export function GET() {
  const data = logoBytes();
  if (!data.length) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
