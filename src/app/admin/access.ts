import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { current } from "@/modules/auth/service";
import { adminPost } from "@/modules/content/service";
import { Failure } from "@/core/http";
export async function guard() {
  const session = current((await cookies()).get("cms_session")?.value);
  if (!session) redirect("/admin");
  return session.userId;
}
export function loadPost(id: string) {
  if (!z.uuid().safeParse(id).success) notFound();
  try {
    return adminPost(id);
  } catch (error) {
    if (error instanceof Failure && error.status === 404) notFound();
    throw error;
  }
}
