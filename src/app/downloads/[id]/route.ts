import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { current } from "@/modules/auth/service";
import { publicDownload } from "@/modules/content/repository";
import { database } from "@/core/database";
import { importedFiles } from "@/core/database/schema";

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const denied = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!z.uuid().safeParse(id).success) return denied();
  if (
    !current((await cookies()).get("cms_session")?.value) &&
    !publicDownload("/downloads/" + id)
  )
    return denied();
  const item = database()
    .select()
    .from(importedFiles)
    .where(eq(importedFiles.id, id))
    .get();
  if (!item) return denied();
  return new Response(new Uint8Array(item.bytes), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" + encodeURIComponent(item.name),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
