import { legacyTarget } from "@/modules/content/repository";
import { pathFor } from "@/modules/content/model";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ legacy: string }> },
) {
  const { legacy } = await params;
  const id = legacy.endsWith(".html") && legacyTarget("/" + legacy);
  return id
    ? new Response(null, { status: 308, headers: { Location: pathFor(id) } })
    : new Response(null, { status: 404 });
}
